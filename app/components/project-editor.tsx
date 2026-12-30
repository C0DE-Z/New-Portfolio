"use client";
import Image from "next/image";
import { useEffect, useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import Markdown from "@/app/components/markdown";
import { PLAN_STATUSES } from "@/app/lib/plans";
import { IMAGE_ACCEPT, PROJECT_LIMITS, PROJECT_STATUSES, repoOf } from "@/app/lib/project-fields";

export type Log = { id: string; body: string; created: string; updated: string | null };
export type Shot = { id: string; name: string; size: number };
export type PlanTodo = { text: string; done: boolean };
export type Plan = {
  id: string;
  projectId: string | null;
  name: string;
  summary: string;
  status: string;
  keywords: string[];
  storyboard: string;
  todos: PlanTodo[];
  created: string;
  updated: string | null;
};
export type Proj = {
  id: string;
  name: string;
  slug: string;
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
  created: string;
  updated: string | null;
  images: Shot[];
  logs: Log[];
};

/** Sends one change, reports it in the status line and resolves to whether it was saved. */
export type Send = (url: string, method: string, body?: unknown, done?: string) => Promise<boolean>;
export type MarkDirty = (key: string, dirty: boolean) => void;

type Shared = {
  /** A change is being sent. */
  busy: boolean;
  /** Saved data is still being reloaded, so what is on screen may be one change behind. */
  syncing: boolean;
  send: Send;
  markDirty: MarkDirty;
};

const fmt = (s: string) => new Date(s).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const fileSize = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

export function Stamp({ created, updated }: { created: string; updated: string | null }) {
  return (
    <span className="dash-meta" suppressHydrationWarning>
      created {fmt(created)}
      {updated ? ` · edited ${fmt(updated)}` : ""}
    </span>
  );
}

function useDirty(key: string, dirty: boolean, markDirty: MarkDirty) {
  useEffect(() => {
    markDirty(key, dirty);
    return () => markDirty(key, false);
  }, [key, dirty, markDirty]);
}

/** Ctrl+S / Cmd+S submits the form the cursor is in. */
function saveShortcut(e: KeyboardEvent<HTMLFormElement>) {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
    e.preventDefault();
    e.currentTarget.requestSubmit();
  }
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="dash-field">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      {children}
    </label>
  );
}

