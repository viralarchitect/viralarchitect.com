"use client";

import { useEffect, useRef, useState } from "react";
import { Panel } from "@/components/Panel";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { UPLINK } from "@/content/profile";
import { identifyDraft } from "@/lib/uplink-submission";
import {
  UPLINK_MAX_CALLSIGN,
  UPLINK_MAX_EMAIL,
  UPLINK_MAX_MESSAGE,
  validateUplinkFields,
} from "@/lib/uplink-validation";

type Status = {
  kind: "idle" | "sending" | "sent" | "error" | "challenge" | "unavailable" | "uncertain";
  message: string;
};
const idle: Status = { kind: "idle", message: "" };
const uncertain: Status = {
  kind: "uncertain",
  message:
    "We lost the confirmation. Retry this draft in this tab within 48 hours to check or finish sending it.",
};

function ContactForm({ siteKey }: { siteKey: string }) {
  const [status, setStatus] = useState(idle);
  // An empty string means the challenge is pending. Null means it is unavailable.
  const [token, setToken] = useState<string | null>("");
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);
  const pending = useRef(new Map<string, string>());
  const sending = status.kind === "sending";

  useEffect(() => {
    if (token !== "" || status.kind === "unavailable") return;
    const timer = setTimeout(() => setToken(null), 30000);
    return () => clearTimeout(timer);
  }, [token, attempt, status.kind]);

  function retry() {
    setToken("");
    setAttempt((value) => value + 1);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || status.kind === "unavailable") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = validateUplinkFields({ ...Object.fromEntries(data), turnstileToken: token });
    if ("error" in result) {
      setStatus({ kind: "error", message: result.error });
      return;
    }
    if (!crypto.subtle || !crypto.randomUUID) {
      setStatus({
        kind: "error",
        message: "This browser can’t send securely. Please use the email link.",
      });
      return;
    }
    busy.current = true;
    setStatus({ kind: "sending", message: "Sending…" });
    try {
      const draft = await identifyDraft(result.value, pending.current);
      const response = await fetch("/api/uplink", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": draft.id },
        body: JSON.stringify({ ...result.value, _checksum: data.get("_checksum") }),
        signal: AbortSignal.timeout(45000),
      });
      const payload = await response.json().catch(() => null);
      if (response.status === 200 && payload?.ack === true) {
        draft.acknowledge();
        form.reset();
        setStatus({ kind: "sent", message: "Message sent. Thanks for getting in touch." });
      } else if (response.status === 202) {
        setStatus({
          kind: "uncertain",
          message: "Your message is still sending. Wait a moment, then retry to check its status.",
        });
      } else if (response.status === 409 && payload?.state === "unknown") {
        setStatus({
          kind: "error",
          message:
            "Delivery is uncertain. We’ve blocked a repeat send. Please use the email link if you need confirmation.",
        });
      } else if (response.status === 503 && payload?.state === "unavailable") {
        setStatus({
          kind: "uncertain",
          message: "We couldn’t check delivery. Keep this draft and retry in a few minutes.",
        });
      } else if (response.status === 502 && payload?.state === "retryable") {
        setStatus({ kind: "uncertain", message: "Your message wasn’t sent. Please retry." });
      } else if (response.status === 403 || response.status === 503) {
        setStatus({
          kind: response.status === 403 ? "challenge" : "unavailable",
          message:
            response.status === 403
              ? "Please complete the new spam check, then try again."
              : "The verification service is unavailable. Please email me directly or try again later.",
        });
      } else if (response.status >= 400 && response.status < 500) {
        setStatus({
          kind: "error",
          message: "Your message could not be sent. Check the fields or email me directly.",
        });
      } else {
        setStatus(uncertain);
      }
    } catch {
      setStatus(uncertain);
    } finally {
      busy.current = false;
      // Each token is single-use, even when submission fails.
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
        if (status.kind === "error" || status.kind === "uncertain" || status.kind === "sent")
          setStatus(idle);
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
      {status.kind !== "unavailable" && (
        <TurnstileWidget siteKey={siteKey} key={attempt} onChange={setToken} />
      )}
      <div className="uplink-actions">
        {status.kind === "unavailable" ? (
          <button
            key="restore"
            className="execute-btn"
            type="button"
            onClick={() => {
              retry();
              setStatus(idle);
            }}
          >
            Try again
          </button>
        ) : (
          <button className="execute-btn" type="submit" disabled={!token || sending}>
            {sending
              ? "Sending…"
              : status.kind === "uncertain"
                ? "Retry message"
                : "Send message ↗"}
          </button>
        )}
        {token === null && !sending && (
          <button className="execute-btn" type="button" onClick={retry}>
            Retry spam check
          </button>
        )}
      </div>
      <p className={"form-status " + status.kind} role="status">
        {status.kind === "challenge" && token
          ? "Spam check complete. Please send your message again."
          : status.message}
        {!sending && token === null && " Spam check unavailable. Retry or use the email link."}
        {status.kind === "idle" &&
          token === "" &&
          "Waiting for spam verification. You can also email me directly."}
      </p>
    </form>
  );
}

export function Uplink({ siteKey }: { siteKey?: string }) {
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
