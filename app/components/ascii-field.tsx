"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { FIELD_COVER, FIELD_MS, FIELD_RELEASE, type FieldEffect } from "@/app/lib/field-fx";

const RAMP = " .'`,:;-~+=*#%@";
const CELL_W = 10;
const CELL_H = 18;
const SHADES = Array.from({ length: 121 }, (_, i) => `rgb(${34 + i},${34 + i},${34 + i})`);
const month = new Date().getMonth();


type Shape = { ax: number; ay: number; fx: number; fy: number; amp: number; speed: number };

const SHAPES: Shape[] = [
  { ax: 0.8, ay: 0.35, fx: 7, fy: 9, amp: 1, speed: 0.12 },
  { ax: 0.3, ay: 0.85, fx: 5, fy: 11, amp: 1.3, speed: 0.1 },
  { ax: -0.75, ay: 0.4, fx: 9, fy: 6, amp: 0.8, speed: 0.14 },
  { ax: -0.3, ay: -0.8, fx: 6, fy: 8, amp: 1.5, speed: 0.11 },
  { ax: 0.9, ay: -0.3, fx: 8, fy: 7, amp: 1.1, speed: 0.13 },
];

const PATHS: Record<string, number> = { "/": 0, "/projects": 1, "/contact": 2, "/code": 3 };

function rngFor(path: string) {
  let h = 1779033703 * month;
  for (let i = 0; i < path.length; i++) h = Math.imul(h ^ path.charCodeAt(i), 3432918353) >>> 0;
  let a = h;
  return () => {
    // Mulberry32 stolen 
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shapeFor(path: string): Shape {
  if (path in PATHS) return SHAPES[PATHS[path]];
  const r = rngFor(path);
  const sign = () => (r() < 0.5 ? -1 : 1);
  return { ax: sign() * (0.3 + r() * 0.6), ay: sign() * (0.3 + r() * 0.6), fx: 5 + r() * 5, fy: 6 + r() * 6, amp: 0.8 + r() * 0.8, speed: 0.1 + r() * 0.05 };
}

function seedFor(path: string) {
  const r = rngFor("seed:" + path);
  return { a: r() * 6.28, b: r() * 6.28, c: r() * 6.28, n: r() * 100, jx: (r() - 0.5) * 0.2, jy: (r() - 0.5) * 0.2 };
}

/** Width in pixels of the soft edge that sweeps the page away. */
const EDGE = 190;
/** Uncovers the page again if a route never arrives. */
const GIVE_UP = 8000;

type Point = { x: number; y: number };
/** The two bright parts of the blob; the same point twice when only one is on screen. */
type Pair = [Point, Point];
type Fx = {
  kind: FieldEffect;
  dir: "in" | "out";
  t0: number;
  /** Progress when this direction started, so an interrupted effect turns around without a jump. */
  start: number;
  released: boolean;
  from: Pair;
  to: Pair;
  /** The page itself is swept by one circle, around the brightest part only. */
  sweep: { from: Point; to: Point };
};

const smooth = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  return c * c * (3 - 2 * c);
};

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** The smaller of two values, rounded off within k where they meet, so two shapes flow into each other. */
const blend = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};

const progress = (fx: Fx, now: number) =>
  fx.dir === "in"
    ? Math.min(1, fx.start + (now - fx.t0) / FIELD_MS[fx.kind].cover)
    : Math.max(0, fx.start - (now - fx.t0) / FIELD_MS[fx.kind].release);

