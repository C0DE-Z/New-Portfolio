import { redirect } from "next/navigation";
import { isAdmin } from "@/app/lib/auth";
import { pool, ready, type Devlog, type Media, type Plan, type Post, type Project } from "@/app/lib/db";
import Dashboard from "@/app/components/dashboard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Code-Z | Dashboard", robots: { index: false, follow: false } };

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

export default async function DashboardPage() {
  if (!(await isAdmin())) redirect("/login");
  await ready();
  const posts = (await pool.query("SELECT id, title, body, created_at, updated_at FROM posts ORDER BY created_at DESC")).rows as (Post & { updated_at: Date | null })[];
  const projects = (await pool.query("SELECT id, name, slug, summary, body, link, tags, status, pinned, hidden, repo, demo, readme, stats, created_at, updated_at FROM projects ORDER BY pinned DESC, created_at DESC")).rows as (Project & { updated_at: Date | null })[];
  const plans = (await pool.query("SELECT id, project_id, name, summary, status, keywords, storyboard, todos, created_at, updated_at FROM plans ORDER BY created_at DESC")).rows as (Plan & { updated_at: Date | null })[];
  const logs = (await pool.query("SELECT id, project_id, body, created_at, updated_at FROM devlogs ORDER BY created_at DESC")).rows as (Devlog & { updated_at: Date | null })[];
  const media = (await pool.query("SELECT id, post_id, name, size FROM media ORDER BY position, created_at")).rows as Omit<Media, "mime">[];
  const counts = new Map<string, number>();
  media.forEach((m) => counts.set(m.post_id, (counts.get(m.post_id) ?? 0) + 1));
  return (
    <Dashboard
      projects={projects.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        summary: p.summary,
        body: p.body,
        link: p.link ?? "",
        tags: p.tags,
        status: p.status,
        pinned: p.pinned,
        hidden: p.hidden,
        repo: p.repo,
        demo: p.demo,
        readme: p.readme,
        stats: p.stats,
        created: iso(p.created_at)!,
        updated: iso(p.updated_at),
        images: media.filter((m) => m.post_id === p.id).map((m) => ({ id: m.id, name: m.name, size: m.size })),
        logs: logs
          .filter((l) => l.project_id === p.id)
          .map((l) => ({ id: l.id, body: l.body, created: iso(l.created_at)!, updated: iso(l.updated_at) })),
      }))}
      posts={posts.map((p) => ({
        id: p.id,
        title: p.title,
        body: p.body,
        created: iso(p.created_at)!,
        updated: iso(p.updated_at),
        files: counts.get(p.id) ?? 0,
      }))}
      plans={plans.map((p) => ({
        id: p.id,
        projectId: p.project_id,
        name: p.name,
        summary: p.summary,
        status: p.status,
        keywords: p.keywords,
        storyboard: p.storyboard,
        todos: p.todos,
        created: iso(p.created_at)!,
        updated: iso(p.updated_at),
      }))}
    />
  );
}