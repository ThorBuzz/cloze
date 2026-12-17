export function oldRouteRedirect(pathname: string) {
  if (pathname === "/sources") return "/decks?tab=sources";
  if (["/gold", "/gold-examples", "/rules", "/inspector"].includes(pathname)) {
    const tab = pathname === "/gold" || pathname === "/gold-examples" ? "examples" : pathname === "/rules" ? "rules" : "inspector";
    return `/train?tab=${tab}`;
  }
  if (pathname === "/export") return "/decks";
  if (pathname === "/workspace") return "/create";
  return null;
}
