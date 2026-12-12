"use client";

import { useServerOffset } from "@/components/useServerOffset";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Chat from "@/components/Chat";
import { IconBulb } from "@/components/Icons";
import { StudioVideo } from "@/components/LiveVideo";
import MitIdButton from "@/components/MitIdButton";
import { ScreenTop, itemMeta } from "@/components/Screen";
import { useShowRealtime, sortItems } from "@/components/useShowRealtime";
import { AUCTION_SECONDS, auctionLeft, isAuction, soldPrice } from "@/lib/auction";
import { blobToBase64, centeredPhoto, localPick, signatureOfBlob, type PhotoCandidate } from "@/lib/bestPhoto";
import { CLIP_SECONDS } from "@/lib/clipRecorder";
import { distinctShots, sameShot, toBox, type Box } from "@/lib/photoFilter";
import { gradFor, kr, vareOrd, when } from "@/lib/format";
import { itemImage, itemImages, showImage } from "@/lib/images";
import { itemHref } from "@/lib/items";
import { getSupabase } from "@/lib/supabase/client";
import { errorText, toast } from "@/lib/toast";
import { track } from "@/lib/track";
import type { CamLayout, Item, Message, Profile, Show, ShowLanguage } from "@/lib/types";
import { pingSearchAlerts } from "@/lib/searchPing";
import ClosedShowBox from "./ClosedShowBox";
import ItemForm from "./ItemForm";
import PileFilm from "./PileFilm";
import SwipeCard from "./SwipeCard";
import AuthPanel from "./AuthPanel";
import { SITE_HOST } from "@/lib/env";
import { MAX_GUESTS, type Guest } from "@/lib/guests";
import GuestsBox from "./GuestsBox";
import StudioTour from "./StudioTour";
import Reactions from "@/components/Reactions";
import { FullscreenButton, useStage } from "@/components/Fullscreen";
import VideoSheet from "@/components/VideoSheet";
import { LIGHT_TEXT, useLight, useMicCheck, type Light } from "@/components/useCameraCheck";
import BigChat, { CHAT_SIZES, CHAT_SIZE_KEY, readChatSize, type ChatSize } from "@/components/BigChat";
import { useWakeLock } from "@/components/useWakeLock";
import { COUNTDOWN_MINUTES, countingDown, mmss } from "@/lib/countdown";
import { trackByKey } from "@/lib/music";
import { MusicPick, useMusicPick } from "@/components/WaitMusic";
import type { Room } from "livekit-client";

export interface StudioSale {
  id: string;
  item_id: string;
  price: number;
  buyer: { handle: string } | null;
}

interface Props {
  profile: Profile;
  show: Show;
  items: Item[];
  messages: Message[];
  sales: StudioSale[];
  serverNow: number;
  /** MitID er et krav for at gå live, og sælgeren har ikke bekræftet sig endnu. */
  needsMitid?: boolean;
  /** Værten styrer showet. En gæst (0020_gaester.sql) er med på kameraet og har sine egne ting i køen. */
  role?: "host" | "guest";
  host: Pick<Profile, "id" | "handle" | "display_name" | "area" | "avatar_path">;
  guests?: Guest[];
  /** Er 0020_gaester.sql kørt? */
  guestsReady?: boolean;
  /** Hvordan seerne ser kameraerne (null: 0022_side_om_side.sql er ikke kørt, så er det altid side om side). */
  camLayout?: CamLayout | null;
  /** Claude er sat op: "Udfyld med AI" i formularen. */
  aiReady?: boolean;
  /** Vis "Film bunken" (en prøve, se studio/[id]/page.tsx). */
  pileReady?: boolean;
  /** Nedtælling til live kan bruges (0034_nedtaelling.sql er kørt). */
  countdownReady?: boolean;
  /** Kategorier, hvis fil ikke er kørt endnu (lib/categories.ts). */
  hideCats?: readonly string[];
  /** Er 0030_pakkestoerrelse.sql kørt? Så kan sælgeren vælge pakkestørrelsen på varen. */
  parcelReady?: boolean;
  /** Er 0036_kun_afhentning.sql kørt? */
  pickupReady?: boolean;
  /** Lukket show (0026_lukkede_shows.sql): "invite" eller "public". null: ikke sat op. */
  visibility?: "public" | "invite" | null;
  /** Sproget i showet (null: 0023_engelsk.sql er ikke kørt, så kan det ikke vælges). */
  language?: ShowLanguage | null;
}

/** Kortet nederst på kameraet. Værten kan swipe for at skifte ting; gæsten ser bare, hvad der vises. */
/** Lys og lyd i tjeklisten, før man går live. Kun råd: knappen "Gå live nu" virker uanset. */
function CamChecks({ light, mic }: { light: Light | null; mic: { level: number; heard: boolean; muted: boolean } }) {
  const tip = light ? LIGHT_TEXT[light].tip : null;
  return (
    <>
      <li className={light === null ? "wait" : light === "ok" ? "" : "warn"}>{light === null ? "Tjekker lyset …" : LIGHT_TEXT[light].short}</li>
      {tip ? <li className="tip">{tip}</li> : null}
      <li className={mic.muted ? "warn" : mic.heard ? "" : "wait"}>
        {mic.muted ? "Mikrofonen er slukket" : mic.heard ? "Lyden virker" : "Sig noget, så tjekker vi lyden"}
        {mic.muted ? null : (
          <span className="mic-meter" aria-hidden="true">
            <i style={{ width: `${Math.round(mic.level * 100)}%` }} />
          </span>
        )}
      </li>
    </>
  );
}

/**
 * "Film varen": sælgeren optager selv et kort klip af varen, når den er i billedet. Knappen ligger lige over kortet med
 * varen. Den starter og stopper kun klippet, ikke showet.
 */
function FilmButton({ filming, state, onStart, onStop }: { filming: number | null; state: "saving" | "saved" | null; onStart: () => void; onStop: () => void }) {
  if (filming !== null) {
    return (
      <button className="v-film is-on" type="button" onClick={onStop} aria-label={`Stop klippet. ${filming} sekunder tilbage`}>
        <span className="v-film-stop" aria-hidden="true" />
        Filmer · {filming} sek
      </button>
    );
  }
  if (state === "saving") {
    return (
      <button className="v-film" type="button" disabled>
        Gemmer klip …
      </button>
    );
  }
  return (
    <button
      className={`v-film${state === "saved" ? " is-done" : ""}`}
      type="button"
      onClick={onStart}
      title="Film et kort klip af varen til annoncen. Showet kører videre, og seerne mærker ikke noget."
    >
      {state === "saved" ? (
        "✓ Klip gemt · Film igen"
      ) : (
        <>
          <span className="v-film-dot" aria-hidden="true" />
          Film varen
        </>
      )}
    </button>
  );
}

function NowCard({ swipe, children, ...rest }: React.ComponentProps<typeof SwipeCard> & { swipe: boolean }) {
  if (swipe) return <SwipeCard {...rest}>{children}</SwipeCard>;
  return <div className="v-card">{children}</div>;
}

const SALE_SELECT = "id,item_id,price,buyer:profiles!sales_buyer_id_fkey(handle)";

function elapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

type AuthInfo = { auth_required: boolean; auth_status: "pending" | "approved" | "rejected" | null; auth_note: string | null };

