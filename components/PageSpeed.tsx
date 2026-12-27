"use client";

import { SpeedInsights } from "@vercel/speed-insights/next";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import type { BeforeSendMiddleware } from "@vercel/speed-insights";
import { SITE_URL } from "@/lib/seo";

// Only the public portfolio. Never report link parameters, anchors or unknown routes.
export const filterVital: BeforeSendMiddleware = (event) => {
  if (window.location.origin !== SITE_URL || window.location.pathname !== "/") return null;
  if (event.route && event.route !== "/") return null;
  try {
    const url = new URL(event.url);
    return url.origin === SITE_URL && url.pathname === "/"
      ? { ...event, url: SITE_URL + "/" }
      : null;
  } catch {
    return null;
  }
};

// An origin cannot change without a full navigation. Keep the initial client
// render in sync with the server before mounting the SDK's Suspense boundary.
const subscribe = () => () => {};
const productionHost = () => window.location.origin === SITE_URL;

export function PageSpeed() {
  const path = usePathname();
  const live = useSyncExternalStore(subscribe, productionHost, () => false);
  return path === "/" && live ? <SpeedInsights sampleRate={1} beforeSend={filterVital} /> : null;
}
