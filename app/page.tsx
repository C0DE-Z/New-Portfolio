import Scramble from "@/app/components/scramble";
import PageLink from "@/app/components/page-link";

export default function Home() {
  return (
    <main className="screen">
      <div className="center rounded">
        <h1>Hey, I&apos;m <Scramble base="Nick" alt="CodeZ" /></h1>
        <nav className="links">
          <PageLink href="/projects">things</PageLink>
          <PageLink href="/contact">social</PageLink>
          <PageLink href="/code">words</PageLink>
        </nav>
      </div>
    </main>
  );
}
