"use client";

import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/Panel";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { UPLINK } from "@/content/profile";
import {
  UPLINK_MAX_CALLSIGN,
  UPLINK_MAX_EMAIL,
  UPLINK_MAX_MESSAGE,
  validateUplinkFields,
} from "@/lib/uplink-validation";

type Status = { kind: "idle" | "sending" | "sent" | "error"; message: string };
const idle: Status = { kind: "idle", message: "" };

function ContactForm({ siteKey }: { siteKey: string }) {
  const [status, setStatus] = useState(idle);
  // An empty string means the challenge is pending. Null means it is unavailable.
  const [token, setToken] = useState<string | null>("");
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);
  const sending = status.kind === "sending";

  useEffect(() => {
    if (token !== "") return;
    const timer = setTimeout(() => setToken(null), 30000);
    return () => clearTimeout(timer);
  }, [token, attempt]);

  function retry() {
    setToken("");
    setAttempt((value) => value + 1);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = validateUplinkFields({ ...Object.fromEntries(data), turnstileToken: token });
    if ("error" in result) {
      setStatus({ kind: "error", message: result.error });
      return;
    }
    busy.current = true;
    setStatus({ kind: "sending", message: "Sending…" });
    try {
      const response = await fetch("/api/uplink", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...result.value, _checksum: data.get("_checksum") }),
        signal: AbortSignal.timeout(25000),
      });
      const payload = await response.json().catch(() => null);
      if (response.ok && payload?.ack) {
        form.reset();
        setStatus({ kind: "sent", message: "Message sent. Thanks for getting in touch." });
      } else {
        setStatus({
          kind: "error",
          message:
            response.status === 403
              ? "Please complete the new spam check, then try again."
              : response.status === 503
                ? "Verification is unavailable. Please email me directly."
                : "Your message could not be sent. Please try again or email me directly.",
        });
      }
    } catch {
      setStatus({
        kind: "error",
        message:
          "Delivery couldn’t be confirmed. Your draft is still here. You can also email me directly.",
      });
    } finally {
      busy.current = false;
      retry();
    }
  }

  return (
    <form
      className="uplink-form"
      method="post"
      action="/api/uplink"
      onSubmit={onSubmit}
      onInput={() => {
        if (!sending && status.kind !== "idle") setStatus(idle);
      }}
    >
      <input
        className="uplink-honeypot"
        type="text"
        name="_checksum"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
      />
      <div className="prompt-line">
        <label htmlFor="f-callsign">Name</label>
        <input
          id="f-callsign"
          name="callsign"
          autoComplete="name"
          maxLength={UPLINK_MAX_CALLSIGN}
          readOnly={sending}
          required
        />
      </div>
      <div className="prompt-line">
        <label htmlFor="f-freq">Email</label>
        <input
          id="f-freq"
          name="freq"
          type="email"
          autoComplete="email"
          maxLength={UPLINK_MAX_EMAIL}
          readOnly={sending}
          required
        />
      </div>
      <div className="prompt-line">
        <label htmlFor="f-msg">Message</label>
        <textarea
          id="f-msg"
          name="msg"
          maxLength={UPLINK_MAX_MESSAGE}
          readOnly={sending}
          required
        />
      </div>
      <TurnstileWidget siteKey={siteKey} key={attempt} onChange={setToken} />
      <div className="uplink-actions">
        <button className="execute-btn" type="submit" disabled={!token || sending}>
          {sending ? "Sending…" : "Send message ↗"}
        </button>
        {token === null && !sending && (
          <button className="execute-btn" type="button" onClick={retry}>
            Retry spam check
          </button>
        )}
      </div>
      <p className={"form-status " + status.kind} role="status">
        {status.message ||
          (token === null
            ? "Spam check unavailable. Retry or use the email link."
            : !token
              ? "Waiting for spam verification. You can also email me directly."
              : "")}
      </p>
    </form>
  );
}

export function Uplink() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  return (
    <section className="section" id="uplink" aria-labelledby="contact-heading">
      <div className="section-head">
        <h2 id="contact-heading">
          <span className="slash">{"//"}</span> CONTACT
        </h2>
        <span className="meta">05 / CONNECT</span>
      </div>
      <Panel className="uplink-panel">
        <div className="contact-layout">
          <div>
            <h3>Let’s talk.</h3>
            <p>Have a project, a systems challenge, or a question about my work?</p>
            <a className="contact-email" href={`mailto:${UPLINK.displayEmail}`}>
              {UPLINK.displayEmail} ↗
            </a>
          </div>
          {siteKey && (
            <>
              <noscript>
                <style>{".uplink-form { display: none; }"}</style>
              </noscript>
              <ContactForm siteKey={siteKey} />
            </>
          )}
        </div>
      </Panel>
    </section>
  );
}
