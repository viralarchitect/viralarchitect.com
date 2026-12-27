"use client";

import { useEffect, useRef, useState } from "react";

export function TypedText({ text, speed = 22 }: { text: string; speed?: number }) {
  const label = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState("");
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Slow hydration must not erase a statement the visitor is already reading.
    if (motion.matches || !label.current || getComputedStyle(label.current).opacity !== "0") return;
    let index = 0;
    const timer = setInterval(() => {
      index++;
      setShown(text.slice(0, index));
      if (index >= text.length) clearInterval(timer);
    }, speed);
    function finish() {
      clearInterval(timer);
      setShown(text);
    }
    motion.addEventListener("change", finish);
    return () => {
      clearInterval(timer);
      motion.removeEventListener("change", finish);
    };
  }, [text, speed]);

  return (
    <span ref={label} className="typed-text" data-pending={!shown}>
      <span>
        {text}
        <span aria-hidden="true" className="blink-cursor">
          _
        </span>
      </span>
      {shown && shown !== text && (
        <span className="typed-progress" aria-hidden="true">
          {shown}
          <span className="blink-cursor">_</span>
        </span>
      )}
    </span>
  );
}
