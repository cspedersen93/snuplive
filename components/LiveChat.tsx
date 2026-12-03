"use client";

import Link from "next/link";
import { useState } from "react";
import { gradFor } from "@/lib/format";
import { getSupabase } from "@/lib/supabase/client";
import { errorText, toast } from "@/lib/toast";
import type { Message } from "@/lib/types";
import type { Me } from "@/components/useMe";
import { LevelChip } from "@/components/Level";
import { useLevels } from "@/components/useLevels";
import { useStickToBottom } from "@/components/useStickToBottom";

/**
 * Chatten oven på videoen hos seerne: beskederne nederst til venstre og skrivefeltet lige under,
 * så man kan læse, rulle tilbage og skrive uden at forlade videoen. Bruges på telefon og i fuld skærm
 * (på computer står chatten ved siden af videoen).
 */
export default function LiveChat({
  showId,
  messages,
  me,
  loginHref,
}: {
  showId: string;
  messages: Message[];
  me: Me | null | undefined;
  loginHref: string;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const levelOf = useLevels(messages.map((m) => (m.kind === "event" ? null : m.user_id)));
  const last = messages.length ? messages[messages.length - 1].id : null;
  const { ref, onScroll, toEnd, unread } = useStickToBottom(last);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || !me || busy) return;
    setBusy(true);
    const { error } = await getSupabase().from("messages").insert({ show_id: showId, user_id: me.id, body });
    setBusy(false);
    if (error) return toast(errorText(error));
    setText("");
    toEnd();
  }

  return (
    <div className="v-chat">
      <div className="v-chat-log" ref={ref} onScroll={onScroll} role="log" aria-label="Chat" tabIndex={0}>
        {messages.map((m) =>
          m.kind === "event" ? (
            <div key={m.id} className="msg event">{m.body}</div>
          ) : (
            <div key={m.id} className={`msg${m.from_seller ? " seller" : ""}`} style={{ ["--c" as string]: gradFor(m.handle) }}>
              <i />
              <div>
                <b>
                  {m.handle}
                  <LevelChip
                    level={m.from_seller ? levelOf(m.user_id)?.seller_level : levelOf(m.user_id)?.buyer_level}
                    role={m.from_seller ? "seller" : "buyer"}
                  />
                </b>
                {m.body}
              </div>
            </div>
          ),
        )}
      </div>
      {unread ? (
        <button className="v-chat-new" type="button" onClick={toEnd}>
          Nye beskeder <span aria-hidden="true">↓</span>
        </button>
      ) : null}
      {me ? (
        <form className="v-chat-form" onSubmit={send}>
          <label htmlFor={`vchat-${showId}`} className="sr-only">Skriv i chatten</label>
          <input
            id={`vchat-${showId}`}
            type="text"
            value={text}
            maxLength={300}
            onChange={(e) => setText(e.target.value)}
            placeholder="Skriv en besked …"
            autoComplete="off"
            enterKeyHint="send"
          />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Send">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
            </svg>
          </button>
        </form>
      ) : me === null ? (
        <Link className="v-chat-login" href={loginHref}>Log ind for at skrive</Link>
      ) : null}
    </div>
  );
}
