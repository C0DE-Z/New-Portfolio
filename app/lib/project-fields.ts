import { isSafeHttpUrl } from "@/app/lib/safe-url";

export const PROJECT_STATUSES = ["", "active", "finished", "paused", "archived"] as const;
export const PROJECT_LIMITS = { name: 100, summary: 300, link: 500, body: 100_000, tags: 12, tag: 30, log: 20_000 };
export const MAX_IMAGE = 10 * 1024 * 1024;
export const IMAGE_TYPE = /^image\/(png|jpeg|gif|webp|avif)$/;
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/gif,image/webp,image/avif";
export const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type ProjectFields = {
  name: string;
  summary: string;
  body: string;
  link: string;
  tags: string[];
  status: string;
  pinned: boolean;
  hidden: boolean;
  repo: string;
  demo: string;
  readme: boolean;
  stats: boolean;
};

/** "owner/name" from a GitHub address or from "owner/name" itself, "" when it is neither. */
export function parseRepo(value: string) {
  const match = /^(?:https?:\/\/(?:www\.)?github\.com\/)?([a-z\d][a-z\d-]{0,38})\/([\w.-]{1,100})(?:[/?#].*)?$/i.exec(value.trim());
  const name = match?.[2].replace(/\.git$/i, "");
  return match && name && !/^\.+$/.test(name) ? `${match[1]}/${name}` : "";
}

/** The project's own repo, or the one its link points at. */
export function repoOf(project: { repo: string; link: string | null }) {
  if (project.repo) return parseRepo(project.repo);
  return /^https?:\/\/(www\.)?github\.com\//i.test(project.link ?? "") ? parseRepo(project.link ?? "") : "";
}

export type Section = { id: "overview" | "demo" | "readme" | "github" | "devlog"; label: string };

/** The tabs a project page has, in order. The project list shows the same ones. */
export function sectionsOf(project: { repo: string; link: string | null; demo: string; readme: boolean; stats: boolean; images: number; logs: number }): Section[] {
  const repo = repoOf(project);
  const sections: Section[] = [{ id: "overview", label: project.images ? `overview + ${project.images} image${project.images > 1 ? "s" : ""}` : "overview" }];
  if (project.demo) sections.push({ id: "demo", label: "demo" });
  if (project.readme && repo) sections.push({ id: "readme", label: "readme" });
  if (project.stats && repo) sections.push({ id: "github", label: "github" });
  if (project.logs) sections.push({ id: "devlog", label: `devlog (${project.logs})` });
  return sections;
}

/** Accepts "a, b, c" from the form or an array from the database. */
export function parseTags(value: unknown): string[] | null {
  const raw = typeof value === "string" ? value.split(",") : Array.isArray(value) ? value.map(String) : null;
  if (!raw) return null;
  const tags = new Map<string, string>();
  for (const item of raw) {
    const tag = item.trim();
    if (tag.length > PROJECT_LIMITS.tag) return null;
    if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
  }
  return tags.size > PROJECT_LIMITS.tags ? null : [...tags.values()];
}

export function parseProject(input: Record<string, unknown>): { fields: ProjectFields } | { error: string } {
  const name = String(input.name ?? "").trim();
  const summary = String(input.summary ?? "").trim();
  const body = String(input.body ?? "");
  const link = String(input.link ?? "").trim();
  const status = String(input.status ?? "");
  const tags = parseTags(input.tags ?? "");
  if (!name || name.length > PROJECT_LIMITS.name) return { error: "Name is required (100 characters max)" };
  if (summary.length > PROJECT_LIMITS.summary) return { error: "Summary is too long" };
  if (body.length > PROJECT_LIMITS.body) return { error: "Write-up is too long" };
  if (link && (link.length > PROJECT_LIMITS.link || !/^https?:\/\/\S+$/i.test(link) || !isSafeHttpUrl(link))) {
    return { error: "Link must be a full http(s) address" };
  }
  const rawRepo = String(input.repo ?? "").trim();
  const repo = parseRepo(rawRepo);
  const demo = String(input.demo ?? "").trim();
  const readme = input.readme === true;
  const stats = input.stats === true;
  if (rawRepo && !repo) return { error: "GitHub repo must look like owner/name or a github.com address" };
  if ((readme || stats) && !repoOf({ repo, link })) return { error: "Add a GitHub repo to show its readme or activity" };
  if (demo && (demo.length > PROJECT_LIMITS.link || !/^https:\/\/\S+$/i.test(demo) || !isSafeHttpUrl(demo))) {
    return { error: "Demo must be a full https address" };
  }
  if (!PROJECT_STATUSES.includes(status as (typeof PROJECT_STATUSES)[number])) return { error: "Unknown status" };
  if (!tags) return { error: `Up to ${PROJECT_LIMITS.tags} tags, ${PROJECT_LIMITS.tag} characters each` };
  return { fields: { name, summary, body, link, tags, status, pinned: input.pinned === true, hidden: input.hidden === true, repo, demo, readme, stats } };
}

export async function readObject(request: Request): Promise<Record<string, unknown>> {
  const value: unknown = await request.json().catch(() => null);
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
