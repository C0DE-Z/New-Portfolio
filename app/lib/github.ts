const HOUR = 3600;
const RAW = "https://raw.githubusercontent.com";

async function read(url: string, headers?: Record<string, string>) {
  try {
    const res = await fetch(url, { headers, next: { revalidate: HOUR }, signal: AbortSignal.timeout(8000) });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

/** GITHUB_TOKEN is optional: without it GitHub allows 60 requests an hour from one address. */
async function readApi<T>(path: string): Promise<T | null> {
  const token = process.env.GITHUB_TOKEN;
  const res = await read(`https://api.github.com/repos/${path}`, {
    Accept: "application/vnd.github+json",
    "User-Agent": "code-z-portfolio",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });
  return res ? ((await res.json().catch(() => null)) as T | null) : null;
}

export async function getReadme(repo: string) {
  for (const file of ["README.md", "readme.md", "Readme.md"]) {
    const res = await read(`${RAW}/${repo}/HEAD/${file}`);
    if (res) return (await res.text()).slice(0, 200_000);
  }
  return null;
}

export type RepoInfo = {
  stars: number;
  forks: number;
  pushed: string;
  languages: { name: string; percent: number }[];
  commits: { sha: string; message: string; date: string; url: string }[];
};

export async function getRepoInfo(repo: string): Promise<RepoInfo | null> {
  const [info, languages, commits] = await Promise.all([
    readApi<{ stargazers_count: number; forks_count: number; pushed_at: string }>(repo),
    readApi<Record<string, number>>(`${repo}/languages`),
    readApi<{ sha: string; html_url: string; commit: { message: string; committer: { date: string } | null } }[]>(`${repo}/commits?per_page=6`),
  ]);
  if (!info) return null;
  const sizes = Object.entries(languages ?? {}).sort((a, b) => b[1] - a[1]);
  const total = sizes.reduce((sum, [, size]) => sum + size, 0);
  return {
    stars: info.stargazers_count,
    forks: info.forks_count,
    pushed: info.pushed_at.slice(0, 10),
    languages: sizes.slice(0, 5).map(([name, size]) => ({ name, percent: (size / total) * 100 })),
    commits: (commits ?? []).map((c) => ({
      sha: c.sha.slice(0, 7),
      message: c.commit.message.split("\n")[0].slice(0, 120),
      date: c.commit.committer?.date.slice(0, 10) ?? "",
      url: c.html_url,
    })),
  };
}

const isAbsolute = (url: string) => /^([a-z][a-z\d+.-]*:|\/\/)/i.test(url);
/** Resolves "../a/./b.png" against the root of the repo. */
const inRepo = (url: string) => {
  const { pathname, search, hash } = new URL(url.replace(/^\/+/, ""), "https://repo.invalid/");
  return `${pathname}${search}${hash}`;
};

export function repoLink(repo: string, url: string) {
  if (url.startsWith("#")) return `https://github.com/${repo}${url}`;
  return isAbsolute(url) ? url : `https://github.com/${repo}/blob/HEAD${inRepo(url)}`;
}

/**
 * The address of an image that this site can fetch on the visitor's behalf, or null. Only images GitHub
 * hosts qualify (next.config.ts has the same list), so opening a readme contacts no other server.
 */
export function repoImage(repo: string, src: string) {
  let url: URL;
  try {
    url = new URL(isAbsolute(src) ? src : `${RAW}/${repo}/HEAD${inRepo(src)}`, "https://github.com");
  } catch {
    return null;
  }
  const file = /^\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/.exec(url.pathname);
  if (url.hostname === "github.com" && file) url = new URL(`${RAW}/${file[1]}/${file[2]}`);
  const hosted =
    ["raw.githubusercontent.com", "user-images.githubusercontent.com"].includes(url.hostname) ||
    (url.hostname === "github.com" && url.pathname.startsWith("/user-attachments/"));
  if (!hosted || /\.svg$/i.test(url.pathname)) return null;
  url.protocol = "https:";
  return url.href;
}