export default function AsciiField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pathname = usePathname();
  const target = useRef<Shape>(shapeFor(pathname));

  const seedRef = useRef(seedFor(pathname));
  const fxRef = useRef<Fx | null>(null);

  useEffect(() => {
    target.current = shapeFor(pathname);
    seedRef.current = seedFor(pathname);
    if (fxRef.current) fxRef.current.released = true;
  }, [pathname]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let cols = 0;
    let rows = 0;
    let frame = 0;
    let alive = true;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduce = motionPreference.matches || document.documentElement.classList.contains("reduce-motion");
    const cur: Shape = { ...target.current };
    let phase = Math.random() * 1.6;
    let last = performance.now();
    let ripples: { x: number; y: number; t0: number }[] = [];
    const LIFE = 2.4;
    const SPREAD = 26;

    /**
     * One ready-drawn character per brightness level, kept as just its lit pixels. A frame is written pixel by
     * pixel into one buffer: thousands of fillText or drawImage calls a frame are too slow without a fast GPU canvas.
     */
    let glyphs: { offsets: Int32Array; columns: Uint8Array; colors: Uint32Array }[] = [];
    let frameImage = ctx.createImageData(1, 1);
    let pixels = new Uint32Array(frameImage.data.buffer);
    let background = 0;
    const sprites = document.createElement("canvas");
    let dpr = 1;
    let spriteW = CELL_W;
    let spriteH = CELL_H;
    const drawSprites = () => {
      spriteW = Math.ceil(CELL_W * dpr);
      spriteH = Math.ceil(CELL_H * dpr);
      sprites.width = spriteW * SHADES.length;
      sprites.height = spriteH;
      const pen = sprites.getContext("2d", { willReadFrequently: true });
      if (!pen) return;
      pen.fillStyle = "#111111";
      pen.fillRect(0, 0, sprites.width, sprites.height);
      pen.font = `${(CELL_H - 4) * dpr}px NerdMono, Consolas, monospace`;
      pen.textBaseline = "top";
      SHADES.forEach((shade, i) => {
        pen.fillStyle = shade;
        pen.fillText(RAMP[Math.floor((i / (SHADES.length - 1)) * (RAMP.length - 1))], i * spriteW, 0);
      });

      const sheet = new Uint32Array(pen.getImageData(0, 0, sprites.width, sprites.height).data.buffer);
      background = sheet[0]; // the first character is a space
      glyphs = SHADES.map((_, level) => {
        const offsets: number[] = [];
        const columns: number[] = [];
        const colors: number[] = [];
        for (let y = 0; y < spriteH; y++) {
          for (let x = 0; x < spriteW; x++) {
            const color = sheet[y * sprites.width + level * spriteW + x];
            if (color === background) continue;
            offsets.push(y * canvas.width + x);
            columns.push(x);
            colors.push(color);
          }
        }
        return { offsets: Int32Array.from(offsets), columns: Uint8Array.from(columns), colors: Uint32Array.from(colors) };
      });
    };

    const resize = () => {
      dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      cols = Math.ceil(window.innerWidth / CELL_W);
      rows = Math.ceil(window.innerHeight / CELL_H);
      frameImage = ctx.createImageData(canvas.width, canvas.height);
      pixels = new Uint32Array(frameImage.data.buffer);
      drawSprites();
    };

    const root = document.documentElement;

    /** Brightness of the drifting blob on its own, 0 to 1. */
    const ambient = (x: number, y: number, t: number) => {
      const seed = seedRef.current;
      const ax = cur.ax + seed.jx;
      const ay = cur.ay + seed.jy;
      const norm = (1.15 / (Math.abs(ax) + Math.abs(ay))) * 0.5;
      const sweep = phase - 0.3;
      const u = x / cols;
      const v = y / rows;
      const drift =
        (Math.sin(u * cur.fx + t * 0.9 + seed.a + Math.sin(v * 4 - t * 0.6 + seed.b) * 1.6) * 0.06 +
          Math.sin(v * cur.fy - t * 0.7 + u * 3 + seed.c) * 0.03) *
        cur.amp;
      const diag = (ax * (u - 0.5) + ay * (v - 0.5)) * norm * 2 + 0.575 + drift;
      const band = Math.exp(-Math.pow((diag - sweep) * 5.5, 2));
      const trail = diag < sweep ? Math.exp((diag - sweep) * 3) * 0.28 : 0;
      const grain = Math.sin(x * 12.9898 + y * 78.233 + seed.n) * 43758.5453;
      const noise = (grain - Math.floor(grain)) * 0.08;
      const quiet = Math.min(1, Math.max(0, Math.hypot((u - 0.5) * 2.4, (v - 0.5) * 2.2) - 0.25) / 0.55);
      return Math.min(1, band + trail + noise * (band + trail + 0.2)) * (0.08 + 0.92 * quiet * quiet);
    };

    /** The brightest spot and the brightest one well away from it, in pixels. */
    const findBlobs = (t: number): Pair => {
      const GX = 10;
      const GY = 6;
      const bins = Array.from({ length: GX * GY }, () => ({ sum: 0, x: 0, y: 0 }));
      for (let y = 0; y < rows; y += 2) {
        for (let x = 0; x < cols; x += 2) {
          const l = ambient(x, y, t) ** 2;
          const bin = bins[Math.floor((y / rows) * GY) * GX + Math.floor((x / cols) * GX)];
          bin.sum += l;
          bin.x += l * x;
          bin.y += l * y;
        }
      }
      const spots = bins
        .filter((bin) => bin.sum >= 0.5)
        .sort((a, b) => b.sum - a.sum)
        .map((bin) => ({ sum: bin.sum, x: (bin.x / bin.sum) * CELL_W, y: (bin.y / bin.sum) * CELL_H }));
      const first = spots[0] ?? { sum: 0, x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const gap = Math.hypot(window.innerWidth, window.innerHeight) * 0.3;
      const second = spots.find((spot) => spot.sum > first.sum * 0.2 && apart(spot, first) > gap);
      return [first, second ?? first];
    };

    /** How far one point has to spread to cover the whole screen. */
    const reachOfOne = ({ x, y }: Point) => Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    /** How far both parts have to spread to cover the whole screen between them. */
    const reachOf = ([a, b]: Pair) => {
      let far = 0;
      const see = (x: number, y: number) => {
        const p = { x, y };
        far = Math.max(far, Math.min(apart(p, a), apart(p, b)));
      };
      const STEPS = 24;
      for (let i = 0; i <= STEPS; i++) {
        const x = (i / STEPS) * window.innerWidth;
        const y = (i / STEPS) * window.innerHeight;
        see(x, 0);
        see(x, window.innerHeight);
        see(0, y);
        see(window.innerWidth, y);
      }
      return far + 40;
    };

    const endFx = () => {
      fxRef.current = null;
      root.classList.remove("warping", "bursting");
    };

    const onCover = (e: Event) => {
      if (reduce) return;
      const now = performance.now();
      const kind = (e as CustomEvent<FieldEffect>).detail;
      const at = findBlobs(now / 1000);
      endFx();
      fxRef.current = { kind, dir: "in", t0: now, start: 0, released: false, from: at, to: at, sweep: { from: at[0], to: at[0] } };
      if (kind === "warp") root.classList.add("warping");
    };

    const onRelease = () => {
      if (fxRef.current) fxRef.current.released = true;
    };

    const onDown = (e: PointerEvent) => {
      const target = e.target;
      if (target !== canvas && !(target instanceof Element && target.matches(".screen"))) return;
      ripples.push({ x: e.clientX / CELL_W, y: e.clientY / CELL_H, t0: performance.now() / 1000 });
      if (ripples.length > 6) ripples.shift();
    };

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;
      const k = 1 - Math.exp(-dt * 1.4);
      const tg = target.current;
      cur.ax += (tg.ax - cur.ax) * k;
      cur.ay += (tg.ay - cur.ay) * k;
      cur.fx += (tg.fx - cur.fx) * k;
      cur.fy += (tg.fy - cur.fy) * k;
      cur.amp += (tg.amp - cur.amp) * k;
      cur.speed += (tg.speed - cur.speed) * k;
      phase = (phase + dt * cur.speed) % 1.6;

      ripples = ripples.filter((r) => t - r.t0 < LIFE);
      const rings = ripples.map((r) => {
        const age = t - r.t0;
        return { x: r.x, y: r.y, radius: age * SPREAD, fade: Math.pow(1 - age / LIFE, 1.5) };
      });

      let w = 0;
      let burst: { at: Pair; radius: number; crest: number; flow: number } | null = null;
      const wp = fxRef.current;
      if (wp) {
        if (wp.dir === "in" && (wp.released || now - wp.t0 > GIVE_UP)) {
          const reached = progress(wp, now);
          if (wp.kind === "burst" && reached === 1) {
            // The page is fully covered, so the next blob can take its place unseen.
            Object.assign(cur, tg);
            phase = 0.6;
            const [a, b] = findBlobs(t);
            const straight = apart(wp.from[0], a) + apart(wp.from[1], b);
            const crossed = apart(wp.from[0], b) + apart(wp.from[1], a);
            wp.to = straight <= crossed ? [a, b] : [b, a];
            wp.sweep.to = a;
          }
          wp.dir = "out";
          wp.t0 = now;
          wp.start = reached;
        }
        const p = progress(wp, now);
        if (wp.dir === "out" && p === 0) {
          endFx();
        } else if (wp.kind === "warp") {
          w = smooth(p);
        } else {
          const move = wp.dir === "out" ? smooth(1 - p) : 0;
          const between = (a: Point, b: Point): Point => ({ x: a.x + (b.x - a.x) * move, y: a.y + (b.y - a.y) * move });
          const at: Pair = [between(wp.from[0], wp.to[0]), between(wp.from[1], wp.to[1])];
          const radius = smooth(p) * (reachOf(at) + EDGE);
          burst = { at, radius, crest: Math.min(1, radius / EDGE), flow: wp.dir === "in" ? 1 : -1 };
          const sweep = between(wp.sweep.from, wp.sweep.to);
          const edge = smooth(p) * (reachOfOne(sweep) + EDGE);
          root.style.setProperty("--burst-x", `${sweep.x}px`);
          root.style.setProperty("--burst-y", `${sweep.y + window.scrollY}px`);
          root.style.setProperty("--burst-hole", `${edge - EDGE}px`);
          root.style.setProperty("--burst-edge", `${edge}px`);
          root.classList.add("bursting");
        }
      }

      pixels.fill(background);
      const width = canvas.width;
      const aspect = CELL_W / CELL_H;

      // sin(n * angle + shift) is worked out from these without calling atan2 and sin for every cell.
      const turn = [0, 1].map((i) => ({
        s3: Math.sin(t * 1.7 + i),
        c3: Math.cos(t * 1.7 + i),
        s5: Math.sin(i - t * 1.3),
        c5: Math.cos(i - t * 1.3),
      }));
      const s4 = Math.sin(t);
      const c4 = Math.cos(t);

      for (let y = 0; y < rows; y++) {
        const top = Math.round(y * CELL_H * dpr) * width;
        for (let x = 0; x < cols; x++) {
          let l = 0;
          if (!burst) {
            l = ambient(x, y, t);
          } else {
            const { at, radius } = burst;
            // Distance past the front of each part, and the ripples behind it, merged where the parts meet.
            let gap = 0;
            let ripple = 0;
            for (let i = 0; i < 2; i++) {
              const px = x * CELL_W - at[i].x;
              const py = y * CELL_H - at[i].y;
              const d = Math.sqrt(px * px + py * py) || 1;
              const cos1 = px / d;
              const sin1 = py / d;
              const cos2 = cos1 * cos1 - sin1 * sin1;
              const sin2 = 2 * sin1 * cos1;
              const cos3 = cos2 * cos1 - sin2 * sin1;
              const sin3 = sin2 * cos1 + cos2 * sin1;
              const cos4 = cos2 * cos2 - sin2 * sin2;
              const sin4 = 2 * sin2 * cos2;
              const cos5 = cos3 * cos2 - sin3 * sin2;
              const sin5 = sin3 * cos2 + cos3 * sin2;
              const { s3, c3, s5, c5 } = turn[i];
              const front = radius * (1 + 0.05 * (sin3 * c3 + cos3 * s3) + 0.03 * (sin5 * c5 + cos5 * s5));
              const rings = d * 0.03 + (sin4 * c4 + cos4 * s4) * 0.7;
              gap = i ? blend(gap, d - front, 20 + 140 * burst.crest) : d - front;
              ripple = i ? blend(ripple, rings, 3) : rings;
            }
            const inside = smooth(-gap / EDGE);
            const wave = Math.pow(0.5 + 0.5 * Math.sin(ripple - t * 7 * burst.flow), 2);
            // Sharp on the outside with a long wake inside, so it reads as the blob growing and not as a ring.
            const off = gap + EDGE * 0.55;
            const crest = (off > 0 ? Math.exp(-Math.pow(off / (EDGE * 0.4), 2)) : Math.exp(off / (EDGE * 1.1))) * burst.crest;
            l = (inside < 1 ? ambient(x, y, t) * (1 - inside) : 0) + wave * 0.45 * inside + crest * 0.85;
          }
          if (w > 0) {
            const dx = (x / cols - 0.5) * 2.4;
            const dy = (y / rows - 0.5) * 2.2;
            const d = Math.hypot(dx, dy) + 0.02;
            const ang = Math.atan2(dy, dx);
            const tl = Math.pow(0.5 + 0.5 * Math.sin(1.6 / d - t * (4 + w * 18) + Math.sin(ang * 6 + t) * 0.6), 2) * Math.min(1, d * 1.4);
            l = l * (1 - w) + tl * w;
          }

          for (let i = 0; i < rings.length; i++) {
            const r = rings[i];
            const d = Math.hypot((x - r.x) * aspect, y - r.y);
            const off = d - r.radius * aspect;
            l += Math.exp(-(off * off) / 6) * r.fade * 0.75;
          }
          if (l > 1) l = 1;

          if (l < 0.06) continue;
          const { offsets, columns, colors } = glyphs[Math.round(l * (SHADES.length - 1))];
          const left = Math.round(x * CELL_W * dpr);
          const room = width - left;
          for (let i = 0; i < offsets.length; i++) {
            // Pixels past the bottom fall outside the buffer; past the right edge they would wrap around.
            if (columns[i] < room) pixels[top + left + offsets[i]] = colors[i];
          }
        }
      }
      ctx.putImageData(frameImage, 0, 0);

      if (!reduce) frame = requestAnimationFrame(draw);
    };

    const syncMotionPreference = () => {
      const shouldReduce = motionPreference.matches || document.documentElement.classList.contains("reduce-motion");
      if (shouldReduce === reduce) return;
      reduce = shouldReduce;
      if (reduce) {
        endFx();
        cancelAnimationFrame(frame);
        frame = 0;
        draw(performance.now());
      } else if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    };

    resize();
    document.fonts
      .load(`${CELL_H - 4}px NerdMono`)
      .catch(() => undefined)
      .then(() => document.fonts.ready)
      .then(() => {
        if (!alive) return;
        drawSprites();
        canvas.style.opacity = "1";
        last = performance.now();
        frame = requestAnimationFrame(draw);
      });
    window.addEventListener("resize", resize);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener(FIELD_COVER, onCover);
    window.addEventListener(FIELD_RELEASE, onRelease);
    motionPreference.addEventListener("change", syncMotionPreference);
    document.addEventListener("portfolio:preferences", syncMotionPreference);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener(FIELD_COVER, onCover);
      window.removeEventListener(FIELD_RELEASE, onRelease);
      endFx();
      motionPreference.removeEventListener("change", syncMotionPreference);
      document.removeEventListener("portfolio:preferences", syncMotionPreference);
    };
  }, []);

  return <canvas ref={canvasRef} className="field" style={{ opacity: 0, transition: "opacity 400ms ease" }} aria-hidden="true" />;
}
