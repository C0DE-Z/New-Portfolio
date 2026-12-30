import PageLink from "@/app/components/page-link";
import ProjectList, { type ListedProject } from "@/app/components/project-list";
import { pool, ready } from "@/app/lib/db";
import { sectionsOf } from "@/app/lib/project-fields";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Code-Z | Projects",
  description: "Projects and experiments by Code-Z.",
  alternates: { canonical: "/projects" },
};

type Row = Omit<ListedProject, "sections"> & Parameters<typeof sectionsOf>[0];

async function load(): Promise<ListedProject[]> {
  await ready();
  const rows = (
    await pool.query(
      "SELECT slug, name, summary, tags, status, pinned, link, repo, demo, readme, stats, EXTRACT(YEAR FROM created_at)::int AS year, (SELECT COUNT(*) FROM media WHERE post_id = projects.id)::int AS images, (SELECT COUNT(*) FROM devlogs WHERE project_id = projects.id)::int AS logs FROM projects WHERE NOT hidden ORDER BY pinned DESC, created_at DESC",
    )
  ).rows as Row[];
  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    summary: row.summary,
    tags: row.tags,
    status: row.status,
    pinned: row.pinned,
    year: row.year,
    link: row.link,
    sections: sectionsOf(row),
  }));
}

export default async function Projects() {
  const rows = await load();
  return (
    <main className="screen">
      <div className="center list projects">
        <h1 className="prompt">things</h1>
        <ProjectList projects={rows} />
        <a className="button" href="https://github.com/C0DE-Z" target="_blank" rel="noopener noreferrer">
          github
        </a>
        <PageLink href="/" className="back">
          &lt; back
        </PageLink>
      </div>
    </main>
  );
}
