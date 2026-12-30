"use client";
import { useState } from "react";
import PageLink from "@/app/components/page-link";
import type { Section } from "@/app/lib/project-fields";

export type ListedProject = {
  slug: string;
  name: string;
  summary: string;
  tags: string[];
  status: string;
  pinned: boolean;
  year: number;
  link: string | null;
  sections: Section[];
};

const SEARCH_FROM = 6;

export default function ProjectList({ projects }: { projects: ListedProject[] }) {
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const [open, setOpen] = useState("");
  const tags = [...new Map(projects.flatMap((p) => p.tags).map((t) => [t.toLowerCase(), t])).entries()].sort(([a], [b]) => a.localeCompare(b));
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = projects.filter((p) => {
    if (tag && !p.tags.some((t) => t.toLowerCase() === tag)) return false;
    const text = [p.name, p.summary, p.status, ...p.tags].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });

  return (
    <>
      {projects.length >= SEARCH_FROM && (
        <input className="proj-search" type="search" aria-label="Search projects" placeholder="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}
      {tags.length > 0 && (
        <div className="proj-filter" role="group" aria-label="Filter by tag">
          <button type="button" aria-pressed={!tag} onClick={() => setTag("")}>
            all
          </button>
          {tags.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tag === key} onClick={() => setTag(tag === key ? "" : key)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <ul>
        {shown.map((p) => {
          const expanded = open === p.slug;
          const href = `/projects/${p.slug}`;
          return (
            <li key={p.slug} className="file">
              <button
                type="button"
                className="proj-folder"
                aria-expanded={expanded}
                aria-controls={`inside-${p.slug}`}
                aria-label={`What is inside ${p.name}`}
                onClick={() => setOpen(expanded ? "" : p.slug)}
              />
              <PageLink href={href} effect="warp">
                {p.name}
              </PageLink>
              {p.summary && <small>{p.summary}</small>}
              <small className="proj-meta">{[p.pinned ? "pinned" : "", p.year, p.status, ...p.tags].filter(Boolean).join(" · ")}</small>
              <ul id={`inside-${p.slug}`} className="proj-tree" hidden={!expanded}>
                {p.sections.map((section) => (
                  <li key={section.id}>
                    <PageLink href={section.id === "overview" ? href : `${href}#${section.id}`} effect="warp">
                      {section.label}
                    </PageLink>
                  </li>
                ))}
                {p.link && (
                  <li>
                    <a href={p.link} target="_blank" rel="noopener noreferrer">
                      visit {p.link.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                    </a>
                  </li>
                )}
              </ul>
            </li>
          );
        })}
      </ul>
      <p className="empty" role="status">
        {shown.length ? "" : projects.length ? "nothing matches" : "nothing here yet"}
      </p>
    </>
  );
}
