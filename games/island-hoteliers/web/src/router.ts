/** Tiny hand-rolled history router (no react-router): path + query helpers, subscribe/notify. */

type Listener = () => void;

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
  return window.location.pathname + window.location.search;
}

/** Route path without query, e.g. "/lobby". */
export function routePath(): string {
  if (typeof window === "undefined") return "/";
  return window.location.pathname || "/";
}

/** Query parameters of the current URL. */
export function queryParams(): URLSearchParams {
  if (typeof window === "undefined") return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

/** Programmatic navigation: push a history entry and notify subscribers. */
export function navigate(path: string): void {
  if (typeof window === "undefined") return;
  if (path === window.location.pathname + window.location.search) return;
  window.history.pushState({}, "", path);
  for (const l of listeners) l();
}