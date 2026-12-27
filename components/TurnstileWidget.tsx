"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { UPLINK_ACTION } from "@/lib/uplink-validation";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action: string;
          theme: "dark";
          size: "compact" | "flexible";
          callback: (token: string) => void;
          "error-callback": () => void;
          "expired-callback": () => void;
          "timeout-callback": () => void;
        },
      ) => string;
      remove: (widgetId: string) => void;
    };
  }
}

type Props = {
  siteKey: string;
  onChange: (value: string | null) => void;
};

export function TurnstileWidget({ siteKey, onChange }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = container.current;
    if (!ready || !element) return;
    const api = window.turnstile;
    if (!api) {
      onChange(null);
      return;
    }

    let id: string | undefined;
    let compact: boolean | undefined;
    let generation = 0;
    function render() {
      if (!element || !api) return;
      const narrow = element.clientWidth < 300;
      if (compact === narrow) return;
      compact = narrow;
      const current = ++generation;
      if (id !== undefined) api.remove(id);
      const update = (token: string | null) => {
        if (current === generation) onChange(token);
      };
      update("");
      try {
        id = api.render(element, {
          sitekey: siteKey,
          action: UPLINK_ACTION,
          theme: "dark",
          size: narrow ? "compact" : "flexible",
          callback: update,
          "error-callback": () => update(null),
          "expired-callback": () => update(""),
          "timeout-callback": () => update(null),
        });
      } catch {
        update(null);
      }
    }
    render();
    const observer = new ResizeObserver(render);
    observer.observe(element);
    return () => {
      generation++;
      observer.disconnect();
      if (id !== undefined) api.remove(id);
    };
  }, [ready, siteKey, onChange]);

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
        onError={() => onChange(null)}
      />
      <div className="uplink-turnstile" ref={container} />
    </>
  );
}
