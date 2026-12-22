import { describe, expect, it, vi } from "vitest";
import worker from "./index";

describe("Cloudflare Worker router", () => {
  it("keeps unknown API paths out of the SPA fallback", async () => {
    const fetchAsset = vi.fn(async () => new Response("asset not found", { status: 404 }));
    const response = await worker.fetch(
      new Request("https://clozeforge.test/api/not-a-route"),
      { ASSETS: { fetch: fetchAsset } },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found." });
    expect(fetchAsset).not.toHaveBeenCalled();
  });

  it("serves the SPA entry point for client-side routes", async () => {
    const paths: string[] = [];
    const assets = {
      fetch: vi.fn(async (request: Request) => {
        const path = new URL(request.url).pathname;
        paths.push(path);
        return path === "/index.html"
          ? new Response("<div id=\"root\"></div>")
          : new Response("not found", { status: 404 });
      }),
    };

    const response = await worker.fetch(new Request("https://clozeforge.test/review"), { ASSETS: assets });

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('id="root"');
    expect(paths).toEqual(["/review", "/index.html"]);
  });

  it("routes source deletion through the authenticated backend handler", async () => {
    const response = await worker.fetch(
      new Request("https://clozeforge.test/api/sources/source-id", { method: "DELETE" }),
      { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Authentication required." });
  });

  it("routes card deletion through the authenticated backend handler", async () => {
    const response = await worker.fetch(
      new Request("https://clozeforge.test/api/cards/card-id", { method: "DELETE" }),
      { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Authentication required." });
  });

  it("routes board requests through the authenticated backend handler", async () => {
    const response = await worker.fetch(
      new Request("https://clozeforge.test/api/boards", { method: "GET" }),
      { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Authentication required." });
  });

  it("routes profile reads and updates through the authenticated backend handler", async () => {
    for (const method of ["GET", "PUT"]) {
      const response = await worker.fetch(
        new Request("https://clozeforge.test/api/profile", { method }),
        { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } },
      );

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "Authentication required." });
    }
  });

  it("does not replace missing static files with the SPA entry point", async () => {
    const fetchAsset = vi.fn(async () => new Response("asset not found", { status: 404 }));
    const response = await worker.fetch(
      new Request("https://clozeforge.test/assets/missing.js"),
      { ASSETS: { fetch: fetchAsset } },
    );

    expect(response.status).toBe(404);
    expect(fetchAsset).toHaveBeenCalledTimes(1);
  });
});
