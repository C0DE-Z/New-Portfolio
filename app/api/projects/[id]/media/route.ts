import { NextResponse } from "next/server";
import { isAdmin } from "@/app/lib/auth";
import { pool, ready } from "@/app/lib/db";
import { IMAGE_TYPE, MAX_IMAGE, UUID } from "@/app/lib/project-fields";

export const runtime = "nodejs";

/** One image per request: hosts cap the size of a request body, so a batch would fail as a whole. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  if (Number(request.headers.get("content-length")) > MAX_IMAGE + 1_000_000) {
    return NextResponse.json({ error: "Image is too large (10 MB max)" }, { status: 413 });
  }
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "No image received" }, { status: 400 });
  if (file.size > MAX_IMAGE) return NextResponse.json({ error: "Image is too large (10 MB max)" }, { status: 413 });
  if (!IMAGE_TYPE.test(file.type)) return NextResponse.json({ error: "Use PNG, JPEG, GIF, WebP or AVIF" }, { status: 400 });
  await ready();
  const { rows } = await pool.query(
    "INSERT INTO media (post_id, name, mime, size, data, position) SELECT p.id, $2, $3, $4::int, $5::bytea, COALESCE((SELECT MAX(position) FROM media WHERE post_id = p.id), 0) + 1 FROM projects p WHERE p.id = $1 RETURNING id",
    [id, file.name.slice(0, 200), file.type, file.size, Buffer.from(await file.arrayBuffer())],
  );
  if (!rows[0]) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  return NextResponse.json({ id: rows[0].id });
}
