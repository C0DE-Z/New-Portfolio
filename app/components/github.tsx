import Image from "next/image";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { getReadme, getRepoInfo, repoImage, repoLink } from "@/app/lib/github";

function RepoLink({ repo, children }: { repo: string; children: React.ReactNode }) {
  return (
    <a href={`https://github.com/${repo}`} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const componentsFor = (repo: string): Components => ({
  // The page already has its own h1.
  h1: ({ children }) => <h2>{children}</h2>,
  a: ({ href, children }) =>
    href ? (
      <a href={repoLink(repo, href)} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  source: () => null,
  table: ({ children }) => (
    <div className="readme-table">
      <table>{children}</table>
    </div>
  ),
  img({ src, alt, width }) {
    const url = typeof src === "string" && src ? repoImage(repo, src) : null;
    if (!url) return alt ? <span className="readme-badge">{alt}</span> : null;
    const asked = Number(width);
    return (
      <Image
        src={url}
        alt={alt ?? ""}
        width={1200}
        height={800}
        sizes="(max-width: 800px) 90vw, 800px"
        style={{ width: asked > 0 ? asked : "auto", height: "auto" }}
      />
    );
  },
});

export async function Readme({ repo }: { repo: string }) {
  const readme = await getReadme(repo);
  if (!readme) {
    return (
      <p className="empty">
        could not load the readme. <RepoLink repo={repo}>open {repo}</RepoLink>
      </p>
    );
  }
  return (
    <>
      <div className="md readme">
        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, rehypeSanitize]} components={componentsFor(repo)}>
          {readme}
        </ReactMarkdown>
      </div>
      <p className="post-date">
        readme from <RepoLink repo={repo}>{repo}</RepoLink>
      </p>
    </>
  );
}

const BAR = 28;

export async function RepoActivity({ repo }: { repo: string }) {
  const info = await getRepoInfo(repo);
  if (!info) {
    return (
      <p className="empty">
        github is not answering right now. <RepoLink repo={repo}>open {repo}</RepoLink>
      </p>
    );
  }
  return (
    <div className="repo">
      <dl>
        <div>
          <dt>repo</dt>
          <dd>
            <RepoLink repo={repo}>{repo}</RepoLink>
          </dd>
        </div>
        <div>
          <dt>stars</dt>
          <dd>{info.stars}</dd>
        </div>
        <div>
          <dt>forks</dt>
          <dd>{info.forks}</dd>
        </div>
        <div>
          <dt>last push</dt>
          <dd>{info.pushed}</dd>
        </div>
      </dl>
      {info.languages.length > 0 && (
        <section>
          <h2 className="prompt">languages</h2>
          <ul className="repo-langs">
            {info.languages.map(({ name, percent }) => {
              const filled = Math.max(1, Math.round((percent / 100) * BAR));
              return (
                <li key={name}>
                  <span>{name}</span>
                  <span aria-hidden="true" className="repo-bar">
                    {"#".repeat(filled)}
                    <i>{"-".repeat(BAR - filled)}</i>
                  </span>
                  <span>{percent < 1 ? "<1" : Math.round(percent)}%</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {info.commits.length > 0 && (
        <section>
          <h2 className="prompt">recent commits</h2>
          <ul className="repo-commits">
            {info.commits.map((commit) => (
              <li key={commit.sha}>
                <a href={commit.url} target="_blank" rel="noopener noreferrer">
                  {commit.sha}
                </a>
                <span>{commit.message}</span>
                <span className="post-date">{commit.date}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
