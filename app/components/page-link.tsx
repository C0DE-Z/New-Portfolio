"use client";
import { useCallback, useEffect, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useSiteUI } from "@/app/components/site-ui";
import { coverField, FIELD_MS, type FieldEffect } from "@/app/lib/field-fx";

let leaving = false;

/** Navigates once the ASCII field has covered the page. */
export function usePageNav() {
  const router = useRouter();
  const { developerMode, transition, reducedMotion, withDeveloperFlag, runExperimentalTransition } = useSiteUI();
  return useCallback(
    (href: string, effect: FieldEffect = "burst") => {
      const destination = withDeveloperFlag(href);
      const navigate = () => router.push(destination);
      const samePage = new URL(destination, window.location.href).pathname === window.location.pathname;
      if (samePage || reducedMotion || document.documentElement.dataset.theme === "win98") return navigate();
      if (developerMode && transition.mode !== "burst") return runExperimentalTransition(navigate);
      if (leaving) return;
      leaving = true;
      coverField(effect);
      window.setTimeout(() => {
        leaving = false;
        navigate();
      }, FIELD_MS[effect].cover);
    },
    [router, developerMode, transition.mode, reducedMotion, withDeveloperFlag, runExperimentalTransition],
  );
}

export default function PageLink({
  href,
  children,
  className,
  effect,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  effect?: FieldEffect;
}) {
  const router = useRouter();
  const { withDeveloperFlag } = useSiteUI();
  const go = usePageNav();
  const destination = withDeveloperFlag(href);

  useEffect(() => {
    router.prefetch(destination);
  }, [router, destination]);

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(href, effect);
  };

  return (
    <a href={destination} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
