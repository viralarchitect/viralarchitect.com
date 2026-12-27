"use client";

import { useEffect, useState } from "react";

export function TypedText({ text, speed = 22 }: { text: string; speed?: number }) {
  const [shown, setShown] = useState("");
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;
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
    <span className="typed-text">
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
