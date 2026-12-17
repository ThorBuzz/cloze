import { authenticatedFetch } from "@/lib/auth-client";

export async function api(path, init = {}) {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const response = await authenticatedFetch(path, { ...init, headers });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch (error) {
      throw new Error(`The server returned an invalid response (${response.status}).`, { cause: error });
    }
  }
  if (!response.ok) {
    const message = typeof payload?.error === "string"
      ? payload.error
      : `The request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload;
}

export function workspacePayload(workspace) {
  return {
    sources: workspace.sources,
    cards: workspace.cards.map((card) => ({
      ...card,
      tags: JSON.stringify(card.tags ?? []),
      lintFlags: JSON.stringify(card.lintFlags ?? []),
    })),
  };
}

export function downloadTextFile(name, content, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
