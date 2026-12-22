const browseTitles: Record<string, string> = {
  "/": "HOME",
  "/calendar": "CALENDAR",
  "/programs": "PROGRAMS",
  "/members": "MEMBERS",
};

export function browseTitle(path: string): string | null {
  if (/^\/program\/[a-zA-Z0-9_-]+$/.test(path)) return "PROGRAM";
  return Object.hasOwn(browseTitles, path) ? browseTitles[path] : null;
}

// Only return to a known browsing route; never pass an arbitrary URL to the router.
export function browseDestination(search: string): string {
  const target = new URLSearchParams(search).get("next");
  if (!target || !browseTitle(target.split("?", 1)[0])) return "/";
  return target;
}