function MarkdownField({
  label,
  value,
  onChange,
  rows,
  max,
  placeholder = "markdown",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows: number;
  max: number;
  placeholder?: string;
}) {
  const id = useId();
  const [preview, setPreview] = useState(false);
  return (
    <div className="dash-field">
      <div className="dash-field-head">
        <label htmlFor={id}>{label}</label>
        <small>
          {value.length.toLocaleString("en")} / {max.toLocaleString("en")}
        </small>
        <button type="button" className="dash-btn" aria-pressed={preview} aria-label={`Preview ${label}`} onClick={() => setPreview(!preview)}>
          {preview ? "write" : "preview"}
        </button>
      </div>
      {preview && (
        <div className="md dash-preview">{value.trim() ? <Markdown>{value}</Markdown> : <span className="dash-meta">nothing to preview</span>}</div>
      )}
      <textarea id={id} hidden={preview} rows={rows} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function SaveBar({ dirty, busy, label, onReset, resetLabel = "revert" }: { dirty: boolean; busy: boolean; label: string; onReset?: () => void; resetLabel?: string }) {
  return (
    <div className="dash-savebar">
      <button type="submit" className="dash-btn primary" disabled={busy || !dirty}>
        {label}
      </button>
      {onReset && (
        <button type="button" className="dash-btn" disabled={busy} onClick={onReset}>
          {resetLabel}
        </button>
      )}
      <span className="dash-meta">{dirty ? "unsaved changes · ctrl+s saves" : "no unsaved changes"}</span>
    </div>
  );
}

/* details */

export type ProjectValues = {
  name: string;
  summary: string;
  link: string;
  tags: string;
  status: string;
  pinned: boolean;
  hidden: boolean;
  repo: string;
  demo: string;
  readme: boolean;
  stats: boolean;
  body: string;
};

const EMPTY: ProjectValues = { name: "", summary: "", link: "", tags: "", status: "", pinned: false, hidden: false, repo: "", demo: "", readme: false, stats: false, body: "" };

function DetailsForm({
  dirtyKey,
  initial,
  label,
  busy,
  markDirty,
  onSubmit,
  children,
}: {
  dirtyKey: string;
  initial: ProjectValues;
  label: string;
  busy: boolean;
  markDirty: MarkDirty;
  onSubmit: (values: ProjectValues) => Promise<boolean>;
  children?: ReactNode;
}) {
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const dirty = (Object.keys(values) as (keyof ProjectValues)[]).some((key) => values[key] !== saved[key]);
  useDirty(dirtyKey, dirty, markDirty);
  const linkedRepo = repoOf({ repo: "", link: values.link });
  const repo = repoOf(values);
  const set = <K extends keyof ProjectValues>(key: K, value: ProjectValues[K]) => setValues((old) => ({ ...old, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !dirty) return;
    if (await onSubmit(values)) setSaved(values);
  };

  return (
    <form className="dash-section" onSubmit={submit} onKeyDown={saveShortcut}>
      <Field label="name">
        <input value={values.name} maxLength={PROJECT_LIMITS.name} required autoComplete="off" onChange={(e) => set("name", e.target.value)} />
      </Field>
      <Field label="summary" hint={`one line, ${values.summary.length}/${PROJECT_LIMITS.summary}`}>
        <input value={values.summary} maxLength={PROJECT_LIMITS.summary} autoComplete="off" onChange={(e) => set("summary", e.target.value)} />
      </Field>
      <div className="dash-row">
        <Field label="link" hint="optional">
          <input type="url" value={values.link} maxLength={PROJECT_LIMITS.link} placeholder="https://..." autoComplete="off" onChange={(e) => set("link", e.target.value)} />
        </Field>
        <Field label="status">
          <select value={values.status} onChange={(e) => set("status", e.target.value)}>
            {PROJECT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status || "not shown"}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="tags" hint="comma separated">
        <input value={values.tags} placeholder="typescript, robotics" autoComplete="off" onChange={(e) => set("tags", e.target.value)} />
      </Field>
      <div className="dash-checks">
        <label>
          <input type="checkbox" checked={values.pinned} onChange={(e) => set("pinned", e.target.checked)} />
          pin to the top
        </label>
        <label>
          <input type="checkbox" checked={values.hidden} onChange={(e) => set("hidden", e.target.checked)} />
          draft (only you can see it)
        </label>
      </div>
      <fieldset className="dash-group">
        <legend>show it off</legend>
        <Field label="github repo" hint={values.repo || !linkedRepo ? "owner/name or address" : `using ${linkedRepo} from the link`}>
          <input value={values.repo} maxLength={PROJECT_LIMITS.link} placeholder={linkedRepo || "owner/name"} autoComplete="off" onChange={(e) => set("repo", e.target.value)} />
        </Field>
        <div className="dash-checks">
          <label>
            <input type="checkbox" checked={values.readme} disabled={!repo && !values.readme} onChange={(e) => set("readme", e.target.checked)} />
            show the readme
          </label>
          <label>
            <input type="checkbox" checked={values.stats} disabled={!repo && !values.stats} onChange={(e) => set("stats", e.target.checked)} />
            show languages, stars and recent commits
          </label>
        </div>
        <Field label="demo" hint="youtube, vimeo, .mp4 or a live site">
          <input type="url" value={values.demo} maxLength={PROJECT_LIMITS.link} placeholder="https://..." autoComplete="off" onChange={(e) => set("demo", e.target.value)} />
        </Field>
      </fieldset>
      <MarkdownField label="write-up" rows={14} max={PROJECT_LIMITS.body} value={values.body} onChange={(value) => set("body", value)} />
      {children}
      <SaveBar dirty={dirty} busy={busy} label={label} onReset={dirty ? () => setValues(saved) : undefined} />
    </form>
  );
}

function FilePicker({ label, disabled, onFiles }: { label: string; disabled?: boolean; onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`dash-file${over ? " over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled && e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <span>{label}</span>
      <input
        type="file"
        multiple
        accept={IMAGE_ACCEPT}
        disabled={disabled}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </label>
  );
}

export function NewProject({
  busy,
  markDirty,
  onCreate,
}: {
  busy: boolean;
  markDirty: MarkDirty;
  onCreate: (values: ProjectValues, files: File[]) => Promise<boolean>;
}) {
  const [files, setFiles] = useState<File[]>([]);
  useDirty("new-images", files.length > 0, markDirty);
  return (
    <DetailsForm dirtyKey="new-details" initial={EMPTY} label="create project" busy={busy} markDirty={markDirty} onSubmit={(values) => onCreate(values, files)}>
      <FilePicker label="add images: click or drop them here" disabled={busy} onFiles={(added) => setFiles((old) => [...old, ...added])} />
      {files.length > 0 && (
        <ul className="dash-queue">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              <span>{file.name}</span>
              <button type="button" className="dash-btn" disabled={busy} aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, i) => i !== index))}>
                remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </DetailsForm>
  );
}

/* images */

function ImageCard({ project, shot, first, busy, syncing, send, markDirty }: Shared & { project: Proj; shot: Shot; first: boolean }) {
  const url = `/api/projects/${project.id}/media/${shot.id}`;
  const [saved, setSaved] = useState(shot.name);
  const [name, setName] = useState(shot.name);
  const dirty = name !== saved;
  useDirty(`image-${shot.id}`, dirty, markDirty);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!busy && dirty && (await send(url, "PATCH", { name }, "description saved"))) setSaved(name);
  };

  return (
    <li className="dash-shot">
      <Image src={`/api/media/${shot.id}`} alt={shot.name} width={320} height={200} unoptimized />
      <form onSubmit={submit} onKeyDown={saveShortcut}>
        <Field label="description" hint="read by screen readers">
          <input value={name} maxLength={200} required autoComplete="off" onChange={(e) => setName(e.target.value)} />
        </Field>
        <span className="dash-meta">
          {first ? "cover · " : ""}
          {fileSize(shot.size)}
        </span>
        <div className="dash-actions">
          {dirty && (
            <button type="submit" className="dash-btn primary" disabled={busy}>
              save
            </button>
          )}
          {!first && (
            <button type="button" className="dash-btn" disabled={busy || syncing} onClick={() => send(url, "PATCH", { cover: true }, "cover changed")}>
              make cover
            </button>
          )}
          <button
            type="button"
            className="dash-btn danger"
            disabled={busy}
            onClick={() => {
              if (confirm(`delete the image "${shot.name}"?`)) void send(url, "DELETE", undefined, "image deleted");
            }}
          >
            delete
          </button>
        </div>
      </form>
    </li>
  );
}

/* devlog */

function LogForm({
  dirtyKey,
  initial,
  label,
  action,
  busy,
  markDirty,
  onSubmit,
  onCancel,
}: {
  dirtyKey: string;
  initial: string;
  label: string;
  action: string;
  busy: boolean;
  markDirty: MarkDirty;
  onSubmit: (body: string) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState(initial);
  const dirty = body !== initial && Boolean(body.trim());
  useDirty(dirtyKey, dirty, markDirty);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!busy && dirty && (await onSubmit(body)) && !onCancel) setBody("");
  };
  return (
    <form className="dash-section" onSubmit={submit} onKeyDown={saveShortcut}>
      <MarkdownField label={label} rows={5} max={PROJECT_LIMITS.log} value={body} onChange={setBody} />
      <SaveBar dirty={dirty} busy={busy} label={action} onReset={onCancel} resetLabel="cancel" />
    </form>
  );
}

function DevlogSection({ project, busy, syncing, send, markDirty }: Shared & { project: Proj }) {
  const [editing, setEditing] = useState<string | null>(null);
  const base = `/api/projects/${project.id}/devlog`;
  return (
    <>
      <LogForm
        dirtyKey="log-new"
        initial=""
        label="new entry"
        action="add entry"
        busy={busy}
        markDirty={markDirty}
        onSubmit={(body) => send(base, "POST", { body }, "devlog added")}
      />
      {project.logs.length === 0 && <span className="dash-meta">no devlog entries yet</span>}
      {project.logs.map((log) => (
        <article key={log.id} className="dash-entry">
          {editing === log.id ? (
            <LogForm
              dirtyKey={`log-${log.id}`}
              initial={log.body}
              label="edit entry"
              action="save entry"
              busy={busy}
              markDirty={markDirty}
              onCancel={() => setEditing(null)}
              onSubmit={async (body) => {
                const ok = await send(`${base}/${log.id}`, "PATCH", { body }, "devlog saved");
                if (ok) setEditing(null);
                return ok;
              }}
            />
          ) : (
            <>
              <header>
                <Stamp created={log.created} updated={log.updated} />
                <div className="dash-actions">
                  <button type="button" className="dash-btn" disabled={syncing || editing !== null} onClick={() => setEditing(log.id)}>
                    edit
                  </button>
                  <button
                    type="button"
                    className="dash-btn danger"
                    disabled={busy}
                    onClick={() => {
                      if (confirm("delete this devlog entry?")) void send(`${base}/${log.id}`, "DELETE", undefined, "devlog deleted");
                    }}
                  >
                    delete
                  </button>
                </div>
              </header>
              <div className="md">
                <Markdown>{log.body}</Markdown>
              </div>
            </>
          )}
        </article>
      ))}
    </>
  );
}

/* plan */

const formatTodos = (todos: PlanTodo[]) => todos.map((todo) => `- [${todo.done ? "x" : " "}] ${todo.text}`).join("\n");
const planValues = (plan?: Plan) => ({
  summary: plan?.summary ?? "",
  status: plan?.status ?? "idea",
  keywords: plan?.keywords.join(", ") ?? "",
  storyboard: plan?.storyboard ?? "",
  todos: plan ? formatTodos(plan.todos) : "",
  codeword: "",
});
type PlanValues = ReturnType<typeof planValues>;

function PlanForm({
  plan,
  busy,
  markDirty,
  onSubmit,
  onCancel,
}: {
  plan?: Plan;
  busy: boolean;
  markDirty: MarkDirty;
  onSubmit: (values: PlanValues) => void;
  onCancel: () => void;
}) {
  const [initial] = useState(() => planValues(plan));
  const [values, setValues] = useState(initial);
  const dirty = (Object.keys(values) as (keyof PlanValues)[]).some((key) => values[key] !== initial[key]);
  useDirty("plan", dirty, markDirty);
  const set = (key: keyof PlanValues, value: string) => setValues((old) => ({ ...old, [key]: value }));
  return (
    <form
      className="dash-section"
      onKeyDown={saveShortcut}
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && dirty) onSubmit(values);
      }}
    >
      <Field label="codeword" hint={plan ? "leave blank to keep the current one" : "typing this word on the site reveals the plan"}>
        <input type="password" value={values.codeword} maxLength={128} required={!plan} autoComplete="new-password" onChange={(e) => set("codeword", e.target.value)} />
      </Field>
      <div className="dash-row">
        <Field label="summary" hint="one line">
          <input value={values.summary} maxLength={300} autoComplete="off" onChange={(e) => set("summary", e.target.value)} />
        </Field>
        <Field label="status">
          <select value={values.status} onChange={(e) => set("status", e.target.value)}>
            {PLAN_STATUSES.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="keywords" hint="comma separated">
        <input value={values.keywords} autoComplete="off" onChange={(e) => set("keywords", e.target.value)} />
      </Field>
      <MarkdownField label="storyboard / notes" rows={8} max={100_000} value={values.storyboard} onChange={(value) => set("storyboard", value)} />
      <Field label="todos" hint="one per line">
        <textarea rows={6} value={values.todos} placeholder={"- [ ] not started\n- [x] completed"} onChange={(e) => set("todos", e.target.value)} />
      </Field>
      <SaveBar dirty={dirty} busy={busy} label={plan ? "save plan" : "create plan"} onReset={onCancel} resetLabel="cancel" />
    </form>
  );
}

function PlanSection({ project, plan, busy, syncing, send, markDirty }: Shared & { project: Proj; plan?: Plan }) {
  const [open, setOpen] = useState(false);

  const submit = async (values: PlanValues) => {
    let ok: boolean;
    if (plan) {
      ok = await send(`/api/plans/${plan.id}`, "PATCH", values, "plan saved");
    } else {
      const form = new FormData();
      form.set("projectId", project.id);
      Object.entries(values).forEach(([key, value]) => form.set(key, value));
      ok = await send("/api/plans", "POST", form, "plan created");
    }
    if (ok) setOpen(false);
  };

  if (open) return <PlanForm plan={plan} busy={busy} markDirty={markDirty} onSubmit={submit} onCancel={() => setOpen(false)} />;
  if (!plan) {
    return (
      <div className="dash-actions">
        <span className="dash-meta">no private plan for this project</span>
        <button type="button" className="dash-btn" disabled={syncing} onClick={() => setOpen(true)}>
          add plan
        </button>
      </div>
    );
  }

  const toggle = (index: number) => {
    const todos = plan.todos.map((todo, i) => (i === index ? { ...todo, done: !todo.done } : todo));
    void send(`/api/plans/${plan.id}`, "PATCH", { ...planValues(plan), todos: formatTodos(todos) }, "todo saved");
  };

  return (
    <article className="dash-entry">
      <header>
        <span>
          {plan.status}
          {plan.summary ? ` · ${plan.summary}` : ""}
        </span>
        <div className="dash-actions">
          <button type="button" className="dash-btn" disabled={syncing} onClick={() => setOpen(true)}>
            edit plan
          </button>
          <button
            type="button"
            className="dash-btn danger"
            disabled={busy}
            onClick={() => {
              if (confirm("delete this plan?")) void send(`/api/plans/${plan.id}`, "DELETE", undefined, "plan deleted");
            }}
          >
            delete plan
          </button>
        </div>
      </header>
      {plan.keywords.length > 0 && <span className="dash-meta">{plan.keywords.join(" · ")}</span>}
      {plan.storyboard && (
        <div className="md">
          <Markdown>{plan.storyboard}</Markdown>
        </div>
      )}
      {plan.todos.length > 0 && (
        <div className="dash-checks column">
          <span className="dash-meta">
            {plan.todos.filter((todo) => todo.done).length}/{plan.todos.length} todos complete
          </span>
          {plan.todos.map((todo, index) => (
            <label key={index} className={todo.done ? "done" : ""}>
              <input type="checkbox" checked={todo.done} disabled={busy || syncing} onChange={() => toggle(index)} />
              {todo.text}
            </label>
          ))}
        </div>
      )}
      <Stamp created={plan.created} updated={plan.updated} />
    </article>
  );
}

/* editor */

const SECTIONS = ["details", "images", "devlog", "plan"] as const;

export default function ProjectEditor({
  project,
  plan,
  onClose,
  onUpload,
  ...shared
}: Shared & {
  project: Proj;
  plan?: Plan;
  onClose: () => void;
  onUpload: (files: File[]) => void;
}) {
  const { busy, send, markDirty } = shared;
  const [section, setSection] = useState<(typeof SECTIONS)[number]>("details");
  const [initial] = useState<ProjectValues>(() => ({
    name: project.name,
    summary: project.summary,
    link: project.link,
    tags: project.tags.join(", "),
    status: project.status,
    pinned: project.pinned,
    hidden: project.hidden,
    repo: project.repo,
    demo: project.demo,
    readme: project.readme,
    stats: project.stats,
    body: project.body,
  }));
  const count = { details: "", images: ` (${project.images.length})`, devlog: ` (${project.logs.length})`, plan: plan ? "" : " (none)" };

  return (
    <div className="dash-editor">
      <header className="dash-editor-head">
        <button type="button" className="dash-btn" onClick={onClose}>
          &lt; all projects
        </button>
        <h2>{project.name}</h2>
        {project.hidden && <span className="dash-badge">draft</span>}
        <a className="dash-btn" href={`/projects/${project.slug}`} target="_blank" rel="noreferrer">
          {project.hidden ? "preview page" : "view page"}
        </a>
      </header>
      <Stamp created={project.created} updated={project.updated} />
      <nav className="dash-tabs" aria-label="Project sections">
        {SECTIONS.map((name) => (
          <button key={name} type="button" className={name === section ? "on" : ""} aria-pressed={name === section} onClick={() => setSection(name)}>
            {name}
            {count[name]}
          </button>
        ))}
      </nav>
      {/* Every section stays mounted so switching between them keeps unsaved text. */}
      <section hidden={section !== "details"} aria-label="Details">
        <DetailsForm
          dirtyKey="details"
          initial={initial}
          label="save details"
          busy={busy}
          markDirty={markDirty}
          onSubmit={(values) => send(`/api/projects/${project.id}`, "PATCH", values, "project saved")}
        />
      </section>
      <section hidden={section !== "images"} className="dash-section" aria-label="Images">
        <FilePicker label="add images: click or drop them here (10 MB each)" disabled={busy} onFiles={onUpload} />
        {project.images.length === 0 && <span className="dash-meta">no images yet. the first one becomes the cover.</span>}
        <ul className="dash-shots">
          {project.images.map((shot, index) => (
            <ImageCard key={shot.id} project={project} shot={shot} first={index === 0} {...shared} />
          ))}
        </ul>
      </section>
      <section hidden={section !== "devlog"} className="dash-section" aria-label="Devlog">
        <DevlogSection project={project} {...shared} />
      </section>
      <section hidden={section !== "plan"} className="dash-section" aria-label="Plan">
        <PlanSection project={project} plan={plan} {...shared} />
      </section>
    </div>
  );
}
