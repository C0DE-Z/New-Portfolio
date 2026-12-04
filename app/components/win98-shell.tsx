"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import styled, { createGlobalStyle, StyleSheetManager, ThemeProvider } from "styled-components";
import isPropValid from "@emotion/is-prop-valid";
import { AppBar, Button, MenuList, MenuListItem, Separator, Toolbar, Window, WindowContent, WindowHeader, styleReset } from "react95";
import original from "react95/dist/themes/original";
import { Computer, Folder, Winmine1, Notepad as NotepadIcon, RecycleEmpty } from "@react95/icons";
import Minesweeper from "@/app/components/minesweeper";
import { applyTheme, getServerTheme, getTheme, subscribeTheme } from "@/app/lib/theme";

const GlobalStyle = createGlobalStyle`
  ${styleReset}
  @font-face {
    font-family: 'ms_sans_serif';
    src: url('/fonts/ms_sans_serif.woff2') format('woff2');
    font-weight: 400;
  }
  @font-face {
    font-family: 'ms_sans_serif';
    src: url('/fonts/ms_sans_serif_bold.woff2') format('woff2');
    font-weight: 700;
  }
  html[data-theme="win98"] body {
    font-family: 'ms_sans_serif';
  }
`;
const EmbedStyle = createGlobalStyle`
  html[data-theme="win98"] body {
    background: #c6c6c6 !important;
  }
`;

const Icons = styled.nav`
  position: fixed;
  top: 1rem;
  left: 1rem;
  z-index: 2;
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(auto-fill, 84px);
  height: calc(100vh - 60px);
  align-content: start;
  gap: 8px;
`;
const Icon = styled.button`
  display: grid;
  justify-items: center;
  gap: 4px;
  width: 76px;
  padding: 2px;
  border: 1px solid transparent;
  background: transparent;
  color: #fff;
  font-family: ms_sans_serif;
  font-size: 13px;
  text-shadow: 1px 1px #000;
  cursor: pointer;
  &:focus-visible {
    outline: 1px dotted #fff;
  }
`;
const Frame = styled(Window)`
  position: absolute;
  display: flex;
  flex-direction: column;
`;
const Content = styled(WindowContent)`
  position: relative;
  flex: 1;
  padding: 2px;
`;
const Bar = styled(AppBar)`
  top: auto;
  bottom: 0;
  z-index: 10000;
`;
const Menu = styled(MenuList)`
  position: absolute;
  left: 0;
  bottom: 100%;
`;

function CloseGlyph() {
  return (
    <svg width="8" height="7" viewBox="0 0 8 7" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M0 0h2v1h1v1h2V1h1V0h2v1H7v1H6v1H5v1h1v1h1v1h1v1H6V6H5V5H3v1H2v1H0V6h1V5h1V4h1V3H2V2H1V1H0z" fill="#000" />
    </svg>
  );
}

type Item = { href: string; label: string; icon: ReactNode; size?: [number, number] };
const ITEMS: Item[] = [
  { href: "/", label: "My Computer", icon: <Computer variant="32x32_4" /> },
  { href: "/projects", label: "Projects", icon: <Folder variant="32x32_4" /> },
  { href: "/contact", label: "Contact", icon: <Folder variant="32x32_4" /> },
  { href: "/code", label: "Code", icon: <Folder variant="32x32_4" /> },
  { href: "app:minesweeper", label: "Minesweeper", icon: <Winmine1 variant="32x32_4" />, size: [300, 380] },
  { href: "app:notepad", label: "Notepad", icon: <NotepadIcon variant="32x32_4" />, size: [420, 320] },
  { href: "app:bin", label: "Recycle Bin", icon: <RecycleEmpty variant="32x32_4" />, size: [360, 260] },
];

type Win = { href: string; label: string; x: number; y: number; z: number };

const BIN = ["homework_final_FINAL2.doc", "my_will_to_debug.txt", "winamp_skin_collection.zip", "ecstasis_v1_DONOTOPEN.exe", "sleep_schedule.xls"];

