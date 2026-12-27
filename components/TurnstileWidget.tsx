"use client";

import { useEffect, useRef } from "react";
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

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let loader: HTMLScriptElement | undefined;
    let observer: ResizeObserver | undefined;
    let id: string | undefined;
    let compact: boolean | undefined;
    let generation = 0;
    function render() {
      if (!element) return;
      const api = window.turnstile;
      if (!api) {
        onChange(null);
        return;
      }
      const narrow = element.clientWidth < 300;
      if (compact === narrow) return;
      compact = narrow;
      const current = ++generation;
      if (id !== undefined) {
        api.remove(id);
        id = undefined;
      }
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
    function start() {
      if (!element) return;
      render();
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(render);
        observer.observe(element);
      }
    }
    if (window.turnstile) start();
    else {
      // Own the failed script element so a retry actually performs another request.
      loader = document.createElement("script");
      loader.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      loader.async = true;
      loader.onload = start;
      loader.onerror = () => onChange(null);
      document.head.append(loader);
    }
    return () => {
      generation++;
      observer?.disconnect();
      if (loader) {
        loader.onload = loader.onerror = null;
        if (!window.turnstile) loader.remove();
      }
      if (id !== undefined) window.turnstile?.remove(id);
    };
  }, [siteKey, onChange]);

  return <div className="uplink-turnstile" ref={container} />;
}
