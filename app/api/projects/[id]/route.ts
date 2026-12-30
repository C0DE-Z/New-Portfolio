import { NextResponse } from "next/server";
import { isAdmin } from "@/app/lib/auth";
import { pool, ready } from "@/app/lib/db";
import { parseProject, readObject, UUID } from "@/app/lib/project-fields";

export const runtime = "nodejs";

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  await ready();
  await pool.query("DELETE FROM media WHERE post_id = $1", [id]);
  await pool.query("DELETE FROM devlogs WHERE project_id = $1", [id]);
  await pool.query("DELETE FROM plans WHERE project_id = $1", [id]);
  await pool.query("DELETE FROM projects WHERE id = $1", [id]);
  return NextResponse.json({ ok: true });
}

/** Fields left out of the request keep their current value, so the list can flip one switch at a time. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  const changes = await readObject(request);
  await ready();
  const current = (await pool.query("SELECT name, summary, body, link, tags, status, pinned, hidden, repo, demo, readme, stats FROM projects WHERE id = $1", [id])).rows[0];
  if (!current) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  const parsed = parseProject({ ...current, ...changes });
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { name, summary, body, link, tags, status, pinned, hidden, repo, demo, readme, stats } = parsed.fields;
  await pool.query(
    "UPDATE projects SET name=$1, summary=$2, body=$3, link=$4, tags=$5::jsonb, status=$6, pinned=$7, hidden=$8, repo=$9, demo=$10, readme=$11, stats=$12, updated_at=now() WHERE id=$13",
    [name, summary, body, link || null, JSON.stringify(tags), status, pinned, hidden, repo, demo, readme, stats, id],
  );
  await pool.query("UPDATE plans SET name=$1 WHERE project_id=$2", [name, id]);
  return NextResponse.json({ ok: true });
}
