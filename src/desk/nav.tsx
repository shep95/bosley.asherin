import { forwardRef, useCallback, useEffect, useState } from "react";
import type { AnchorHTMLAttributes } from "react";

/**
 * The desks are separate static pages, so navigation is ordinary links and
 * URL state is the query string. These two shims keep the desk components'
 * familiar shape (`<Link to>`, `useSearchParams`) without a client router.
 */
export const Link = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }>(function Link({ to, ...rest }, ref) {
  return <a ref={ref} href={to} {...rest} />;
});

export function useSearchParams(): [URLSearchParams, (next: URLSearchParams, opts?: { replace?: boolean }) => void] {
  const [params, set] = useState(() => new URLSearchParams(window.location.search));
  useEffect(() => {
    const on = () => set(new URLSearchParams(window.location.search));
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  const update = useCallback((next: URLSearchParams, opts?: { replace?: boolean }) => {
    const qs = next.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    if (opts?.replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    set(new URLSearchParams(qs));
  }, []);
  return [params, update];
}
