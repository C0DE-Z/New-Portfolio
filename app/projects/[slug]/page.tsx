import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { Readme, RepoActivity } from "@/app/components/github";
import Markdown from "@/app/components/markdown";
import PageLink from "@/app/components/page-link";
import ProjectTabs from "@/app/components/project-tabs";
import { ProjectDemo, ProjectViewer } from "@/app/components/project-viewer";
import { isAdmin } from "@/app/lib/auth";
import { pool, ready, type Devlog, type Media, type Project } from "@/app/lib/db";
import { repoOf, sectionsOf, type Section } from "@/app/lib/project-fields";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return { title: "Project | Code-Z" };
  await ready();
  const project = (await pool.query("SELECT name, summary FROM projects WHERE slug = $1 AND NOT hidden", [slug])).rows[0] as
    | Pick<Project, "name" | "summary">
    | undefined;
  if (!project) return { title: "Project | Code-Z" };
  return {
    title: `${project.name} | Code-Z`,
    description: project.summary || `Project details and development notes for ${project.name}.`,
    alternates: { canonical: `/projects/${slug}` },
    openGraph: { title: `${project.name} | Code-Z`, description: project.summary || undefined },
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) notFound();

  await ready();
  const row = (await pool.query("SELECT * FROM projects WHERE slug = $1", [slug])).rows[0] as Project | undefined;
  const admin = await isAdmin();
  if (!row || (row.hidden && !admin)) notFound();
  const media = (await pool.query("SELECT id, name FROM media WHERE post_id = $1 ORDER BY position, created_at", [row.id])).rows as Pick<Media, "id" | "name">[];
  const logs = (await pool.query("SELECT id, body, created_at FROM devlogs WHERE project_id = $1 ORDER BY created_at DESC", [row.id])).rows as Devlog[];
  const repo = repoOf(row);
  const source = repo && `https://github.com/${repo}`;
  const day = (date: Date) => date.toISOString().slice(0, 10);
  const loading = <p className="empty">loading from github...</p>;

  const content: Record<Section["id"], ReactNode> = {
    overview: (
      <>
        {media.length > 0 && <ProjectViewer images={media} unoptimized={row.hidden} />}
        {row.body && (
          <div className="md">
            <Markdown>{row.body}</Markdown>
          </div>
        )}
        {!row.body && media.length === 0 && <p className="empty">no write-up yet</p>}
      </>
    ),
    demo: row.demo && <ProjectDemo demo={row.demo} name={row.name} />,
    readme: (
      <Suspense fallback={loading}>
        <Readme repo={repo} />
      </Suspense>
    ),
    github: (
      <Suspense fallback={loading}>
        <RepoActivity repo={repo} />
      </Suspense>
    ),
    devlog: (
      <div className="devlog">
        {logs.map((log) => (
          <article key={log.id}>
            <p className="post-date">{day(log.created_at)}</p>
            <div className="md">
              <Markdown>{log.body}</Markdown>
            </div>
          </article>
        ))}
      </div>
    ),
  };
  const sections = sectionsOf({ ...row, images: media.length, logs: logs.length });

  return (
    <main className="screen">
      <div className="center doc post project">
        <h1 className="prompt">{row.name}</h1>
        <p className="post-date">{[day(row.created_at), row.status, ...row.tags].filter(Boolean).join(" · ")}</p>
        {admin && (
          <p className="proj-admin">
            {row.hidden && <span>draft, only visible to you</span>}
            <a href={`/dashboard#project-${row.id}`}>edit project</a>
          </p>
        )}
        {row.summary && <p className="proj-summary">{row.summary}</p>}
        {(row.link || source) && (
          <p className="proj-links">
            {row.link && (
              <a className="button" href={row.link} target="_blank" rel="noopener noreferrer">
                visit
              </a>
            )}
            {source && repoOf({ repo: "", link: row.link }) !== repo && (
              <a className="button" href={source} target="_blank" rel="noopener noreferrer">
                source
              </a>
            )}
          </p>
        )}
        <ProjectTabs
          tabs={sections.map((section) => ({
            id: section.id,
            label: section.id === "overview" ? "overview" : section.label,
            content: content[section.id],
          }))}
        />
        <PageLink href="/projects" className="back" effect="warp">
          &lt; back
        </PageLink>
      </div>
    </main>
  );
}
