import { describe, expect, it } from "vitest";
import { oldRouteRedirect } from "./routes";

describe("old route redirects", () => {
  it("redirects sources to the sources tab", () => expect(oldRouteRedirect("/sources")).toBe("/decks?tab=sources"));
  it("redirects training pages", () => expect(oldRouteRedirect("/gold")).toBe("/train?tab=examples"));
  it("redirects export and workspace", () => {
    expect(oldRouteRedirect("/export")).toBe("/decks");
    expect(oldRouteRedirect("/workspace")).toBe("/create");
  });
});
