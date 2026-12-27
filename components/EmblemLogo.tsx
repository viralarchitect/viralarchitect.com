"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { attachEmblemHover } from "@/lib/emblem-hover";

const LOGO_SRC = "/Viral-Architect-Logo.svg";

export function EmblemLogo() {
  const containerRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const layer = layerRef.current;
    if (!container || !layer) return;
    const controller = new AbortController();
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateFocus = () => {
      container.tabIndex = motion.matches ? -1 : 0;
    };
    let detachHover: (() => void) | undefined;

    fetch(LOGO_SRC, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/svg+xml"))
          return;
        const doc = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
        if (controller.signal.aborted || doc.querySelector("parsererror")) return;
        const svg = doc.querySelector("svg");
        if (!svg || !svg.querySelector("rect.bright-square")) return;
        layer.replaceChildren(svg);
        detachHover = attachEmblemHover(container, svg);
        updateFocus();
        motion.addEventListener("change", updateFocus);
      })
      .catch(() => {
        if (!controller.signal.aborted) layer.replaceChildren();
      });

    return () => {
      controller.abort();
      motion.removeEventListener("change", updateFocus);
      detachHover?.();
      layer.replaceChildren();
    };
  }, []);

  return (
    <div ref={containerRef} className="emblem-logo" role="img" aria-label="Viral Architect logo">
      <div className="emblem-layer" ref={layerRef} aria-hidden="true" />
      <Image src={LOGO_SRC} width={400} height={400} alt="" unoptimized loading="eager" />
    </div>
  );
}
