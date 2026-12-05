"use client";

import { useEffect, useRef, useState } from "react";
import { Track, type Room } from "livekit-client";

export type Light = "ok" | "dark" | "backlit" | "bright";

/** Det, sælgeren får at vide om lyset. Kun råd: man kan altid gå live alligevel. */
export const LIGHT_TEXT: Record<Light, { short: string; tip: string | null }> = {
  ok: { short: "Lyset er godt", tip: null },
  dark: { short: "Der er for lidt lys", tip: "Tænd en lampe foran dig, eller sæt dig ved et vindue." },
  backlit: { short: "Lyset kommer bagfra", tip: "Vend dig, så vinduet eller lampen er foran dig." },
  bright: { short: "Billedet er for lyst", tip: "Flyt lidt væk fra lampen eller vinduet." },
};

const W = 32;
const H = 48;

/**
 * Vurderer lyset ud fra et lille billede (RGBA, W×H). Midten er dér, hvor sælgeren og varen er.
 * Tallene er skøn, ikke en måling af billedkvalitet: støj og en fedtet linse kan vi ikke se.
 */
export function judgeLight(px: Uint8ClampedArray, w = W, h = H): Light {
  let sum = 0;
  let mid = 0;
  let midN = 0;
  let edge = 0;
  let edgeN = 0;
  let blown = 0;
  const n = w * h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      sum += l;
      if (l > 240) blown++;
      const inMid = x >= w * 0.25 && x < w * 0.75 && y >= h * 0.2 && y < h * 0.75;
      if (inMid) {
        mid += l;
        midN++;
      } else {
        edge += l;
        edgeN++;
      }
    }
  }
  const mean = sum / n;
  const m = mid / Math.max(1, midN);
  const e = edge / Math.max(1, edgeN);
  if (e - m > 50 && m < 100) return "backlit";
  if (mean < 62) return "dark";
  if (blown / n > 0.4 || mean > 215) return "bright";
  return "ok";
}

function localVideo(room: Room): HTMLVideoElement | null {
  const track = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
  const el = track?.attachedElements.find((x): x is HTMLVideoElement => x instanceof HTMLVideoElement);
  return el ?? null;
}

/**
 * Holder øje med lyset i sælgerens eget kamera. Billedet bliver kun set på i browseren og sendes ingen steder.
 * `every`: hvor tit der måles (ms). null: slukket. Svaret skal være det samme tre gange i træk, før det skifter,
 * så det ikke blinker, når man bevæger sig.
 */
export function useLight(room: Room | null, every: number | null): Light | null {
  const [light, setLight] = useState<Light | null>(null);
  const last = useRef<Light[]>([]);
  useEffect(() => {
    if (!room || every === null) {
      last.current = [];
      setLight(null);
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const tick = () => {
      const v = localVideo(room);
      if (!v || v.readyState < 2 || !v.videoWidth) return;
      try {
        ctx.drawImage(v, 0, 0, W, H);
        const now = judgeLight(ctx.getImageData(0, 0, W, H).data);
        last.current = [...last.current, now].slice(-3);
        if (last.current.length === 3 && last.current.every((x) => x === now)) setLight(now);
      } catch {
        // Kan billedet ikke læses, viser vi bare ikke noget råd.
      }
    };
    const t = setInterval(tick, every);
    return () => clearInterval(t);
  }, [room, every]);
  return light;
}

/**
 * Lydmåler før showet: `level` er 0-1 lige nu, `heard` bliver sand, når mikrofonen har fanget en stemme.
 * Bruges kun, før man går live, og lukkes helt, når `on` er falsk.
 */
export function useMicCheck(room: Room | null, on: boolean) {
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    if (!room || !on) {
      setLevel(0);
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    let ac: AudioContext | null = null;
    let src: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    let current: MediaStreamTrack | null = null;
    let buf: Uint8Array<ArrayBuffer> | null = null;
    let loud = 0;
    const t = setInterval(() => {
      const pub = room.localParticipant.getTrackPublication(Track.Source.Microphone);
      const track = pub?.track?.mediaStreamTrack ?? null;
      setMuted(Boolean(pub?.isMuted) || !track);
      if (!track || pub?.isMuted) {
        setLevel(0);
        return;
      }
      try {
        if (track !== current) {
          src?.disconnect();
          ac ??= new AC();
          src = ac.createMediaStreamSource(new MediaStream([track]));
          analyser = ac.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          buf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
          current = track;
        }
        if (ac?.state === "suspended") void ac.resume().catch(() => {});
        if (!analyser || !buf) return;
        analyser.getByteTimeDomainData(buf);
        let sq = 0;
        for (let i = 0; i < buf.length; i++) {
          const s = (buf[i] - 128) / 128;
          sq += s * s;
        }
        const rms = Math.sqrt(sq / buf.length);
        setLevel(Math.min(1, rms * 5));
        // En stemme tæt på mikrofonen ligger tydeligt over rummets støj. To målinger i træk, så et klik ikke tæller.
        loud = rms > 0.04 ? loud + 1 : 0;
        if (loud >= 2) setHeard(true);
      } catch {
        // Uden lydmåler står der bare "Sig noget" – kameratjekket virker stadig.
      }
    }, 150);
    return () => {
      clearInterval(t);
      src?.disconnect();
      void ac?.close().catch(() => {});
    };
  }, [room, on]);
  return { level, heard, muted };
}
