"use client";
import { useEffect, useState } from "react";

const SIZE = 9;
const MINES = 10;
const COLORS = ["", "#0000ff", "#008000", "#ff0000", "#000080", "#800000", "#008080", "#000", "#808080"];

type Cell = { mine: boolean; open: boolean; flag: boolean; n: number };
type State = "ready" | "playing" | "won" | "lost";

const blank = (): Cell[] => Array.from({ length: SIZE * SIZE }, () => ({ mine: false, open: false, flag: false, n: 0 }));
const neighbors = (i: number) => {
  const x = i % SIZE;
  const y = Math.floor(i / SIZE);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE) out.push(ny * SIZE + nx);
    }
  return out;
};

const raised = "inset -1px -1px #808080, inset 1px 1px #fff, inset -2px -2px #808080, inset 2px 2px #dfdfdf";
const sunken = "inset 1px 1px #808080, inset -1px -1px #fff";
const cellLabel = (c: Cell, i: number) => {
  const pos = `row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}`;
  if (c.open) return `${pos}, ${c.mine ? "mine" : c.n ? `${c.n} adjacent mines` : "empty"}`;
  return `${pos}, ${c.flag ? "flagged" : "hidden"}`;
};
const seg = (n: number) => String(Math.max(-99, Math.min(999, n))).padStart(3, "0");

export default function Minesweeper() {
  const [cells, setCells] = useState<Cell[]>(blank);
  const [state, setState] = useState<State>("ready");
  const [time, setTime] = useState(0);

  useEffect(() => {
    if (state !== "playing") return;
    const id = setInterval(() => setTime((t) => Math.min(t + 1, 999)), 1000);
    return () => clearInterval(id);
  }, [state]);

  const reset = () => {
    setCells(blank());
    setState("ready");
    setTime(0);
  };

  const reveal = (index: number) => {
    if (state === "won" || state === "lost" || cells[index].flag || cells[index].open) return;
    let next = cells.map((c) => ({ ...c }));
    if (state === "ready") {
      const choices = next.map((_, i) => i).filter((i) => i !== index && !neighbors(index).includes(i));
      for (let k = 0; k < MINES; k++) {
        const pick = choices.splice(Math.floor(Math.random() * choices.length), 1)[0];
        next[pick].mine = true;
      }
      next = next.map((c, i) => ({ ...c, n: neighbors(i).filter((j) => next[j].mine).length }));
      setState("playing");
    }
    if (next[index].mine) {
      next = next.map((c) => (c.mine ? { ...c, open: true } : c));
      next[index].n = -1;
      setCells(next);
      setState("lost");
      return;
    }
    const stack = [index];
    while (stack.length) {
      const i = stack.pop()!;
      if (next[i].open || next[i].flag) continue;
      next[i].open = true;
      if (next[i].n === 0) stack.push(...neighbors(i));
    }
    setCells(next);
    if (next.every((c) => c.mine || c.open)) {
      setCells(next.map((c) => (c.mine ? { ...c, flag: true } : c)));
      setState("won");
    }
  };

  const flag = (index: number) => {
    if (state === "won" || state === "lost" || cells[index].open) return;
    setCells(cells.map((c, i) => (i === index ? { ...c, flag: !c.flag } : c)));
  };

  const left = MINES - cells.filter((c) => c.flag).length;
  const face = state === "lost" ? "x(" : state === "won" ? "B)" : ":)";
  const lcd = {
    background: "#000",
    color: "#f00",
    fontFamily: "monospace",
    fontSize: 20,
    padding: "0 3px",
    boxShadow: sunken,
    lineHeight: "26px",
  } as const;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{ background: "#c0c0c0", padding: 6, boxShadow: raised, userSelect: "none", boxSizing: "border-box", width: "100%", maxWidth: 360, margin: "0 auto" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 4, marginBottom: 6, boxShadow: sunken }}>
        <span style={lcd} aria-label={`${left} mines left`}>{seg(left)}</span>
        <button
          onClick={reset}
          aria-label={`New game, ${state === "lost" ? "you lost" : state === "won" ? "you won" : "in progress"}`}
          style={{ width: 30, height: 30, minHeight: 0, background: "#c0c0c0", boxShadow: raised, border: 0, fontWeight: "bold", cursor: "pointer" }}
        >
          {face}
        </button>
        <span style={lcd} aria-label={`${time} seconds`}>{seg(time)}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))`, boxShadow: sunken, padding: 2 }}>
        {cells.map((c, i) => (
          <button
            key={i}
            aria-label={cellLabel(c, i)}
            onKeyDown={(e) => {
              if (e.key === "f" || e.key === "F") flag(i);
            }}
            onClick={() => reveal(i)}
            onContextMenu={(e) => {
              e.preventDefault();
              flag(i);
            }}
            style={{
              width: "100%",
              aspectRatio: "1",
              minHeight: 0,
              minWidth: 0,
              border: c.open ? "1px solid #808080" : 0,
              borderTop: c.open ? "1px solid #808080" : undefined,
              background: c.n === -1 ? "#f00" : "#c0c0c0",
              boxShadow: c.open ? "none" : raised,
              fontWeight: "bold",
              fontSize: 14,
              padding: 0,
              color: COLORS[c.n] ?? "#000",
              cursor: "default",
            }}
          >
            {c.open ? (c.mine ? "*" : c.n || "") : c.flag ? "P" : ""}
          </button>
        ))}
      </div>
    </div>
  );
}
