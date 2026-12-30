"use client";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type ProjectTab = { id: string; label: string; content: ReactNode };

/** The open tab is kept in the address (#readme), which is also how the project list links to one. */
export default function ProjectTabs({ tabs }: { tabs: ProjectTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const bar = useRef<HTMLDivElement>(null);
  const ids = tabs.map((tab) => tab.id).join(" ");

  useEffect(() => {
    const read = () => {
      const id = window.location.hash.slice(1);
      if (ids.split(" ").includes(id)) setActive(id);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [ids]);

  const select = useCallback((id: string) => {
    setActive(id);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${id}`);
    const page = bar.current?.closest(".post");
    const start = bar.current?.parentElement?.offsetTop ?? 0;
    if (page && page.scrollTop > start) page.scrollTop = start;
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    const index = tabs.findIndex((tab) => tab.id === active);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    select(tab.id);
    document.getElementById(`tab-${tab.id}`)?.focus();
  };

  if (tabs.length === 1) return <div className="proj-panel">{tabs[0].content}</div>;

  return (
    <div className="proj-tabs">
      <div ref={bar} role="tablist" aria-label="Project sections" onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={tab.id === active}
            aria-controls={`panel-${tab.id}`}
            tabIndex={tab.id === active ? 0 : -1}
            onClick={() => select(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} id={`panel-${tab.id}`} className="proj-panel" role="tabpanel" aria-labelledby={`tab-${tab.id}`} hidden={tab.id !== active}>
          {tab.content}
        </div>
      ))}
    </div>
  );
}
