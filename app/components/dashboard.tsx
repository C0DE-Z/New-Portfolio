"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ProjectEditor, { NewProject, Stamp, type Plan, type Proj, type ProjectValues, type Send } from "@/app/components/project-editor";
import { usePageNav } from "@/app/components/page-link";
import { api, uploadImages } from "@/app/lib/api-client";

type Post = { id: string; title: string; body: string; created: string; updated: string | null; files: number };
type Tab = "projects" | "posts" | "new project" | "new post";
type Show = "all" | "published" | "drafts" | "pinned";
const TABS: Tab[] = ["projects", "posts", "new project", "new post"];
const SHOWS: Show[] = ["all", "published", "drafts", "pinned"];

export default function Dashboard({ posts, projects, plans }: { posts: Post[]; projects: Proj[]; plans: Plan[] }) {
  const router = useRouter();
  const go = usePageNav();
  const [tab, setTab] = useState<Tab>("projects");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [syncing, startSync] = useTransition();
  /** undefined until the address has been read */
  const [openId, setOpenId] = useState<string | null>();
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [names, setNames] = useState<string[]>([]);

  const unsaved = Object.values(dirty).some(Boolean) || Object.keys(draft).length > 0;
  const markDirty = useCallback((key: string, value: boolean) => {
    setDirty((old) => (Boolean(old[key]) === value ? old : { ...old, [key]: value }));
  }, []);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  useEffect(() => {
    setOpenId(window.location.hash.match(/^#project-(.+)$/)?.[1] ?? null);
  }, []);

  /**
   * Keeps the open project in the address, so a reload or a link returns to it. This waits for a
   * running refresh: Next restores its previous data on replaceState and would undo that refresh.
   */
  useEffect(() => {
    if (openId === undefined || syncing) return;
    const { pathname, search, hash } = window.location;
    const next = openId ? `#project-${openId}` : "";
    if (hash !== next) window.history.replaceState(null, "", `${pathname}${search}${next}`);
  }, [openId, syncing]);

  const mayLeave = () => !unsaved || confirm("discard unsaved changes?");
  const refresh = () => startSync(() => router.refresh());

  /** Runs one request at a time, so a double click cannot post twice. */
  const exclusive = async (task: () => Promise<boolean>) => {
    if (sending.current) return false;
    sending.current = true;
    setBusy(true);
    try {
      return await task();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const send: Send = (url, method, body, done = "saved") =>
    exclusive(async () => {
      setStatus("saving...");
      const result = await api(url, method, body);
      setStatus(result.ok ? done : result.error);
      if (result.ok) refresh();
      return result.ok;
    });

  const upload = (id: string, files: File[]) =>
    exclusive(async () => {
      const failed = await uploadImages(id, files, setStatus);
      const added = files.length - failed.length;
      setStatus([added ? `${added} image${added > 1 ? "s" : ""} added` : "", ...failed].filter(Boolean).join(" · "));
      if (added) refresh();
      return failed.length === 0;
    });

  const createProject = (values: ProjectValues, files: File[]) =>
    exclusive(async () => {
      setStatus("creating...");
      const result = await api("/api/projects", "POST", values);
      if (!result.ok) {
        setStatus(result.error);
        return false;
      }
      const id = String(result.data.id);
      const failed = files.length ? await uploadImages(id, files, setStatus) : [];
      setStatus(["project created", ...failed].join(" · "));
      setTab("projects");
      setOpenId(id);
      refresh();
      return true;
    });

  const createPost = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (await send("/api/posts", "POST", new FormData(form), "posted")) {
      form.reset();
      setNames([]);
      setTab("posts");
    }
  };

  const d = (k: string, fallback: string) => draft[k] ?? fallback;
  const setD = (k: string, v: string) => setDraft((o) => ({ ...o, [k]: v }));
  const stop = () => {
    setEditing(null);
    setDraft({});
  };

  const savePost = async (p: Post) => {
    if (await send(`/api/posts/${p.id}`, "PATCH", { title: d("title", p.title), body: d("body", p.body) }, "post saved")) stop();
  };

  const switchTab = (next: Tab) => {
    if (next === tab && !(next === "projects" && openId)) return;
    if (!mayLeave()) return;
    stop();
    setOpenId(null);
    setStatus("");
    setTab(next);
  };

  const removeProject = (p: Proj) => {
    const parts = [
      p.images.length ? `${p.images.length} image(s)` : "",
      p.logs.length ? `${p.logs.length} devlog(s)` : "",
      plans.some((plan) => plan.projectId === p.id) ? "its plan" : "",
    ].filter(Boolean);
    if (confirm(`delete "${p.name}"${parts.length ? ` with ${parts.join(", ")}` : ""}? this cannot be undone.`)) {
      void send(`/api/projects/${p.id}`, "DELETE", undefined, `deleted ${p.name}`);
    }
  };

  const logout = async () => {
    if (!mayLeave()) return;
    await fetch("/api/logout", { method: "POST" });
    go("/");
  };

  const open = projects.find((p) => p.id === openId);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = projects.filter((p) => {
    if (show === "published" && p.hidden) return false;
    if (show === "drafts" && !p.hidden) return false;
    if (show === "pinned" && !p.pinned) return false;
    const text = [p.name, p.summary, p.status, ...p.tags].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });

  return (
    <main className="screen">
      <div className="center dash">
        <div className="dash-top">
          <h1 className="prompt">dashboard</h1>
          <nav className="dash-tabs" aria-label="Dashboard sections">
            {TABS.map((t) => (
              <button key={t} type="button" className={t === tab ? "on" : ""} aria-pressed={t === tab} onClick={() => switchTab(t)}>
                {t}
                {t === "projects" ? ` (${projects.length})` : t === "posts" ? ` (${posts.length})` : ""}
              </button>
            ))}
          </nav>
          <p className="entry-status" role="status" aria-live="polite">{status}&nbsp;</p>
        </div>

        {tab === "projects" && open && (
          <ProjectEditor
            key={open.id}
            project={open}
            plan={plans.find((plan) => plan.projectId === open.id)}
            busy={busy}
            syncing={syncing}
            send={send}
            markDirty={markDirty}
            onUpload={(files) => void upload(open.id, files)}
            onClose={() => {
              if (mayLeave()) setOpenId(null);
            }}
          />
        )}

        {tab === "projects" && !open && (
          <>
            <div className="dash-row">
              <label className="dash-field">
                <span>search</span>
                <input type="search" value={query} placeholder="name, tag, status" onChange={(e) => setQuery(e.target.value)} />
              </label>
              <label className="dash-field">
                <span>show</span>
                <select value={show} onChange={(e) => setShow(e.target.value as Show)}>
                  {SHOWS.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
            </div>
            {visible.length === 0 && <span className="dash-meta">{projects.length ? "nothing matches" : "no projects yet"}</span>}
            <ul className="dash-projects">
              {visible.map((p) => {
                const plan = plans.find((candidate) => candidate.projectId === p.id);
                return (
                  <li key={p.id}>
                    {p.images[0] ? (
                      <Image src={`/api/media/${p.images[0].id}`} alt="" width={96} height={64} unoptimized />
                    ) : (
                      <span className="dash-noimage" aria-hidden="true" />
                    )}
                    <div className="dash-project-text">
                      <h2>
                        {p.name}
                        {p.pinned && <span className="dash-badge">pinned</span>}
                        {p.hidden && <span className="dash-badge">draft</span>}
                        {p.status && <span className="dash-badge">{p.status}</span>}
                      </h2>
                      {p.summary && <span>{p.summary}</span>}
                      <span className="dash-meta">
                        {p.images.length} images · {p.logs.length} devlogs · {plan ? `plan ${plan.todos.filter((todo) => todo.done).length}/${plan.todos.length}` : "no plan"}
                        {[p.readme && "readme", p.stats && "github", p.demo && "demo"].filter(Boolean).map((extra) => ` · ${extra}`)}
                      </span>
                      {p.tags.length > 0 && <span className="dash-meta">{p.tags.join(" · ")}</span>}
                    </div>
                    <div className="dash-actions">
                      <button type="button" className="dash-btn primary" disabled={busy || syncing} aria-label={`Edit ${p.name}`} onClick={() => { setStatus(""); setOpenId(p.id); }}>
                        edit
                      </button>
                      <a className="dash-btn" href={`/projects/${p.slug}`} target="_blank" rel="noreferrer" aria-label={`View ${p.name}`}>
                        view
                      </a>
                      <button type="button" className="dash-btn" disabled={busy || syncing} onClick={() => send(`/api/projects/${p.id}`, "PATCH", { pinned: !p.pinned }, p.pinned ? `unpinned ${p.name}` : `pinned ${p.name}`)}>
                        {p.pinned ? "unpin" : "pin"}
                      </button>
                      <button type="button" className="dash-btn" disabled={busy || syncing} onClick={() => send(`/api/projects/${p.id}`, "PATCH", { hidden: !p.hidden }, p.hidden ? `published ${p.name}` : `${p.name} is now a draft`)}>
                        {p.hidden ? "publish" : "unpublish"}
                      </button>
                      <button type="button" className="dash-btn danger" disabled={busy || syncing} aria-label={`Delete ${p.name}`} onClick={() => removeProject(p)}>
                        delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {tab === "posts" && (
          <div className="dash-list">
            {posts.length === 0 && <span className="dash-meta">no posts yet</span>}
            {posts.map((p) => (
              <article key={p.id} className="dash-card">
                {editing === p.id ? (
                  <>
                    <input aria-label="Post title" value={d("title", p.title)} maxLength={200} onChange={(e) => setD("title", e.target.value)} placeholder="title" />
                    <textarea aria-label="Post text" rows={8} value={d("body", p.body)} onChange={(e) => setD("body", e.target.value)} placeholder="text" />
                    <div className="dash-actions">
                      <button type="button" onClick={() => savePost(p)}>save</button>
                      <button type="button" onClick={stop}>cancel</button>
                    </div>
                  </>
                ) : (
                  <>
                    <header>
                      <span>
                        {p.title}
                        {p.files ? `  [${p.files} file${p.files > 1 ? "s" : ""}]` : ""}
                      </span>
                      <div className="dash-actions">
                        <button type="button" onClick={() => { stop(); setEditing(p.id); }}>edit</button>
                        <button type="button" onClick={() => { if (confirm(`delete the post "${p.title}"?`)) void send(`/api/posts/${p.id}`, "DELETE", undefined, "post deleted"); }}>delete</button>
                      </div>
                    </header>
                    <Stamp created={p.created} updated={p.updated} />
                  </>
                )}
              </article>
            ))}
          </div>
        )}

        {tab === "new post" && (
          <form
            onSubmit={createPost}
            className="dash-form"
          >
            <input name="title" aria-label="Post title" placeholder="title" maxLength={200} required autoComplete="off" />
            <input name="code" aria-label="Post access code" placeholder="access code" maxLength={128} required autoComplete="new-password" />
            <textarea name="body" aria-label="Post text" placeholder="text" rows={6} />
            <label className="dash-file">
              <span>{names.length ? names.join(", ") : "attach video / music / images"}</span>
              <input type="file" name="files" multiple accept="video/*,audio/*,image/*" onChange={(e) => setNames(Array.from(e.target.files ?? []).map((f) => f.name))} />
            </label>
            <button type="submit" className="button" disabled={busy}>post</button>
          </form>
        )}

        {tab === "new project" && <NewProject busy={busy} markDirty={markDirty} onCreate={createProject} />}

        <button type="button" className="back dash-out" onClick={logout}>
          &lt; logout
        </button>
      </div>
    </main>
  );
}
