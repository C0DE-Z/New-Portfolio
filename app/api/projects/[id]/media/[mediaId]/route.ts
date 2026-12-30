import { NextResponse } from "next/server";
import { isAdmin } from "@/app/lib/auth";
import { pool, ready } from "@/app/lib/db";
import { readObject, UUID } from "@/app/lib/project-fields";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string; mediaId: string }> };

/** { name } changes the description used as alt text; { cover: true } moves the image to the front. */
export async function PATCH(request: Request, { params }: Ctx) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, mediaId } = await params;
  if (!UUID.test(id) || !UUID.test(mediaId)) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  const { name, cover } = await readObject(request);
  if (name !== undefined && (typeof name !== "string" || !name.trim() || name.length > 200)) {
    return NextResponse.json({ error: "Description is required (200 characters max)" }, { status: 400 });
  }
  await ready();
  const result = await pool.query(
    "UPDATE media SET name = COALESCE($1, name), position = CASE WHEN $2::boolean THEN (SELECT MIN(position) FROM media WHERE post_id = $4) - 1 ELSE position END WHERE id = $3 AND post_id = $4",
    [typeof name === "string" ? name.trim() : null, cover === true, mediaId, id],
  );
  if (!result.rowCount) return NextResponse.json({ error: "Image not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request, { params }: Ctx) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, mediaId } = await params;
  if (!UUID.test(id) || !UUID.test(mediaId)) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  await ready();
  const result = await pool.query("DELETE FROM media WHERE id = $1 AND post_id = $2", [mediaId, id]);
  if (!result.rowCount) return NextResponse.json({ error: "Image not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
