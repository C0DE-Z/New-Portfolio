import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/app/lib/auth";
import { pool, ready } from "@/app/lib/db";
import { parseProject, readObject } from "@/app/lib/project-fields";

export const runtime = "nodejs";

const RESERVED = new Set(["new", "api"]);

export async function POST(request: NextRequest) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseProject(await readObject(request));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { name, summary, body, link, tags, status, pinned, hidden, repo, demo, readme, stats } = parsed.fields;
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
  if (!base || RESERVED.has(base)) return NextResponse.json({ error: "Invalid name" }, { status: 400 });
  try {
    await ready();
    const taken = new Set(
      (await pool.query("SELECT slug FROM projects WHERE slug = $1 OR slug LIKE $2", [base, `${base}-%`])).rows.map((r) => r.slug as string),
    );
    let slug = base;
    for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
    const { rows } = await pool.query(
      "INSERT INTO projects (slug, name, summary, body, link, tags, status, pinned, hidden, repo, demo, readme, stats) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13) RETURNING id",
      [slug, name, summary, body, link || null, JSON.stringify(tags), status, pinned, hidden, repo, demo, readme, stats],
    );
    return NextResponse.json({ id: rows[0].id, slug });
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