function Notepad() {
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem("win98-notepad") ?? "Dear diary,\r\nit is 1998 and the internet is amazing.\r\n";
    } catch {
      return "";
    }
  });
  return (
    <textarea
      aria-label="Notepad"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        try {
          localStorage.setItem("win98-notepad", e.target.value);
        } catch {}
      }}
      style={{ width: "100%", height: "100%", resize: "none", border: 0, padding: 4, background: "#fff", color: "#000", fontFamily: "'Courier New', monospace", fontSize: 14, boxShadow: "inset 1px 1px #808080, inset 2px 2px #0a0a0a" }}
    />
  );
}

function RecycleBin() {
  const [items, setItems] = useState(BIN);
  return (
    <div style={{ background: "#fff", height: "100%", padding: 8, boxShadow: "inset 1px 1px #808080, inset 2px 2px #0a0a0a", color: "#000", overflow: "auto" }}>
      {items.length === 0 && <p>Recycle Bin is empty. Your problems are not.</p>}
      {items.map((f) => (
        <div key={f} style={{ display: "flex", justifyContent: "space-between", padding: "2px 0" }}>
          <span>{f}</span>
          <Button size="sm" onClick={() => setItems(items.filter((x) => x !== f))}>
            Delete
          </Button>
        </div>
      ))}
    </div>
  );
}

const subscribeNothing = () => () => {};
const inFrame = () => window.self !== window.top;

function Clock() {
  const [now, setNow] = useState("");
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);
  return <span style={{ padding: "0 8px", boxShadow: "inset 1px 1px #808080, inset -1px -1px #fff" }}>{now}</span>;
}

