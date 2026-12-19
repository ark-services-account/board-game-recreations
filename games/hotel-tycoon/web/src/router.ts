/** Tiny hand-rolled history router (no react-router): path + query helpers, subscribe/notify. */

type Listener = () => void;

/** Sub-path the site is served under ("" at the root), from the build-time Vite base. */
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function appPath(): string {
  const p = window.location.pathname;
  return BASE && (p === BASE || p.startsWith(BASE + "/")) ? p.slice(BASE.length) || "/" : p || "/";
}

const listeners = new Set<Listener>();

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => { for (const l of listeners) l(); });
}

/** Subscribe to route changes; returns an unsubscribe function. */
export function subscribe(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Current location string, e.g. "/lobby?code=ABCD". */
export function currentPath(): string {
  if (typeof window === "undefined") return "/";
  return appPath() + window.location.search;
}

/** Route path without query, e.g. "/lobby". */
export function routePath(): string {
  if (typeof window === "undefined") return "/";
  return appPath();
}

/** Query parameters of the current URL. */
export function queryParams(): URLSearchParams {
  if (typeof window === "undefined") return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

/** Programmatic navigation: push a history entry and notify subscribers. */
export function navigate(path: string): void {
  if (typeof window === "undefined") return;
  if (path === appPath() + window.location.search) return;
  window.history.pushState({}, "", BASE + path);
  for (const l of listeners) l();
}