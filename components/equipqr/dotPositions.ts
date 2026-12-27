import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { STATE_VECTORS, STATES_RELATIVE, ALL_STATE_CODES } from "./stateVectors";
import type { StateCode } from "./stateVectors";

const VIEWBOX = 100;

// Keep a 6-unit inset for a 9-unit icon at its 1.3× pulse. The outline,
// sample points and connector must all be in the same square coordinates.
export function statePath(code: StateCode): string {
  // Preserve separate islands and both peninsulas in the state close-up.
  const path =
    code === "HI" || code === "MI"
      ? nationalRings(code)
          .map(
            (ring) => "M" + ring.map(([x, y]) => x.toFixed(4) + "," + y.toFixed(4)).join("L") + "Z",
          )
          .join("")
      : STATE_VECTORS[code];
  const points = parsePolygon(path);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const centerX = (Math.max(...xs) + Math.min(...xs)) / 2;
  const centerY = (Math.max(...ys) + Math.min(...ys)) / 2;
  const scale =
    (VIEWBOX - 12) / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  return path.replace(
    /(-?[\d.]+),(-?[\d.]+)/g,
    (_, x, y) =>
      (50 + (Number(x) - centerX) * scale).toFixed(3) +
      "," +
      (50 + (Number(y) - centerY) * scale).toFixed(3),
  );
}

/**
 * Linear congruential PRNG. Same constants as Numerical Recipes' `ranqd1`.
 * Exported so other animation modules (e.g. NationalMapPhase) reuse the
 * exact same sequence rather than redefining the function.
 */
export function seededRng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0x100000000;
  };
}

export function strToSeed(str: string): number {
  return str.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
}

export interface DotPosition {
  id: number;
  cx: number;
  cy: number;
}

/**
 * Parse an SVG path string (M/L/Z commands only) into a flat polygon vertex list.
 * STATE_VECTORS paths are produced by d3-geo and contain only M/L/Z, so the
 * "every two numbers = (x, y) pair" assumption is safe.
 */
function parsePolygon(dStr: string): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  const numRe = /-?[0-9]*\.?[0-9]+(?:e[-+]?[0-9]+)?/gi;
  const nums = (dStr.match(numRe) || []).map(Number);
  for (let i = 0; i + 1 < nums.length; i += 2) {
    points.push([nums[i], nums[i + 1]]);
  }
  return points;
}

/**
 * Standard ray-casting point-in-polygon test.
 * Returns true if (x, y) lies inside the polygon's outer ring.
 */
function pointInPolygon(point: [number, number], polygon: Array<[number, number]>): boolean {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const denom = yj - yi || 1e-9;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / denom + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Compute dot positions GUARANTEED to fall inside the state's polygon, using
 * rejection sampling against the parsed STATE_VECTORS path.
 *
 * cycleSeed is mixed into the RNG seed so positions randomize per animation cycle
 * (same stateKey + same cycleSeed → same dots; different cycleSeed → different dots).
 *
 * minDist (optional, default 0) enforces a minimum center-to-center distance
 * between accepted positions — set this to roughly the rendered icon size to
 * prevent icons from overlapping each other.
 */
export function computeDotPositionsInState(
  stateKey: StateCode,
  dotCount: number,
  cycleSeed: number = 0,
  minDist: number = 0,
): DotPosition[] {
  // Each island is a separate ring. Do not join disjoint coastlines.
  const rings = statePath(stateKey).split("M").filter(Boolean).map(parsePolygon);
  const rng = seededRng(strToSeed(stateKey) + cycleSeed * 7919); // 7919 is prime

  const dots: DotPosition[] = [];
  // More attempts needed when minDist is set — spacing rejection shrinks the
  // acceptance rate significantly for dense placements.
  const maxAttempts = dotCount * (minDist > 0 ? 400 : 50);
  let attempts = 0;

  while (dots.length < dotCount && attempts < maxAttempts) {
    const cx = rng() * VIEWBOX;
    const cy = rng() * VIEWBOX;
    if (rings.some((ring) => pointInPolygon([cx, cy], ring))) {
      const tooClose =
        minDist > 0 &&
        dots.some((d) => {
          const dx = d.cx - cx;
          const dy = d.cy - cy;
          return dx * dx + dy * dy < minDist * minDist;
        });
      if (!tooClose) {
        dots.push({ id: dots.length, cx, cy });
      }
    }
    attempts++;
  }

  // If a narrow state fills up, display fewer icons and keep the spacing.
  return dots;
}

/**
 * Pick a "chosen" dot from the list. With rejection sampling, all dots in the
 * list are inside the state, so any pick is visible. cycleSeed varies the choice
 * per cycle so the highlighted dot doesn't always sit on the same spot.
 */
export function chosenDotIndex(
  stateKey: StateCode,
  dots: DotPosition[],
  cycleSeed: number = 0,
): number {
  if (dots.length === 0) return 0;
  const seed = strToSeed(stateKey + "_pick") + cycleSeed * 13;
  return ((seed % dots.length) + dots.length) % dots.length;
}

// The national SVG uses relative straight lines. GSAP resolves these into
// six-value cubic segments. Only the endpoints are needed for sampling.
function nationalRings(code: StateCode) {
  return MorphSVGPlugin.stringToRawPath(STATES_RELATIVE[code]).map((segment) => {
    const vertices: [number, number][] = [];
    for (let i = 0; i < segment.length; i += 6) vertices.push([segment[i], segment[i + 1]]);
    return vertices;
  });
}

// Rotate through the full set of states, then place one marker on land in each.
export function nationalPositions(nationalSeed: number, cycleSeed: number) {
  const rng = seededRng(strToSeed("national_map_dots") + cycleSeed * 31);
  const dots: (DotPosition & { state: StateCode })[] = [];
  for (let i = 0; i < ALL_STATE_CODES.length && dots.length < 30; i++) {
    const state = ALL_STATE_CODES[(nationalSeed * 30 + i) % ALL_STATE_CODES.length];
    const rings = nationalRings(state);
    const points = rings.flat();
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const left = Math.min(...xs),
      top = Math.min(...ys);
    const width = Math.max(...xs) - left,
      height = Math.max(...ys) - top;
    for (let attempt = 0; attempt < 400; attempt++) {
      const cx = left + rng() * width,
        cy = top + rng() * height;
      if (rings.some((ring) => pointInPolygon([cx, cy], ring))) {
        dots.push({ id: dots.length, cx, cy, state });
        break;
      }
    }
  }
  return dots;
}