function Desktop({ path }: { path: string }) {
  const zRef = useRef(1);
  const [wins, setWins] = useState<Win[]>(() => {
    const start = ITEMS.find((i) => i.href === path);
    return start && path !== "/" ? [{ href: start.href, label: start.label, x: 140, y: 40, z: 1 }] : [];
  });
  const [menu, setMenu] = useState(false);
  const [shutdown, setShutdown] = useState(false);
  const [sel, setSel] = useState("");
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ href: string; dx: number; dy: number } | null>(null);

  const focus = (href: string) => {
    zRef.current += 1;
    const z = zRef.current;
    setWins((w) => w.map((x) => (x.href === href ? { ...x, z } : x)));
  };
  const open = (item: Item) => {
    if (wins.some((w) => w.href === item.href)) return focus(item.href);
    zRef.current += 1;
    const n = wins.length;
    setWins([...wins, { href: item.href, label: item.label, x: 140 + n * 32, y: 40 + n * 32, z: zRef.current }]);
  };
  const close = (href: string) => setWins((w) => w.filter((x) => x.href !== href));
  const top = wins.reduce((m, w) => Math.max(m, w.z), 0);

  return (
    <>
      <Icons aria-label="Desktop">
        {ITEMS.map((item) => (
          <Icon
            key={item.href}
            onClick={() => setSel(item.href)}
            onDoubleClick={() => open(item)}
            onKeyDown={(e) => e.key === "Enter" && open(item)}
            style={sel === item.href ? { background: "#000080", border: "1px dotted #fff" } : undefined}
          >
            {item.icon}
            {item.label}
          </Icon>
        ))}
      </Icons>
      <div style={{ position: "fixed", inset: "0 0 44px 0", zIndex: 1, overflow: "hidden", pointerEvents: "none" }}>
        {wins.map((w) => (
          <Frame
            key={w.href}
            style={{
              left: w.x,
              top: w.y,
              zIndex: w.z,
              width: `min(${ITEMS.find((i) => i.href === w.href)?.size?.[0] ?? 520}px, calc(100vw - 16px))`,
              height: `min(${ITEMS.find((i) => i.href === w.href)?.size?.[1] ?? 440}px, calc(100vh - 60px))`,
              pointerEvents: "auto",
            }}
          >
            <WindowHeader
              active={w.z === top}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", touchAction: "none", cursor: "default" }}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                focus(w.href);
                drag.current = { href: w.href, dx: e.clientX - w.x, dy: e.clientY - w.y };
                setDragging(true);
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                const x = Math.max(0, Math.min(e.clientX - d.dx, window.innerWidth - 80));
                const y = Math.max(0, Math.min(e.clientY - d.dy, window.innerHeight - 100));
                setWins((all) => all.map((v) => (v.href === d.href ? { ...v, x, y } : v)));
              }}
              onPointerUp={() => {
                drag.current = null;
                setDragging(false);
              }}
            >
              <span>{`C:\\WINDOWS\\${w.label}`}</span>
              <Button
                size="sm"
                square
                onClick={() => close(w.href)}
                aria-label={`Close ${w.label}`}
                style={{ width: 20, height: 18, minHeight: 0, minWidth: 0, padding: 0, flex: "none", marginRight: -2 }}
              >
                <CloseGlyph />
              </Button>
            </WindowHeader>
            <Content>
              {w.href === "app:minesweeper" ? (
                <div style={{ background: "#c0c0c0",                 height: "100%", overflow: "auto", padding: 4, boxSizing: "border-box" }}>
                  <Minesweeper />
                </div>
              ) : w.href === "app:notepad" ? (
                <Notepad />
              ) : w.href === "app:bin" ? (
                <RecycleBin />
              ) : (
                <iframe
                  title={w.label}
                  src={w.href}
                  style={{ width: "100%", height: "100%", border: 0, background: "#c6c6c6", pointerEvents: dragging ? "none" : "auto" }}
                />
              )}
              {w.z !== top && <div style={{ position: "absolute", inset: 0 }} onPointerDown={() => focus(w.href)} />}
            </Content>
          </Frame>
        ))}
        {shutdown && (
          <Frame style={{ left: "calc(50% - 150px)", top: "30%", width: 300, height: 170, zIndex: 9999, pointerEvents: "auto" }}>
            <WindowHeader active>Shut Down Windows</WindowHeader>
            <Content style={{ padding: 12 }}>
              <p style={{ marginBottom: 12 }}>Are you sure you want to shut down Windows?</p>
              <p style={{ marginBottom: 16 }}>It is now safe to turn off your computer. Probably.</p>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <Button onClick={() => applyTheme(null)}>Yes</Button>
                <Button onClick={() => setShutdown(false)}>No</Button>
              </div>
            </Content>
          </Frame>
        )}
      </div>
      <Bar>
        <Toolbar style={{ justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 4, alignItems: "center", minWidth: 0 }}>
            <div style={{ position: "relative", display: "inline-block" }}>
              <Button onClick={() => setMenu(!menu)} active={menu} style={{ fontWeight: "bold" }}>
                Start
              </Button>
              {menu && (
                <Menu onClick={() => setMenu(false)}>
                  {ITEMS.slice(1).map((item) => (
                    <MenuListItem key={item.href} onClick={() => open(item)}>
                      {item.label}
                    </MenuListItem>
                  ))}
                  <Separator />
                  <MenuListItem onClick={() => setShutdown(true)}>Shut Down...</MenuListItem>
                </Menu>
              )}
            </div>
            {wins.map((w) => (
              <Button key={w.href} active={w.z === top} onClick={() => focus(w.href)} style={{ minWidth: 0, maxWidth: 140, overflow: "hidden" }}>
                {w.label}
              </Button>
            ))}
          </div>
          <Clock />
        </Toolbar>
      </Bar>
    </>
  );
}

export default function Win98Shell({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
  const embedded = useSyncExternalStore(subscribeNothing, inFrame, () => false);
  const path = usePathname();

  if (theme !== "win98") return <>{children}</>;

  return (
    <StyleSheetManager shouldForwardProp={(prop, target) => (typeof target === "string" ? isPropValid(prop) : true)}>
      <ThemeProvider theme={original}>
        <GlobalStyle />
        {embedded ? (
          <>
            <EmbedStyle />
            {children}
          </>
        ) : (
          <>
            <Desktop path={path} />
            <div hidden>{children}</div>
          </>
        )}
      </ThemeProvider>
    </StyleSheetManager>
  );
}
