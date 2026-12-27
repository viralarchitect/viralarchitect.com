const DIM_SQUARE_CLASS = "dim-square";
const BRIGHT_SQUARE_CLASS = "bright-square";
const TENDRIL_CLASS = "dim-square-tendril";

const VIEWBOX = 1009;
const SQUARE = 50;
const PITCH = 57;
const CENTER_COL = 1;
const CENTER_ROW = 3;
const GRID_ORIGIN_X = VIEWBOX / 2 - CENTER_COL * PITCH - SQUARE / 2;
const GRID_ORIGIN_Y = VIEWBOX / 2 - CENTER_ROW * PITCH - SQUARE / 2;
const CANVAS_CENTER_X = VIEWBOX / 2;
const CANVAS_CENTER_Y = VIEWBOX / 2;

const NEIGHBOR_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

type GridCell = {
  col: number;
  row: number;
  el: SVGRectElement;
  baseOpacity: number;
  baseFill: string;
};

type WaveNode = {
  col: number;
  row: number;
  intensity: number;
};

type TendrilWave = {
  frontier: WaveNode[];
  visited: Set<string>;
  age: number;
};

type TendrilSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  intensity: number;
};

function parseOpacity(value: string | null | undefined): number {
  if (!value) return 1;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 1;
}

function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

function parseCellKey(key: string): [number, number] {
  const [col, row] = key.split(",").map(Number);
  return [col, row];
}

function gridCoord(x: number, y: number): [number, number] {
  return [Math.round((x - GRID_ORIGIN_X) / PITCH), Math.round((y - GRID_ORIGIN_Y) / PITCH)];
}

function cellCenter(col: number, row: number): [number, number] {
  return [GRID_ORIGIN_X + col * PITCH + SQUARE / 2, GRID_ORIGIN_Y + row * PITCH + SQUARE / 2];
}

function distanceFromCenter(col: number, row: number): number {
  const [cx, cy] = cellCenter(col, row);
  return Math.hypot(cx - CANVAS_CENTER_X, cy - CANVAS_CENTER_Y);
}

function indexRect(rect: SVGRectElement): [number, number] {
  const x = Number.parseFloat(rect.getAttribute("x") ?? "0");
  const y = Number.parseFloat(rect.getAttribute("y") ?? "0");
  return gridCoord(x, y);
}

function buildGrid(svg: SVGSVGElement): {
  dimGrid: Map<string, GridCell>;
  spawnSeeds: Array<[number, number]>;
} {
  const dimGrid = new Map<string, GridCell>();
  const brightKeys = new Set<string>();

  svg.querySelectorAll<SVGRectElement>("rect").forEach((rect) => {
    if (rect.getAttribute("fill") === "#050705") return;

    const [col, row] = indexRect(rect);
    const key = cellKey(col, row);

    if (rect.classList.contains(BRIGHT_SQUARE_CLASS)) {
      brightKeys.add(key);
      return;
    }

    if (!rect.classList.contains(DIM_SQUARE_CLASS)) return;

    dimGrid.set(key, {
      col,
      row,
      el: rect,
      baseOpacity: parseOpacity(rect.getAttribute("opacity")),
      baseFill: rect.getAttribute("fill") ?? "#126894",
    });
  });

  const spawnSeeds: Array<[number, number]> = [];
  const seen = new Set<string>();
  for (const key of brightKeys) {
    const [col, row] = parseCellKey(key);
    for (const [dc, dr] of NEIGHBOR_DIRS) {
      const nextKey = cellKey(col + dc, row + dr);
      if (!dimGrid.has(nextKey) || seen.has(nextKey)) continue;
      seen.add(nextKey);
      spawnSeeds.push(parseCellKey(nextKey));
    }
  }

  if (spawnSeeds.length === 0) {
    spawnSeeds.push([CENTER_COL, CENTER_ROW - 1], [CENTER_COL, CENTER_ROW + 1]);
  }

  return { dimGrid, spawnSeeds };
}