export default function StudioClient(props: Props) {
  const router = useRouter();
  const sb = getSupabase();
  const me = useMemo(() => ({ id: props.profile.id, handle: props.profile.handle }), [props.profile]);
  const isHost = (props.role ?? "host") === "host";
  const guestsReady = Boolean(props.guestsReady);
  const host = props.host;
  const [guests, setGuests] = useState<Guest[]>(props.guests ?? []);
  // Gæsten er taget ud af showet eller har forladt det.
  const [out, setOut] = useState(false);
  // Side om side eller fokus på den, der viser. Skifter værten, kommer det med det samme (også til gæsterne).
  const layoutReady = props.camLayout != null;
  // Rundvisningen: knappen øverst starter den forfra.
  const [tour, setTour] = useState(0);
  const [layout, setLayout] = useState<CamLayout>(props.camLayout ?? "split");
  const { show, items, messages, setItems, resync } = useShowRealtime({
    show: props.show,
    items: props.items,
    messages: props.messages,
  });
  const [sales, setSales] = useState<StudioSale[]>(props.sales);
  const offset = useServerOffset(props.serverNow);
  const [now, setNow] = useState(() => Date.now());
  const [cameraOn, setCameraOn] = useState(props.show.status === "live");
  // Skærmen slukker ikke, mens kameraet er tændt (telefonen står tit på en stander).
  useWakeLock(cameraOn);
  // Chatten med stor skrift i videoen. Som udgangspunkt Stor på telefonen og Fra på computeren (chatten står ved siden af).
  const [chatSize, setChatSize] = useState<ChatSize>("fra");
  useEffect(() => {
    setChatSize(readChatSize(window.matchMedia("(max-width: 820px)").matches ? "stor" : "fra"));
  }, []);
  // Køen og "Mere" kan åbnes som paneler i videoen, så man ikke skal rulle under et show.
  const [sheet, setSheet] = useState<"queue" | "more" | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  function pickChatSize(next: ChatSize) {
    setChatSize(next);
    try {
      localStorage.setItem(CHAT_SIZE_KEY, next);
    } catch {
      // Valget bliver ikke husket. Det gør ikke noget.
    }
  }
  const [cameraReady, setCameraReady] = useState(false);
  const [video, setVideo] = useState<{ token: string; url: string } | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [videoErr, setVideoErr] = useState<string | null>(null);
  const [viewers, setViewers] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [summary, setSummary] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState<string | null>(null);
  // Billede fra kameraet af den ting, der lige er vist frem.
  const [capture, setCapture] = useState<{ key: number; itemId: string } | null>(null);

  const live = show.status === "live";
  const ended = show.status === "ended";
  // Lys og lyd: før showet et tjek i tjeklisten, under showet en besked, hvis lyset bliver dårligt.
  const checking = !live && !ended && cameraOn && cameraReady && !out;
  const light = useLight(room, checking ? 1000 : live && cameraOn && cameraReady && !out ? 4000 : null);
  const mic = useMicCheck(room, checking);
  const lightWarned = useRef(0);
  useEffect(() => {
    if (!live || !light || light === "ok" || Date.now() - lightWarned.current < 5 * 60_000) return;
    lightWarned.current = Date.now();
    toast(`${LIGHT_TEXT[light].short}. ${LIGHT_TEXT[light].tip ?? ""}`.trim());
  }, [live, light]);
  // Når kameraet er tændt, ligger teksten før showet nederst, så man kan se sig selv bag den.
  const preCls = checking ? "pre-live see-me" : "pre-live";
  // På telefon fylder videoen hele skærmen, mens showet er live, med styreknapperne lige under.
  const stage = useStage(live && !out);
  useEffect(() => {
    if (!live) setSheet(null);
  }, [live]);
  // Nedtælling til live (0034_nedtaelling.sql). Studiet går selv live, når tiden er gået.
  const counting = countingDown(show, now + offset);
  const countLeft = counting && show.countdown_to ? Date.parse(show.countdown_to) - (now + offset) : null;
  const current = items.find((i) => i.id === show.current_item_id) ?? null;
  const sold = items.filter((i) => i.status === "sold");
  // Omsætningen er ens egen (gæsternes salg går til gæsterne).
  const mineSold = sold.filter((i) => i.seller_id === me.id);
  const revenue = mineSold.reduce((a, i) => a + soldPrice(i), 0);
  const mine = (it: Item) => it.seller_id === me.id;
  // Hvem ejer tingene (værten eller en gæst)?
  const [names, setNames] = useState<Record<string, string>>({});
  const ownerHandle = (it: Item) =>
    it.seller_id === host.id ? host.handle : (guests.find((g) => g.id === it.seller_id)?.handle ?? names[it.seller_id] ?? null);
  // Ægthedstjek (findes først, når 0017_aegthed.sql er kørt). Live-opdateringer af tingene har felterne med;
  // første gang hentes de for sig.
  const [authMap, setAuthMap] = useState<Record<string, AuthInfo>>({});
  const itemKey = items.map((i) => `${i.id}:${i.name}:${i.price}:${i.category ?? ""}`).join("|");
  const loadAuth = useCallback(async () => {
    const { data, error } = await sb.from("items").select("id,auth_required,auth_status,auth_note").eq("show_id", show.id);
    if (error || !data) return;
    setAuthMap(Object.fromEntries((data as (AuthInfo & { id: string })[]).map((r) => [r.id, r])));
  }, [sb, show.id]);
  useEffect(() => {
    void loadAuth();
  }, [loadAuth, itemKey]);
  const authOf = (it: Item): AuthInfo => {
    const row = it as Item & Partial<AuthInfo>;
    if (typeof row.auth_required === "boolean") return { auth_required: row.auth_required, auth_status: row.auth_status ?? null, auth_note: row.auth_note ?? null };
    return authMap[it.id] ?? { auth_required: false, auth_status: null, auth_note: null };
  };
  const blocked = (it: Item) => authOf(it).auth_required && authOf(it).auth_status !== "approved";
  // Ting fra en gæst, der ikke er med længere, kan ikke vises (de kommer til salg, når showet slutter).
  const gone = (it: Item) => it.seller_id !== host.id && !guests.some((g) => g.id === it.seller_id);
  const showable = (it: Item) => !blocked(it) && !gone(it);
  const queued = items.filter((i) => i.status === "queued");
  const next = queued.find(showable) ?? items.find((i) => i.status === "unsold" && i.id !== current?.id && showable(i)) ?? null;
  // Den forrige ting (over den nuværende i køen), som ikke er solgt: kan vises igen, fx hvis en seer spørger til den.
  const curIdx = current ? items.indexOf(current) : items.length;
  const prev = items.slice(0, curIdx).reverse().find((i) => i.status === "unsold" && showable(i)) ?? null;
  const shareUrl = `/live/${host.handle}`;

  const fast = Boolean(current?.rush_ends_at || (current?.auction_ends_at && current.status === "live"));
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), fast ? 250 : 1000);
    return () => clearInterval(t);
  }, [fast]);

  // Videoadgang til sælgeren, når kameraet tændes.
  useEffect(() => {
    if (!cameraOn || ended) {
      setVideo(null);
      return;
    }
    let alive = true;
    setVideoErr(null);
    fetch("/api/livekit-token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ showId: show.id }),
    })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Kameraet kunne ikke forbindes.");
        return j as { token: string; url: string };
      })
      .then((j) => alive && setVideo(j))
      .catch((e: Error) => {
        if (!alive) return;
        setVideoErr(e.message);
        setCameraOn(false);
      });
    return () => {
      alive = false;
    };
  }, [cameraOn, ended, show.id]);

  useEffect(() => {
    if (show.cam_layout) setLayout(show.cam_layout);
  }, [show.cam_layout]);

  // Show på engelsk: værten slår det til og fra (vises som "English" ved showet).
  const langReady = props.language != null;
  const [lang, setLang] = useState<ShowLanguage>(props.language ?? "da");
  const [langBusy, setLangBusy] = useState(false);
  useEffect(() => {
    if (show.language) setLang(show.language);
  }, [show.language]);
  async function toggleLang() {
    const next: ShowLanguage = lang === "en" ? "da" : "en";
    setLangBusy(true);
    const { error } = await sb.from("shows").update({ language: next }).eq("id", show.id);
    setLangBusy(false);
    if (error) return toast(errorText(error));
    setLang(next);
    toast(next === "en" ? "Showet står nu som English, så engelsktalende købere kan finde det." : "Showet står nu som dansk.");
  }
  // Lukket show: værten slår det til og fra, mens showet ikke er slut.
  const visReady = props.visibility != null;
  const [closed, setClosed] = useState(props.visibility === "invite");
  const [visBusy, setVisBusy] = useState(false);
  async function toggleClosed() {
    const next = !closed;
    if (next && !window.confirm("Gør showet lukket? Det forsvinder fra siden, og kun dem, du sender linket til, kan se med og købe.")) return;
    setVisBusy(true);
    const { error } = await sb.from("shows").update({ visibility: next ? "invite" : "public" }).eq("id", show.id);
    setVisBusy(false);
    if (error) return toast(errorText(error));
    setClosed(next);
    toast(next ? "Showet er lukket. Del linket med dem, der skal med." : "Showet er åbent for alle igen.");
  }
  async function changeLayout(next: CamLayout) {
    const before = layout;
    setLayout(next);
    const { error } = await sb.from("shows").update({ cam_layout: next }).eq("id", show.id);
    if (error) {
      setLayout(before);
      toast(errorText(error));
    }
  }

  // Gæsterne i showet: hentes igen hvert 15. sekund (en gæst kan komme med eller gå).
  const loadGuests = useCallback(async () => {
    const { data, error } = await sb
      .from("show_guests")
      .select("joined_at,guest:profiles!show_guests_guest_id_fkey(id,handle,display_name,avatar_path)")
      .eq("show_id", show.id)
      .is("left_at", null)
      .order("joined_at");
    if (error || !data) return;
    const list = (data as unknown as { guest: Guest | null }[]).map((r) => r.guest).filter((g): g is Guest => Boolean(g));
    setGuests(list);
    if (!isHost && !list.some((g) => g.id === me.id)) {
      setOut(true);
      setCameraOn(false);
    }
  }, [sb, show.id, isHost, me.id]);
  useEffect(() => {
    if (ended || out) return;
    const t = setInterval(() => void loadGuests(), 15_000);
    return () => clearInterval(t);
  }, [loadGuests, ended, out]);

  // Ting fra en gæst, der ikke er med længere: hent navnet.
  const unknown = [...new Set(items.map((i) => i.seller_id))].filter(
    (id) => id !== host.id && !guests.some((g) => g.id === id) && !(id in names),
  );
  const unknownKey = unknown.join(",");
  useEffect(() => {
    if (!unknownKey) return;
    void sb
      .from("profiles")
      .select("id,handle")
      .in("id", unknownKey.split(","))
      .then(({ data }) => {
        const add = Object.fromEntries(((data ?? []) as { id: string; handle: string }[]).map((p) => [p.id, p.handle]));
        setNames((n) => ({ ...n, ...Object.fromEntries(unknownKey.split(",").map((id) => [id, add[id] ?? "sælger"])) }));
      });
  }, [unknownKey, sb]);

  // Hent salg igen, når der bliver købt noget.
  const soldKey = sold.map((i) => i.id).join(",");
  useEffect(() => {
    if (!soldKey) return;
    sb.from("sales")
      .select(SALE_SELECT)
      .eq("show_id", show.id)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .then(({ data }) => data && setSales(data as unknown as StudioSale[]));
  }, [soldKey, show.id, sb]);

  // Livstegn hvert minut, mens showet er live og kameraet er tændt.
  // Uden livstegn i 15 minutter slutter showet af sig selv (end_stale_shows i databasen).
  useEffect(() => {
    if (!live || !cameraOn || !isHost) return;
    const beat = () => void sb.rpc("show_heartbeat", { p_show: show.id }).then(({ error }) => error && console.warn("[snuplive] livstegn:", error.message));
    beat();
    const t = setInterval(beat, 60_000);
    const wake = () => document.visibilityState === "visible" && beat();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", beat);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", beat);
    };
  }, [live, cameraOn, sb, show.id, isHost]);

  // Advar, hvis sælgeren lukker fanen midt i et show.
  useEffect(() => {
    if (!live) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [live]);

  const onVideoError = useCallback((e: Error) => setVideoErr(e.message || "Forbindelsen til videoen blev afbrudt."), []);
  const onDeviceError = useCallback((text: string) => setVideoErr(text), []);

  // Stillbillede fra kameraet til kortet under "Live nu" (hvert minut, mens showet er live).
  const onSnapshot = useCallback(
    async (jpeg: Blob) => {
      const path = `${me.id}/${show.id}/live.jpg`;
      const up = await sb.storage.from("covers").upload(path, jpeg, { upsert: true, contentType: "image/jpeg", cacheControl: "30" });
      if (up.error) return console.warn("[snuplive] live-billede:", up.error.message);
      await sb.from("shows").update({ cover_path: path, cover_at: new Date().toISOString() }).eq("id", show.id);
    },
    [sb, me.id, show.id],
  );

  // Billedet af tingen: studiet har taget nogle billeder, mens tingen blev vist. Slørede billeder og billeder, der ligner
  // hinanden eller et billede, varen har i forvejen, sorteres fra. Claude vælger så det, hvor tingen ses bedst (eller intet,
  // hvis den ikke ses), og siger, hvor tingen er, så billedet kan skæres til med tingen i midten.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onPhotos = useCallback(
    async (itemId: string, photos: PhotoCandidate[]) => {
      const it = itemsRef.current.find((x) => x.id === itemId);
      if (!it || (it.images?.length ?? 0) >= 6 || !photos.length) return;
      // Fingeraftryk af de billeder, varen har i forvejen, så det samme billede ikke kommer på to gange.
      const have = await Promise.all(
        itemImages(it).map((url) =>
          fetch(url)
            .then((r) => (r.ok ? r.blob() : null))
            .then((b) => (b ? signatureOfBlob(b) : null))
            .catch(() => null),
        ),
      );
      const cands = distinctShots(photos, have).map((i) => photos[i]);
      if (!cands.length) return; // Alle billederne ligner et, varen har i forvejen.
      let pick: number | null = null;
      let box: Box | null = null;
      try {
        const images = await Promise.all(cands.map((p) => blobToBase64(p.small)));
        const r = await fetch("/api/studio/photo-pick", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ itemId, images }),
        });
        const j = (await r.json().catch(() => null)) as { pick?: number | null; box?: unknown } | null;
        if (r.ok && typeof j?.pick === "number") {
          pick = j.pick;
          box = toBox(j.box);
        }
      } catch {
        // Ingen forbindelse til billedvalget. Telefonen vælger selv.
      }
      if (pick === 0) return; // Varen kunne ikke ses på nogen af billederne.
      // Har ingen set billederne igennem, kommer der kun et billede på, hvis varen ikke har nogen i forvejen.
      // Ellers kan et billede uden varen (fx sælgeren, der retter på kameraet) ende på annoncen.
      if (pick === null && have.length) return;
      const chosen = cands[pick ? pick - 1 : localPick(cands)];
      if (!chosen) return;
      const photo = await centeredPhoto(chosen, box);
      if (have.length && box) {
        const sig = await signatureOfBlob(photo);
        if (have.some((h) => sameShot(h, sig))) return;
      }
      const path = `${me.id}/${itemId}/live-${Date.now().toString(36)}.jpg`;
      const up = await sb.storage.from("items").upload(path, photo, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (up.error) return console.warn("[relived] billede af tingen:", up.error.message);
      const { error } = await sb.rpc("add_item_photo", { p_item: itemId, p_path: path });
      if (error) console.warn("[relived] billede af tingen:", error.message);
    },
    [sb, me.id],
  );

  // Klip af varen (op til 15 sekunder): sælgeren trykker selv "Film varen", når varen er i billedet.
  // Bliver varen ikke solgt, vises klippet på annoncen.
  const [film, setFilm] = useState<{ key: number; itemId: string } | null>(null);
  const [clipState, setClipState] = useState<Record<string, "saving" | "saved">>({});
  const onClip = useCallback(
    async (itemId: string, video: Blob, ext: "mp4" | "webm") => {
      const failed = (why: string) => {
        console.warn("[relived] klip af varen:", why);
        setClipState((s) => {
          const next = { ...s };
          delete next[itemId];
          return next;
        });
        toast("Klippet kunne ikke gemmes. Prøv at filme varen igen.");
      };
      setClipState((s) => ({ ...s, [itemId]: "saving" }));
      const path = `${me.id}/${itemId}/clip-${Date.now().toString(36)}.${ext}`;
      const up = await sb.storage.from("clips").upload(path, video, { contentType: video.type, cacheControl: "31536000" });
      if (up.error) return failed(up.error.message);
      const { data: old, error } = await sb.rpc("set_item_clip", { p_item: itemId, p_path: path });
      if (error) {
        await sb.storage.from("clips").remove([path]);
        return failed(error.message);
      }
      if (typeof old === "string" && old) await sb.storage.from("clips").remove([old]);
      setClipState((s) => ({ ...s, [itemId]: "saved" }));
    },
    [sb, me.id],
  );
  const onClipDone = useCallback((key: number, saved: boolean) => {
    setFilm((cur) => (cur?.key === key ? null : cur));
    if (!saved) toast("Klippet blev for kort. Film varen i mindst 4 sekunder.");
  }, []);
  // Skifter varen, mens der filmes, stopper optagelsen (klippet gemmes, hvis det er langt nok).
  useEffect(() => {
    setFilm((cur) => (cur && cur.itemId !== show.current_item_id ? null : cur));
  }, [show.current_item_id]);

  async function present(itemId: string) {
    await rpc("present_item", { p_item: itemId });
  }

  // Billeder og klip af tingen tages af den, der ejer den (værten eller gæsten), med ens eget kamera,
  // når tingen bliver vist frem. Ikke når siden åbnes midt i et show.
  const lastCurrent = useRef(show.current_item_id);
  useEffect(() => {
    if (lastCurrent.current === show.current_item_id) return;
    lastCurrent.current = show.current_item_id;
    const it = itemsRef.current.find((x) => x.id === show.current_item_id);
    if (live && it && it.seller_id === me.id) setCapture({ key: Date.now(), itemId: it.id });
  }, [show.current_item_id, live, me.id]);

  async function rpc(name: string, args: Record<string, unknown>, okText?: string) {
    setBusy(true);
    const { error } = await sb.rpc(name, args);
    setBusy(false);
    if (error) {
      toast(errorText(error));
      return false;
    }
    if (okText) toast(okText);
    void resync();
    return true;
  }

  // 3-2-1 og så live.
  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      setCount(null);
      void rpc("set_show_status", { p_show: show.id, p_status: "live" }, "Du er live!").then((ok) => {
        // Giv besked til dem, der har trykket "Husk mig".
        if (ok) void fetch(`/api/shows/${show.id}/notify`, { method: "POST" }).catch(() => undefined);
        if (ok) track("Gik live", { gaester: guests.length });
      });
      return;
    }
    const t = setTimeout(() => setCount((c) => (c === null ? null : c - 1)), 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  // Nedtællingen er slut: 3-2-1 og live (kun værten, og kun når kameraet virker).
  const autoLive = useRef(false);
  useEffect(() => {
    if (!isHost || countLeft === null || autoLive.current || count !== null || busy || !cameraReady) return;
    if (countLeft <= 2400) {
      autoLive.current = true;
      setCount(3);
    }
  }, [isHost, countLeft, count, busy, cameraReady]);

  const [pickCountdown, setPickCountdown] = useState(false);
  const [music, setMusic] = useMusicPick();
  const waitTrack = trackByKey(show.countdown_music);
  async function startCountdown(minutes: number) {
    setPickCountdown(false);
    autoLive.current = false;
    const ok = await rpc(
      "start_countdown",
      { p_show: show.id, p_minutes: minutes, p_music: music || null },
      `Nedtællingen er startet. Du går live om ${minutes} min.`,
    );
    // Følgerne og dem, der har trykket Husk mig, får besked nu, så de når at være klar.
    if (ok) {
      void fetch(`/api/shows/${show.id}/notify`, { method: "POST" }).catch(() => undefined);
      track("Nedtælling", { minutter: minutes, musik: music || "ingen" });
    }
  }

  async function endShow() {
    setConfirmEnd(false);
    if (await rpc("set_show_status", { p_show: show.id, p_status: "ended" })) {
      // Det usolgte er til salg nu: søgeagenterne giver besked.
      pingSearchAlerts();
      // Køberne får en mail om, at showet er slut, og at de har en time til at betale.
      void fetch(`/api/shows/${show.id}/slut`, { method: "POST" }).catch(() => {});
      setCameraOn(false);
      setSummary(true);
    }
  }

  async function deleteShow() {
    setBusy(true);
    const { error } = await sb.from("shows").delete().eq("id", show.id);
    setBusy(false);
    if (error) return toast(errorText(error));
    router.push("/studio");
    router.refresh();
  }

  // ── Køen ──
  const nextPosition = items.reduce((m, i) => Math.max(m, i.position), 0) + 1;
  function saved(it: Item) {
    const before = items.find((x) => x.id === it.id);
    setItems((xs) => sortItems(xs.some((x) => x.id === it.id) ? xs.map((x) => (x.id === it.id ? it : x)) : [...xs, it]));
    setEditing(null);
    // Skifter varen, der bliver vist, mellem budsalg og fast pris, vises den frem på ny. Ellers står den måske som
    // "Ikke solgt" efter et budsalg uden bud, og så kan seerne ikke købe den, før sælgeren viser en anden vare og går tilbage.
    if (isHost && live && before && before.sale_type !== it.sale_type && it.id === show.current_item_id && it.status !== "sold")
      void present(it.id);
  }

  async function removeItem(id: string) {
    const { error } = await sb.from("items").delete().eq("id", id);
    if (error) return toast(errorText(error));
    setItems((xs) => xs.filter((x) => x.id !== id));
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + shareUrl);
      toast("Linket til dit show er kopieret");
    } catch {
      toast(`Dit link: ${SITE_HOST}${shareUrl}`);
    }
  }

  const rushLeft = current?.rush_ends_at
    ? Math.max(0, Math.ceil((Date.parse(current.rush_ends_at) - (now + offset)) / 1000))
    : null;
  // Budsalg på den ting, der bliver vist.
  const auction = current && isAuction(current) ? current : null;
  const bidLeft = auction ? auctionLeft(auction, now + offset) : null;
  const bidRunning = Boolean(auction && auction.status === "live" && bidLeft !== null && bidLeft > 0);
  // Når uret står på 0, lukker studiet budsalget, så vinderen får tingen med det samme.
  const closing = useRef<string | null>(null);
  useEffect(() => {
    if (!auction || auction.status !== "live" || bidLeft !== 0) return;
    const key = `${auction.id}:${auction.auction_ends_at}`;
    if (closing.current === key) return;
    closing.current = key;
    void sb.rpc("close_auction", { p_item: auction.id }).then(({ data }) => {
      // Går urene en smule forkert, er budsalget måske ikke slut i databasen endnu: prøv igen om lidt.
      const status = (data as { status?: string } | null)?.status;
      if (status === "live") setTimeout(() => (closing.current = null), 700);
      // Vinderen får en mail om at betale (sendes kun én gang, uanset hvor mange der kalder).
      if (status === "sold") void fetch("/api/sales/vundet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId: auction.id }) }).catch(() => {});
      void resync();
    });
  }, [auction, bidLeft, now, sb, resync]);
  const saleFor = (itemId: string) => sales.find((s) => s.item_id === itemId);
  const cover = showImage({ ...show, status: "planned", seller: { avatar_path: props.profile.avatar_path } });
  const startedMs = show.started_at ? now + offset - Date.parse(show.started_at) : 0;

  // De samme stykker bruges i siden og i panelerne i videoen.
  const queuePanel = (
    <>
      {closed && isHost && !ended ? <ClosedShowBox showId={show.id} handle={host.handle} /> : null}
      <div className="box" data-tour="queue">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
          <h2>Køen</h2>
          <span className="muted" style={{ fontSize: ".875rem" }}>
            {isHost ? `${queued.length} klar · ${sold.length} solgt` : `${queued.filter(mine).length} af dine klar · ${mineSold.length} solgt`}
          </span>
        </div>
        {items.length ? (
          <ul className="lots queue">
            {items.map((it, n) => {
              const sale = saleFor(it.id);
              const canShow = isHost && live && it.status !== "sold" && it.id !== current?.id;
              const canRemove = !ended && !out && mine(it) && (it.status === "queued" || it.status === "unsold");
              const owner = mine(it) ? null : ownerHandle(it);
              const auth = authOf(it);
              return (
                editing === it.id ? (
                  <li key={it.id} className="lot-edit">
                    <ItemForm sellerId={me.id} showId={show.id} showCategory={show.category} item={it} aiReady={props.aiReady} hideCats={props.hideCats} parcelReady={props.parcelReady} pickupReady={props.pickupReady} onSaved={saved} onCancel={() => setEditing(null)} />
                  </li>
                ) : authOpen === it.id ? (
                  <li key={it.id} className="lot-edit">
                    <AuthPanel
                      sellerId={me.id}
                      itemId={it.id}
                      itemName={it.name}
                      note={auth.auth_status === "rejected" ? auth.auth_note : null}
                      onSent={() => {
                        setAuthOpen(null);
                        setAuthMap((m) => ({ ...m, [it.id]: { ...auth, auth_status: "pending" } }));
                        void loadAuth();
                      }}
                      onClose={() => setAuthOpen(null)}
                    />
                  </li>
                ) : (
                <li key={it.id} className={`lot${it.id === current?.id ? " is-now" : ""}`}>
                  {itemImage(it) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="lot-img" src={itemImage(it) as string} alt="" />
                  ) : (
                    <span className="lot-n" style={{ background: gradFor(it.id) }} aria-hidden="true">{String(n + 1).padStart(2, "0")}</span>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <strong>{it.name}</strong>
                    <span>
                      {isAuction(it) ? (it.status === "sold" ? `Solgt for ${kr(soldPrice(it))}` : `Budsalg fra ${kr(it.price)}`) : kr(it.price)}
                      {itemMeta(it) ? ` · ${itemMeta(it)}` : ""}
                      {sale?.buyer ? ` · @${sale.buyer.handle}` : ""}
                    </span>
                    {owner ? <span className="lot-owner">fra @{owner}</span> : null}
                    {auth.auth_required ? (
                      <span className={`auth-line ${auth.auth_status ?? "none"}`}>
                        {auth.auth_status === "approved"
                          ? "✓ Ægthed tjekket"
                          : auth.auth_status === "pending"
                            ? "Venter på ægthedstjek"
                            : auth.auth_status === "rejected"
                              ? "Ægthedstjek afvist"
                              : "Skal ægthedstjekkes"}
                        {(auth.auth_status === null || auth.auth_status === "rejected") && it.status !== "sold" && mine(it) ? (
                          <>
                            {" · "}
                            <button className="linkbtn" type="button" onClick={() => setAuthOpen(it.id)}>
                              {auth.auth_status === "rejected" ? "Send nye billeder" : "Send billeder"}
                            </button>
                          </>
                        ) : null}
                      </span>
                    ) : null}
                  </div>
                  <div className="lot-r">
                    {it.id === current?.id ? (
                      <span className="chip live"><span className="live-dot white" />Vises</span>
                    ) : it.status === "sold" ? (
                      <span className="chip mine">Solgt</span>
                    ) : canShow && gone(it) ? (
                      <span className="chip" title="Gæsten er ikke med i showet længere">Gæsten er gået</span>
                    ) : canShow && blocked(it) ? (
                      <span className="chip warn" title="Kan vises, når Relived har tjekket den">Afventer tjek</span>
                    ) : canShow ? (
                      <button className="btn btn-ghost btn-sm" type="button" disabled={busy || bidRunning} onClick={() => present(it.id)}>Vis</button>
                    ) : (
                      <span className={`chip${isAuction(it) && it.status === "queued" ? " bid" : ""}`}>
                        {it.status === "unsold" ? "Ikke solgt" : isAuction(it) ? "Budsalg" : "I køen"}
                      </span>
                    )}
                    {canRemove ? (
                      <span style={{ display: "flex", gap: 10 }}>
                        <button className="linkbtn" type="button" onClick={() => setEditing(it.id)} aria-label={`Ret ${it.name}`}>Ret</button>
                        <button className="linkbtn" type="button" onClick={() => removeItem(it.id)} aria-label={`Fjern ${it.name}`}>Fjern</button>
                      </span>
                    ) : ended && it.status === "unsold" && mine(it) ? (
                      <Link className="linkbtn" href={itemHref(it)}>{it.for_sale ? "Til salg" : "Ikke til salg"}</Link>
                    ) : null}
                  </div>
                </li>
                )
              );
            })}
          </ul>
        ) : (
          <p className="muted" style={{ fontSize: ".875rem" }}>Læg de varer ind, du vil vise frem. Med billeder og beskrivelse kan købere finde dem før showet.</p>
        )}
      </div>
      {!ended && !out ? (
        <div data-tour="item-form">
          {props.pileReady ? (
            <PileFilm sellerId={me.id} showId={show.id} showCategory={show.category} nextPosition={nextPosition} hideCats={props.hideCats} parcelReady={props.parcelReady} pickupReady={props.pickupReady} onSaved={saved} />
          ) : null}
          <ItemForm sellerId={me.id} showId={show.id} showCategory={show.category} nextPosition={nextPosition} aiReady={props.aiReady} hideCats={props.hideCats} parcelReady={props.parcelReady} pickupReady={props.pickupReady} onSaved={saved} />
        </div>
      ) : null}
      {guestsReady && !out ? (
        <div data-tour="guests">
        <GuestsBox
          showId={show.id}
          isHost={isHost}
          host={{ handle: host.handle, avatar_path: host.avatar_path ?? null }}
          guests={guests}
          meId={me.id}
          ended={ended}
          onChanged={() => void loadGuests()}
          layout={layoutReady ? layout : null}
          onLayout={changeLayout}
          onLeft={() => {
            setOut(true);
            setCameraOn(false);
            router.push("/studio");
            router.refresh();
          }}
        />
        </div>
      ) : null}
      <div className="box ship-note">
        <IconBulb />
        <span>Vis mærket og målene tæt på kameraet, og svar på spørgsmålene højt. Det giver flere salg.</span>
      </div>
    </>
  );
  const ctrlButtons = (
    <div className="ctrl">
      <button className="btn btn-ghost" type="button" disabled={!live || busy || !next || bidRunning} onClick={() => next && present(next.id)}>
        Vis næste
      </button>
      {auction ? (
        <button
          className="btn btn-red"
          type="button"
          disabled={!live || busy || auction.status !== "live" || Boolean(auction.auction_ends_at)}
          onClick={() => rpc("start_auction", { p_item: auction.id, p_seconds: AUCTION_SECONDS })}
        >
          {bidRunning ? `Budsalg ${bidLeft} s` : auction.auction_ends_at ? "Budsalget er slut" : `Start budsalg ${AUCTION_SECONDS} s`}
        </button>
      ) : (
        <button
          className="btn btn-ghost"
          type="button"
          disabled={!live || busy || !current || current.status === "sold" || (rushLeft ?? 0) > 0}
          onClick={() => current && rpc("start_rush", { p_item: current.id, p_seconds: 10 })}
        >
          Lynrunde 10 s
        </button>
      )}
    </div>
  );
  const chatControls = (
    <>
      <span className="bigchat-label" id="bc-label">Chat i videoen</span>
      <div className="chatsize" role="radiogroup" aria-labelledby="bc-label">
        {CHAT_SIZES.map((c) => (
          <button
            key={c.key}
            type="button"
            role="radio"
            aria-checked={chatSize === c.key}
            className={chatSize === c.key ? "on" : undefined}
            onClick={() => pickChatSize(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <Link className="bigchat-screen" href={`/studio/${show.id}/chat`} target="_blank" rel="noopener">
        Vis chatten på en anden skærm ↗
      </Link>
    </>
  );
  const ticker = (
    <div className="ticker">
      <div><span className="k">Seere</span><span className="v">{live ? viewers : 0}</span></div>
      <div><span className="k">{isHost && !guests.length ? "Solgt" : "Dine solgt"}</span><span className="v">{isHost && !guests.length ? sold.length : mineSold.length}</span></div>
      <div><span className="k">{isHost && !guests.length ? "Omsætning" : "Din omsætning"}</span><span className="v">{kr(revenue)}</span></div>
    </div>
  );

  return (
    <div className="wrap">
      <div style={{ paddingTop: 22 }}>
        <nav className="crumbs" aria-label="Brødkrummer">
          <Link href="/konto">Min konto</Link>
          <span aria-hidden="true">/</span>
          <Link href="/studio">Mine shows</Link>
          <span aria-hidden="true">/</span>
          <span>Studie</span>
        </nav>
      </div>
      <div className="studio">
        <aside className="show-side left" aria-label="Køen">
          {sheet === "queue" ? null : queuePanel}
        </aside>

        <div style={{ minWidth: 0 }}>
          <div className="studio-bar">
            <div style={{ minWidth: 0 }}>
              <h1 className="h3">{show.title}</h1>
              <span className="muted" style={{ fontSize: ".875rem" }}>
                {isHost
                  ? live
                    ? "Du er live"
                    : ended
                      ? "Showet er slut"
                      : when(show.starts_at)
                  : live
                    ? `Live hos @${host.handle}`
                    : ended
                      ? "Showet er slut"
                      : `${when(show.starts_at)} · gæst hos @${host.handle}`}{" "}
                ·{" "}
                <button className="linkbtn" type="button" onClick={copyLink} data-tour="share">Kopiér link til showet</button>
                {" · "}
                <button className="linkbtn" type="button" onClick={() => setTour((n) => n + 1)}>Rundvisning</button>
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {visReady && isHost && !ended ? (
                <button
                  className="vis-toggle"
                  type="button"
                  aria-pressed={closed}
                  disabled={visBusy}
                  onClick={toggleClosed}
                  title={closed ? "Showet er kun for inviterede. Tryk for at åbne det for alle." : "Skal showet kun være for inviterede? Tryk, så får du et link."}
                >
                  Lukket{closed ? " ✓" : ""}
                </button>
              ) : closed ? (
                <span className="b-closed">Lukket</span>
              ) : null}
              {langReady && isHost && !ended ? (
                <button
                  className="lang-toggle"
                  type="button"
                  aria-pressed={lang === "en"}
                  disabled={langBusy}
                  onClick={toggleLang}
                  title={lang === "en" ? "Showet er på engelsk. Tryk for at sætte det til dansk." : "Er showet på engelsk? Tryk, så kan engelsktalende købere finde det."}
                >
                  English{lang === "en" ? " ✓" : ""}
                </button>
              ) : lang === "en" ? (
                <span className="b-lang" lang="en">English</span>
              ) : null}
              {live ? (
                <span className="chip live"><span className="live-dot white" />Live</span>
              ) : (
                <span className="chip">{ended ? "Slut" : "Ikke live"}</span>
              )}
              <span className="timer">{live ? elapsed(startedMs) : "00:00"}</span>
            </div>
          </div>
          <div className={stage.cls}>
          <div className="player" data-tour="player">
            <div className="screen">
              {cameraOn && video ? (
                <StudioVideo
                  token={video.token}
                  url={video.url}
                  onViewers={setViewers}
                  onError={onVideoError}
                  onDeviceError={onDeviceError}
                  onCamera={setCameraReady}
                  onSnapshot={isHost ? onSnapshot : undefined}
                  snapshotEvery={isHost && live ? 60000 : null}
                  shown={live ? capture : null}
                  film={live ? film : null}
                  onClip={onClip}
                  onClipDone={onClipDone}
                  onPhotos={onPhotos}
                  layout={layout}
                  active={current?.seller_id ?? null}
                  onRoom={setRoom}
                />
              ) : live ? (
                <div className="screen-dark" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="feed" src={cover} alt="" />
              )}
              <div className="shade" />
              <ScreenTop
                handle={host.handle}
                avatarPath={host.avatar_path}
                area={host.area}
                live={live}
                viewers={viewers}
                guests={guests}
                badges={
                  live && !out ? (
                    <>
                      <button className="v-pill" type="button" onClick={() => setSheet("queue")}>
                        Kø <b>{isHost ? queued.length : queued.filter(mine).length}</b>
                      </button>
                      <button className="v-pill" type="button" onClick={() => setSheet("more")}>
                        Mere
                      </button>
                    </>
                  ) : null
                }
              />

              {out ? (
                <div className="pre-live">
                  <strong style={{ fontSize: "1.25rem" }}>Du er ikke med i showet længere</strong>
                  <span style={{ maxWidth: "32ch" }}>Dine varer i køen kommer til salg, når showet slutter. Du finder dem under Mine shows.</span>
                  <Link className="btn btn-red btn-sm" href="/studio">Til mine shows</Link>
                </div>
              ) : !live && !ended && !isHost ? (
                <div className={preCls}>
                  <strong style={{ fontSize: "1.25rem" }}>Du er gæst hos @{host.handle}</strong>
                  {!cameraOn ? (
                    <>
                      <span style={{ maxWidth: "32ch" }}>
                        Showet starter, når @{host.handle} går live. Tænd kameraet, og tjek billede og lyd. Ingen seere kan se dig endnu.
                      </span>
                      <button className="btn btn-red" type="button" onClick={() => setCameraOn(true)}>Tænd kameraet</button>
                    </>
                  ) : (
                    <ul className="checks">
                      <li className={cameraReady ? "" : "wait"}>{cameraReady ? "Kameraet virker" : "Venter på kameraet …"}</li>
                      {checking ? <CamChecks light={light} mic={mic} /> : null}
                      <li className={queued.some(mine) ? "" : "wait"}>{queued.some(mine) ? `${queued.filter(mine).length} af dine varer i køen` : "Læg dine varer i køen"}</li>
                      <li className="wait">Venter på, at @{host.handle} går live …</li>
                    </ul>
                  )}
                  {videoErr ? <span className="err-msg" role="alert">{videoErr}</span> : null}
                </div>
              ) : !live && !ended ? (
                <div className={preCls}>
                  {count !== null ? (
                    <div className="count" aria-live="assertive">{count}</div>
                  ) : counting && countLeft !== null ? (
                    <>
                      <span className="label" style={{ color: "#fff" }}>Live om</span>
                      <div className="cd-big" role="timer" aria-live="off">{mmss(countLeft)}</div>
                      <span style={{ maxWidth: "32ch" }}>
                        {cameraOn && cameraReady
                          ? "Seerne ser nedtællingen, og chatten er åben. Ingen kan se dit kamera endnu."
                          : "Tænd kameraet, så du går live af dig selv, når tiden er gået."}
                      </span>
                      {checking ? (
                        <ul className="checks">
                          <CamChecks light={light} mic={mic} />
                        </ul>
                      ) : null}
                      {waitTrack ? (
                        <span className="wm-now">
                          <span className="wm-bars" aria-hidden="true"><i /><i /><i /></span>
                          Seerne kan høre {waitTrack.title} · {waitTrack.artist}
                        </span>
                      ) : null}
                      {!cameraOn ? (
                        <button className="btn btn-red" type="button" onClick={() => setCameraOn(true)}>Tænd kameraet</button>
                      ) : (
                        <button className="btn btn-red" type="button" disabled={!cameraReady || busy} onClick={() => { autoLive.current = true; setCount(3); }}>
                          <span className="live-dot white" aria-hidden="true" />
                          Gå live nu
                        </button>
                      )}
                      <button className="linkbtn" type="button" disabled={busy} onClick={() => rpc("stop_countdown", { p_show: show.id }, "Nedtællingen er stoppet.")}>
                        Stop nedtælling
                      </button>
                    </>
                  ) : props.needsMitid ? (
                    <>
                      <strong style={{ fontSize: "1.25rem" }}>Bekræft, hvem du er</strong>
                      <span style={{ maxWidth: "30ch" }}>Før du går live første gang, skal du bekræfte dig med MitID. Det tager et minut.</span>
                      <MitIdButton next={`/studio/${show.id}`} />
                    </>
                  ) : !cameraOn ? (
                    <>
                      <strong style={{ fontSize: "1.25rem" }}>Klar til at gå live?</strong>
                      <span style={{ maxWidth: "30ch" }}>Tænd kameraet, og tjek billede og lyd. Ingen kan se dig, før du trykker Gå live.</span>
                      <button className="btn btn-red" type="button" onClick={() => setCameraOn(true)}>Tænd kameraet</button>
                    </>
                  ) : (
                    <>
                      <strong style={{ fontSize: "1.25rem" }}>Klar til at gå live?</strong>
                      <ul className="checks">
                        <li className={cameraReady ? "" : "wait"}>{cameraReady ? "Kameraet virker" : "Venter på kameraet …"}</li>
                        {checking ? <CamChecks light={light} mic={mic} /> : null}
                        <li className={queued.length ? "" : "wait"}>{queued.length ? `${queued.length} ${vareOrd(queued.length)} i køen` : "Læg varer i køen"}</li>
                      </ul>
                      <button className="btn btn-red" type="button" disabled={!cameraReady || busy} onClick={() => setCount(3)}>
                        <span className="live-dot white" aria-hidden="true" />
                        Gå live nu
                      </button>
                      {props.countdownReady ? (
                        pickCountdown ? (
                          <div className="cd-setup">
                            <MusicPick value={music} onChange={setMusic} disabled={busy} />
                            <div className="cd-pick" role="group" aria-label="Start nedtælling">
                              <span>Gå live om</span>
                              {COUNTDOWN_MINUTES.map((m) => (
                                <button key={m} className="btn btn-line btn-sm" type="button" disabled={busy} onClick={() => startCountdown(m)}>
                                  {m} min
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <button className="linkbtn cd-open" type="button" disabled={busy} onClick={() => setPickCountdown(true)}>
                            Start en nedtælling i stedet
                          </button>
                        )
                      ) : null}
                    </>
                  )}
                  {videoErr ? <span className="err-msg" role="alert">{videoErr}</span> : null}
                </div>
              ) : null}

              {live && !cameraOn && !out ? (
                <div className="pre-live">
                  <strong style={{ fontSize: "1.25rem" }}>Kameraet er slukket</strong>
                  <span>
                    {isHost
                      ? "Dine seere kan ikke se dig lige nu. Tænder du ikke kameraet igen inden 15 minutter, slutter showet af sig selv."
                      : `Seerne ser @${host.handle} lige nu. Tænd kameraet, så du er klar, når dine varer bliver vist.`}
                  </span>
                  <button className="btn btn-red" type="button" onClick={() => setCameraOn(true)}>Tænd kameraet igen</button>
                  {videoErr ? <span className="err-msg" role="alert">{videoErr}</span> : null}
                </div>
              ) : live && videoErr ? (
                <div className="stage-msg err-msg">{videoErr}</div>
              ) : null}

              {ended ? (
                <div className="pre-live">
                  <strong style={{ fontSize: "1.25rem" }}>Showet er slut</strong>
                  <span>{isHost ? `${sold.length} solgt` : `${mineSold.length} af dine varer solgt`} · {kr(revenue)} til dig</span>
                  <Link className="btn btn-red btn-sm" href="/studio">Til mine shows</Link>
                </div>
              ) : null}

              {live ? (
                <>
                  {current?.status === "sold" ? (
                    <div className="v-flag">
                      Solgt{saleFor(current.id)?.buyer ? ` til @${saleFor(current.id)?.buyer?.handle}` : current.high_handle ? ` til @${current.high_handle}` : ""}
                      {isAuction(current) ? ` for ${kr(soldPrice(current))}` : ""}!
                    </div>
                  ) : auction && auction.status === "unsold" && auction.auction_ends_at ? (
                    <div className="v-flag">Ingen bud</div>
                  ) : null}
                  {bidRunning ? (
                    <div className="v-rush bid" role="timer">Budsalg <span>{bidLeft}</span></div>
                  ) : null}
                  {current && current.status !== "sold" && rushLeft !== null ? (
                    <div className="v-rush" role="timer">{rushLeft > 0 ? <>Lynrunde <span>{rushLeft}</span></> : "Lynrunden er slut"}</div>
                  ) : null}
                  {!out ? <BigChat messages={messages} size={chatSize} /> : null}
                  {live && !out ? <FullscreenButton full={stage.full} onClick={stage.toggle} close /> : null}
                  {live && cameraOn && cameraReady && current && mine(current) && !out ? (
                    <FilmButton
                      filming={film?.itemId === current.id ? Math.max(1, CLIP_SECONDS - Math.floor((Date.now() - film.key) / 1000)) : null}
                      state={clipState[current.id] ?? null}
                      onStart={() => setFilm({ key: Date.now(), itemId: current.id })}
                      onStop={() => setFilm(null)}
                    />
                  ) : null}
                  <NowCard
                    swipe={isHost}
                    onNext={() => next && present(next.id)}
                    onPrev={() => prev && present(prev.id)}
                    canNext={Boolean(live && !busy && next && !bidRunning)}
                    canPrev={Boolean(live && !busy && prev && !bidRunning)}
                    nextName={next?.name ?? null}
                    prevName={prev?.name ?? null}
                  >
                    <span
                      className="v-thumb"
                      style={
                        current && itemImage(current)
                          ? { backgroundImage: `url("${itemImage(current)}")`, backgroundSize: "cover", backgroundPosition: "center" }
                          : { background: current ? gradFor(current.id) : "rgba(255,255,255,.12)" }
                      }
                      aria-hidden="true"
                    >
                      {current && !itemImage(current) ? String(items.indexOf(current) + 1).padStart(2, "0") : current ? "" : "…"}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="v-pin">
                        {current ? (auction ? "Budsalg" : "Vises nu") : "Ingen vare vises"}
                        {current && !mine(current) ? ` · @${ownerHandle(current) ?? ""}` : current && guests.length ? " · din" : ""}
                      </div>
                      <div className="v-name">{current ? current.name : !isHost ? `@${host.handle} viser næste vare frem` : next ? `Næste: ${next.name}` : "Køen er tom"}</div>
                      <div className="v-meta">
                        {auction
                          ? auction.high_bid
                            ? `Højeste bud: ${auction.high_handle} · ${auction.bid_count} ${auction.bid_count === 1 ? "bud" : "bud"}`
                            : auction.auction_ends_at
                              ? "Ingen bud endnu"
                              : `Start ${kr(auction.price)} · Tryk Start budsalg`
                          : current
                            ? itemMeta(current) || " "
                            : isHost
                              ? "Swipe, eller tryk Vis næste"
                              : " "}
                      </div>
                    </div>
                    {current ? (
                      <span className="v-buy" aria-hidden="true">{kr(auction?.high_bid ?? current.price)}</span>
                    ) : null}
                  </NowCard>
                  {cameraOn && video && !out ? (
                    <Reactions room={room} role={isHost ? "host" : "guest"} hostIdentity={`seller:${host.id}`} />
                  ) : null}
                  {sheet === "queue" ? (
                    <VideoSheet title="Varer i showet" onClose={closeSheet} tall>
                      {queuePanel}
                    </VideoSheet>
                  ) : sheet === "more" ? (
                    <VideoSheet title={show.title} onClose={closeSheet}>
                      {ticker}
                      <div className="bigchat-ctrl in-sheet">{chatControls}</div>
                      <button className="btn btn-line btn-block" type="button" onClick={copyLink}>Kopiér link til showet</button>
                      {isHost ? (
                        <button
                          className="btn btn-line btn-block"
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setSheet(null);
                            setConfirmEnd(true);
                          }}
                        >
                          Afslut show
                        </button>
                      ) : null}
                    </VideoSheet>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
          {live && isHost && !out ? <div className="vstage-foot studio-foot">{ctrlButtons}</div> : null}
          </div>
          {!ended && !out ? (
            <div className="bigchat-ctrl">
              {chatControls}
            </div>
          ) : null}
          <div className="studio-ctrl">
            <div className="box" data-tour="ticker">
              {ticker}
            </div>
            {isHost ? (
            <div className="box" style={{ display: "flex", flexDirection: "column", gap: 8 }} data-tour="ctrl">
              {ctrlButtons}
              <button className="btn btn-line btn-block" type="button" disabled={!live || busy} onClick={() => setConfirmEnd(true)}>
                Afslut show
              </button>
            </div>
            ) : (
              <div className="box guest-ctrl" data-tour="ctrl">
                <p className="fine">
                  @{host.handle} styrer showet: hvad der vises, budsalg og lynrunder. Når en af dine varer bliver vist, er det dit kamera,
                  seerne ser stort.
                </p>
              </div>
            )}
          </div>
          {live && isHost ? (
            <p className="fine" style={{ textAlign: "center", marginTop: 10 }}>
              Hold studiet åbent og kameraet tændt. Er de slukket i 15 minutter, slutter showet af sig selv. Hold varen tæt på
              kameraet, når du viser den frem. Vi vælger det billede, hvor den ses bedst, og gemmer de første 15 sekunder som video
              på varens side, hvis den ikke bliver solgt.
            </p>
          ) : null}
          {live && !isHost && !out ? (
            <p className="fine" style={{ textAlign: "center", marginTop: 10 }}>
              Hold studiet åbent og kameraet tændt. Hold varen tæt på kameraet, når den bliver vist. Vi vælger det billede, hvor den
              ses bedst, og gemmer de første 15 sekunder som video på varens side, hvis den ikke bliver solgt.
            </p>
          ) : null}
          {!live && !ended && isHost ? (
            <p className="fine" style={{ textAlign: "center", marginTop: 10 }}>
              Planlagte shows kan slettes.{" "}
              <button className="linkbtn" type="button" onClick={deleteShow} disabled={busy}>Slet showet</button>
            </p>
          ) : null}
        </div>

        <aside className="show-side" aria-label="Styring og chat" data-tour="chat">
          <Chat showId={show.id} messages={messages} me={me} live={live || counting} loginHref="/login" hint="Seerne skriver her" canModerate={isHost} />
        </aside>
      </div>

      <StudioTour role={isHost ? "host" : "guest"} host={host.handle} auto={!live && !ended && !out} replay={tour} />

      {confirmEnd ? (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="m-end">
          <div className="modal-card">
            <span className="label red">Afslut show</span>
            <h2 className="h2" id="m-end" style={{ fontSize: "2rem" }}>Vil du afslutte showet?</h2>
            <p className="muted">Videoen stopper for alle seere. Varer, der ikke er solgt, bliver sat til salg til fast pris, så de kan købes bagefter.</p>
            <div className="ctas">
              <button className="btn btn-red" type="button" onClick={endShow}>Ja, afslut</button>
              <button className="btn btn-line" type="button" onClick={() => setConfirmEnd(false)}>Fortsæt showet</button>
            </div>
          </div>
        </div>
      ) : null}

      {summary ? (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="m-sum">
          <div className="modal-card">
            <span className="label red">Showet er slut</span>
            <h2 className="h2" id="m-sum" style={{ fontSize: "2rem" }}>Flot show, {props.profile.display_name || props.profile.handle}!</h2>
            <div className="ticker" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
              <div><span className="k">Solgte varer</span><span className="v">{sold.length}</span></div>
              <div><span className="k">Omsætning</span><span className="v">{kr(revenue)}</span></div>
            </div>
            <p className="muted">
              {items.length - sold.length
                ? `${items.length - sold.length} ${vareOrd(items.length - sold.length)} blev ikke solgt. De er nu til salg til fast pris under Til salg. Du kan rette prisen eller tage dem af under Mine shows.`
                : "Alt blev solgt. Godt gået!"}
            </p>
            <div className="ctas">
              <Link className="btn btn-red" href="/studio">Til mine shows</Link>
              <button className="btn btn-line" type="button" onClick={() => setSummary(false)}>Luk</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
