import { IMAGE_TYPE, MAX_IMAGE } from "@/app/lib/project-fields";

export type ApiResult = { ok: boolean; data: Record<string, unknown>; error: string };

export async function api(url: string, method: string, body?: unknown): Promise<ApiResult> {
  const form = body instanceof FormData;
  try {
    const res = await fetch(url, {
      method,
      headers: body && !form ? { "Content-Type": "application/json" } : undefined,
      body: form ? body : body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, data, error: "" };
    if (res.status === 401) return { ok: false, data, error: "session expired, log in again in another tab" };
    if (typeof data.error === "string") return { ok: false, data, error: data.error };
    return { ok: false, data, error: res.status === 413 ? "too large for the server" : `failed (${res.status})` };
  } catch {
    return { ok: false, data: {}, error: "could not reach the server" };
  }
}

/** Uploads one at a time and returns a message for each image that did not make it. */
export async function uploadImages(projectId: string, files: File[], progress: (message: string) => void) {
  const failed: string[] = [];
  for (const [index, file] of files.entries()) {
    progress(`uploading ${index + 1}/${files.length}...`);
    if (!IMAGE_TYPE.test(file.type)) {
      failed.push(`${file.name}: not a supported image`);
      continue;
    }
    if (file.size > MAX_IMAGE) {
      failed.push(`${file.name}: over 10 MB`);
      continue;
    }
    const form = new FormData();
    form.set("file", file);
    const result = await api(`/api/projects/${projectId}/media`, "POST", form);
    if (!result.ok) failed.push(`${file.name}: ${result.error}`);
  }
  return failed;
}