function branchCount(): number {
  const roll = Math.random();
  if (roll < 0.25) return 1;
  if (roll < 0.7) return 2;
  return 3;
}

function createWave(seed: [number, number]): TendrilWave {
  const [col, row] = seed;
  return {
    frontier: [{ col, row, intensity: 0.95 }],
    visited: new Set([cellKey(col, row)]),
    age: 0,
  };
}

function expandWave(
  wave: TendrilWave,
  dimGrid: Map<string, GridCell>,
  segments: TendrilSegment[],
  glowMap: Map<string, number>,
): void {
  const nextFrontier: WaveNode[] = [];

  for (const node of wave.frontier) {
    const candidates: Array<{ col: number; row: number; score: number }> = [];

    for (const [dc, dr] of NEIGHBOR_DIRS) {
      const col = node.col + dc;
      const row = node.row + dr;
      const key = cellKey(col, row);
      if (!dimGrid.has(key) || wave.visited.has(key)) continue;

      const outward = distanceFromCenter(col, row) - distanceFromCenter(node.col, node.row);
      candidates.push({
        col,
        row,
        score: outward + Math.random() * 0.65,
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    const branches = candidates.slice(0, branchCount());

    for (const candidate of branches) {
      const key = cellKey(candidate.col, candidate.row);
      wave.visited.add(key);

      const intensity = node.intensity * (0.74 + Math.random() * 0.16);
      if (intensity < 0.07) continue;

      const [x1, y1] = cellCenter(node.col, node.row);
      const [x2, y2] = cellCenter(candidate.col, candidate.row);
      segments.push({ x1, y1, x2, y2, intensity });

      glowMap.set(key, Math.max(glowMap.get(key) ?? 0, intensity));
      nextFrontier.push({
        col: candidate.col,
        row: candidate.row,
        intensity,
      });
    }
  }

  wave.frontier = nextFrontier;
  wave.age += 1;
}

function applyGlows(glowMap: Map<string, number>, dimGrid: Map<string, GridCell>): void {
  for (const cell of dimGrid.values()) {
    cell.el.classList.remove(TENDRIL_CLASS);
    cell.el.style.opacity = String(cell.baseOpacity);
    cell.el.setAttribute("fill", cell.baseFill);
  }

  for (const [key, intensity] of glowMap) {
    const cell = dimGrid.get(key);
    if (!cell) continue;

    const t = Math.min(1, intensity);
    const opacity = Math.min(0.72, cell.baseOpacity + t * (0.58 - cell.baseOpacity));
    cell.el.style.opacity = String(opacity);
    cell.el.classList.add(TENDRIL_CLASS);

    if (t > 0.42) {
      cell.el.setAttribute("fill", "#00e5ff");
    }
  }
}

function renderSegments(trailLayer: SVGGElement, segments: TendrilSegment[]): void {
  while (trailLayer.firstChild) trailLayer.removeChild(trailLayer.firstChild);

  for (const segment of segments) {
    if (segment.intensity < 0.04) continue;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", segment.x1.toFixed(2));
    line.setAttribute("y1", segment.y1.toFixed(2));
    line.setAttribute("x2", segment.x2.toFixed(2));
    line.setAttribute("y2", segment.y2.toFixed(2));
    line.setAttribute("stroke", "#00e5ff");
    line.setAttribute("stroke-width", String(1.4 + segment.intensity * 1.6));
    line.setAttribute("opacity", String(Math.min(0.85, segment.intensity * 0.9)));
    line.setAttribute("stroke-linecap", "round");
    trailLayer.appendChild(line);
  }
}

export function attachEmblemHover(container: HTMLElement, svg: SVGSVGElement): () => void {
  const { dimGrid, spawnSeeds } = buildGrid(svg);
  const trailLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  trailLayer.setAttribute("id", "tendril-trails");
  svg.appendChild(trailLayer);

  const glowMap = new Map<string, number>();
  const segments: TendrilSegment[] = [];
  const waves: TendrilWave[] = [];
  let tickId: number | null = null;
  let lastSpawnAt = 0;

  const restoreAll = (): void => {
    for (const cell of dimGrid.values()) {
      cell.el.classList.remove(TENDRIL_CLASS);
      cell.el.style.opacity = String(cell.baseOpacity);
      cell.el.setAttribute("fill", cell.baseFill);
    }
    while (trailLayer.firstChild) trailLayer.removeChild(trailLayer.firstChild);
    glowMap.clear();
    segments.length = 0;
    waves.length = 0;
  };

  const tick = (now: number): void => {
    if (now - lastSpawnAt > 340 && waves.length < 5) {
      const seed = spawnSeeds[Math.floor(Math.random() * spawnSeeds.length)];
      const parent: [number, number] = [CENTER_COL, CENTER_ROW];
      const [x1, y1] = cellCenter(parent[0], parent[1]);
      const [x2, y2] = cellCenter(seed[0], seed[1]);
      segments.push({ x1, y1, x2, y2, intensity: 0.95 });
      glowMap.set(cellKey(seed[0], seed[1]), 0.95);
      waves.push(createWave(seed));
      lastSpawnAt = now;
    }

    for (const wave of waves) {
      expandWave(wave, dimGrid, segments, glowMap);
    }

    for (let i = segments.length - 1; i >= 0; i -= 1) {
      segments[i].intensity *= 0.9;
      if (segments[i].intensity < 0.035) segments.splice(i, 1);
    }

    for (const [key, intensity] of glowMap) {
      const next = intensity * 0.91;
      if (next < 0.03) glowMap.delete(key);
      else glowMap.set(key, next);
    }

    if (segments.length > 120) segments.splice(0, segments.length - 120);

    waves.splice(
      0,
      waves.length,
      ...waves.filter((wave) => wave.frontier.length > 0 && wave.age < 15),
    );

    applyGlows(glowMap, dimGrid);
    renderSegments(trailLayer, segments);
  };

  const stopHover = (): void => {
    container.classList.remove("is-hovering");
    if (tickId !== null) {
      window.clearInterval(tickId);
      tickId = null;
    }
    restoreAll();
  };

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = typeof IntersectionObserver === "undefined";
  let hovered = container.matches(":hover");
  let focused = container.matches(":focus-within");
  const syncHover = (): void => {
    if ((!hovered && !focused) || motion.matches || document.hidden || !visible) {
      if (tickId !== null) stopHover();
      return;
    }
    if (tickId !== null) return;
    container.classList.add("is-hovering");
    lastSpawnAt = 0;
    tick(performance.now());
    tickId = window.setInterval(() => tick(performance.now()), 70);
  };

  const onPointer = (event: MouseEvent): void => {
    hovered = event.type === "mouseenter";
    syncHover();
  };
  const onFocus = (event: FocusEvent): void => {
    focused = event.type === "focusin";
    syncHover();
  };

  const observer =
    typeof IntersectionObserver === "undefined"
      ? undefined
      : new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          syncHover();
        });
  observer?.observe(container);
  container.addEventListener("mouseenter", onPointer);
  container.addEventListener("mouseleave", onPointer);
  container.addEventListener("focusin", onFocus);
  container.addEventListener("focusout", onFocus);
  motion.addEventListener("change", syncHover);
  document.addEventListener("visibilitychange", syncHover);
  syncHover();

  return () => {
    stopHover();
    observer?.disconnect();
    trailLayer.remove();
    container.removeEventListener("mouseenter", onPointer);
    container.removeEventListener("mouseleave", onPointer);
    container.removeEventListener("focusin", onFocus);
    container.removeEventListener("focusout", onFocus);
    motion.removeEventListener("change", syncHover);
    document.removeEventListener("visibilitychange", syncHover);
  };
}
