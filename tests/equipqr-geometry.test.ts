// @vitest-environment node
import { expect, test } from "vitest";
import { ALL_STATE_CODES } from "@/components/equipqr/stateVectors";
import {
  statePath,
  computeDotPositionsInState,
  nationalPositions,
} from "@/components/equipqr/dotPositions";
import { HERO_VERTICAL_LINE } from "@/components/equipqr/heroGeometry";

test("all state outlines are centered with room for pulsing equipment", () => {
  expect(HERO_VERTICAL_LINE).toBe("M 50 18.75 L 50 81.25 Z");
  for (const state of ALL_STATE_CODES) {
    const coords = [...statePath(state).matchAll(/([\d.]+),([\d.]+)/g)];
    for (const axis of [1, 2]) {
      const values = coords.map((pt) => Number(pt[axis]));
      const min = Math.min(...values),
        max = Math.max(...values);
      expect(min + max, state).toBeCloseTo(100, 2);
      expect(min, state).toBeGreaterThanOrEqual(6);
    }
    const dots = computeDotPositionsInState(state, 10, 1, 12);
    expect(dots.length, state).toBeGreaterThan(0);
    for (const dot of dots) {
      for (const prior of dots.slice(0, dot.id)) {
        expect(Math.hypot(prior.cx - dot.cx, prior.cy - dot.cy), state).toBeGreaterThanOrEqual(12);
      }
    }
  }
});
test("impossible spacing yields fewer markers instead of stacked fallback icons", () => {
  expect(computeDotPositionsInState("TN", 3, 7, 200)).toHaveLength(1);
});

test("national markers reach all states and multi-part close-ups keep separate land masses", () => {
  const visited = new Set<string>();
  for (let i = 0; i < 5; i++) {
    const dots = nationalPositions(i, i * 3 + 2);
    expect(dots).toHaveLength(30);
    for (const dot of dots) visited.add(dot.state);
  }
  expect(visited).toEqual(new Set(ALL_STATE_CODES));
  expect(statePath("HI").match(/M/g)!.length).toBeGreaterThan(5);
  expect(statePath("MI").match(/M/g)!.length).toBeGreaterThan(1);
});
