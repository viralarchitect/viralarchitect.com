import { createContext, useContext, useLayoutEffect, useRef } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);
export { gsap };

export const PlaybackPaused = createContext(false);

// Own one timeline per phase. Pausing the demo must not pause unrelated GSAP work.
export function usePhaseTimeline(
  build: (timeline: gsap.core.Timeline) => void,
  config: Parameters<typeof useGSAP>[1],
) {
  const paused = useContext(PlaybackPaused);
  const current = useRef<gsap.core.Timeline | null>(null);
  useGSAP(() => {
    const timeline = gsap.timeline();
    current.current = timeline;
    build(timeline);
  }, config);
  useLayoutEffect(() => {
    current.current?.paused(paused);
  }, [paused]);
}
