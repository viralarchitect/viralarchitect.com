import { afterEach, expect, test, vi } from "vitest";
import { attachEmblemHover } from "@/lib/emblem-hover";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("pointer and keyboard share one emblem timer and release it on cleanup", () => {
  vi.useFakeTimers();
  const motion = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => motion);
  const container = document.createElement("span");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const detach = attachEmblemHover(container, svg);
  container.dispatchEvent(new MouseEvent("mouseenter"));
  container.dispatchEvent(new FocusEvent("focusin"));
  expect(vi.getTimerCount()).toBe(1);
  container.dispatchEvent(new MouseEvent("mouseleave"));
  expect(vi.getTimerCount()).toBe(1);
  motion.matches = true;
  motion.dispatchEvent(new Event("change"));
  expect(vi.getTimerCount()).toBe(0);
  motion.matches = false;
  motion.dispatchEvent(new Event("change"));
  expect(vi.getTimerCount()).toBe(1);
  container.dispatchEvent(new FocusEvent("focusout"));
  expect(vi.getTimerCount()).toBe(0);
  container.dispatchEvent(new MouseEvent("mouseenter"));
  detach();
  expect(vi.getTimerCount()).toBe(0);
  expect(svg.childElementCount).toBe(0);
});
