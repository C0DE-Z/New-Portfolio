"use client";
import Image from "next/image";
import { useRef, useState, type KeyboardEvent } from "react";

export type ViewerImage = { id: string; name: string };

/** A file name such as IMG_2031.jpg is no caption. */
const caption = (name: string) => (/\.(png|jpe?g|gif|webp|avif)$/i.test(name) ? "" : name);

/** Pages through the project's images; clicking one opens it full size. */
export function ProjectViewer({ images, unoptimized }: { images: ViewerImage[]; unoptimized: boolean }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const image = images[index] ?? images[0];
  const many = images.length > 1;
  const step = (by: number) => setIndex((old) => (old + by + images.length) % images.length);

  const onKeyDown = (e: KeyboardEvent) => {
    if (!many || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    e.preventDefault();
    step(e.key === "ArrowRight" ? 1 : -1);
  };

  const controls = many && (
    <>
      <button type="button" aria-label="Previous image" onClick={() => step(-1)}>
        &lt;
      </button>
      <span aria-live="polite">
        {index + 1}/{images.length}
      </span>
      <button type="button" aria-label="Next image" onClick={() => step(1)}>
        &gt;
      </button>
    </>
  );

  return (
    <section className="viewer" aria-label="Images" onKeyDown={onKeyDown}>
      <button type="button" className="viewer-stage" aria-label={`Open full size: ${image.name}`} onClick={() => dialog.current?.showModal()}>
        <Image
          key={image.id}
          src={`/api/media/${image.id}`}
          alt={image.name}
          width={1200}
          height={800}
          sizes="(max-width: 800px) 90vw, 800px"
          unoptimized={unoptimized}
        />
      </button>
      {(many || caption(image.name)) && (
        <div className="viewer-bar">
          {controls}
          <span className="viewer-caption">{caption(image.name)}</span>
        </div>
      )}
      <dialog ref={dialog} className="viewer-full" aria-label={image.name} onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}>
        <div className="viewer-bar">
          {controls}
          <span className="viewer-caption">{caption(image.name)}</span>
          <button type="button" onClick={() => dialog.current?.close()}>
            close
          </button>
        </div>
        <Image key={image.id} src={`/api/media/${image.id}`} alt={image.name} width={2400} height={1600} loading="lazy" unoptimized />
      </dialog>
    </section>
  );
}

type Embed = { kind: "video" | "frame"; src: string; host: string };

function embedFor(demo: string): Embed {
  const url = new URL(demo);
  const host = url.hostname.replace(/^www\./, "");
  const youtube =
    host === "youtu.be"
      ? url.pathname.slice(1)
      : /^(m\.)?youtube\.com$/.test(host)
        ? url.searchParams.get("v") ?? /^\/(?:shorts|embed|live)\/([^/]+)/.exec(url.pathname)?.[1]
        : undefined;
  if (youtube && /^[\w-]{6,20}$/.test(youtube)) {
    return { kind: "frame", src: `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1`, host: "youtube" };
  }
  const vimeo = host === "vimeo.com" ? /^\/(\d+)/.exec(url.pathname)?.[1] : undefined;
  if (vimeo) return { kind: "frame", src: `https://player.vimeo.com/video/${vimeo}?autoplay=1&dnt=1`, host: "vimeo" };
  if (/\.(mp4|webm)$/i.test(url.pathname)) return { kind: "video", src: demo, host };
  return { kind: "frame", src: demo, host };
}

/** Nothing is loaded from the other site until the visitor presses run. */
export function ProjectDemo({ demo, name }: { demo: string; name: string }) {
  const [running, setRunning] = useState(false);
  const embed = embedFor(demo);
  return (
    <section className="demo" aria-label="Demo">
      <header>
        <span>{embed.host}</span>
        {running && (
          <button type="button" onClick={() => setRunning(false)}>
            stop
          </button>
        )}
        <a href={demo} target="_blank" rel="noopener noreferrer">
          open in a tab
        </a>
      </header>
      {!running ? (
        <button type="button" className="demo-run" onClick={() => setRunning(true)}>
          [ run demo ]<small>loads {embed.host}</small>
        </button>
      ) : embed.kind === "video" ? (
        <video src={embed.src} controls autoPlay playsInline />
      ) : (
        <iframe
          src={embed.src}
          title={`${name} demo`}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-pointer-lock allow-presentation"
          allow="autoplay; fullscreen; gamepad"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      )}
    </section>
  );
}
