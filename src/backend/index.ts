import * as account from "./routes/account/route";
import * as auth from "./routes/auth/[...all]/route";
import * as boards from "./routes/boards/route";
import * as board from "./routes/boards/[id]/route";
import * as card from "./routes/cards/[id]/route";
import * as decks from "./routes/decks/route";
import * as deck from "./routes/decks/[id]/route";
import * as exportCards from "./routes/export/route";
import * as extract from "./routes/extract/route";
import * as generate from "./routes/generate/route";
import * as gold from "./routes/gold/route";
import * as health from "./routes/health/route";
import * as quiz from "./routes/quiz/route";
import * as profile from "./routes/profile/route";
import * as rules from "./routes/rules/route";
import * as settings from "./routes/settings/route";
import * as sources from "./routes/sources/route";
import * as studyGuide from "./routes/study-guide/route";
import * as workspace from "./routes/workspace/route";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

function notFound() {
  return Response.json({ error: "Not found." }, { status: 404 });
}

function methodNotAllowed() {
  return Response.json({ error: "Method not allowed." }, { status: 405 });
}

async function handleApiRequest(request: Request) {
  const { pathname } = new URL(request.url);
  const method = request.method.toUpperCase();

  if (pathname === "/api/account") {
    return method === "DELETE" ? account.DELETE(request) : methodNotAllowed();
  }
  if (pathname.startsWith("/api/auth/")) {
    return method === "GET" ? auth.GET() : method === "POST" ? auth.POST() : methodNotAllowed();
  }
  if (pathname === "/api/boards") {
    return method === "GET" ? boards.GET(request) : method === "POST" ? boards.POST(request) : methodNotAllowed();
  }
  const boardMatch = pathname.match(/^\/api\/boards\/([^/]+)\/?$/);
  if (boardMatch) {
    const id = decodeURIComponent(boardMatch[1]);
    const context = { params: Promise.resolve({ id }) };
    if (method === "GET") return board.GET(request, context);
    if (method === "PUT") return board.PUT(request, context);
    if (method === "DELETE") return board.DELETE(request, context);
    return methodNotAllowed();
  }
  if (pathname === "/api/decks") {
    return method === "GET" ? decks.GET(request) : method === "POST" ? decks.POST(request) : methodNotAllowed();
  }
  const deckMatch = pathname.match(/^\/api\/decks\/([^/]+)\/?$/);
  if (deckMatch) {
    const id = decodeURIComponent(deckMatch[1]);
    const context = { params: Promise.resolve({ id }) };
    if (method === "GET") return deck.GET(request, context);
    if (method === "PUT") return deck.PUT(request, context);
    if (method === "DELETE") return deck.DELETE(request, context);
    return methodNotAllowed();
  }
  const sourceMatch = pathname.match(/^\/api\/sources\/([^/]+)\/?$/);
  if (sourceMatch) {
    if (method !== "DELETE") return methodNotAllowed();
    return sources.DELETE(request, { params: Promise.resolve({ id: decodeURIComponent(sourceMatch[1]) }) });
  }
  const cardMatch = pathname.match(/^\/api\/cards\/([^/]+)\/?$/);
  if (cardMatch) {
    if (method !== "DELETE") return methodNotAllowed();
    return card.DELETE(request, { params: Promise.resolve({ id: decodeURIComponent(cardMatch[1]) }) });
  }
  if (pathname === "/api/export") {
    return method === "POST" ? exportCards.POST(request) : methodNotAllowed();
  }
  if (pathname === "/api/profile") {
    return method === "GET" ? profile.GET(request) : method === "PUT" ? profile.PUT(request) : methodNotAllowed();
  }
  if (pathname === "/api/extract") {
    return method === "POST" ? extract.POST(request) : methodNotAllowed();
  }
  if (pathname === "/api/generate") {
    return method === "POST" ? generate.POST(request) : methodNotAllowed();
  }
  if (pathname === "/api/study-guide") {
    return method === "POST" ? studyGuide.POST(request) : methodNotAllowed();
  }
  if (pathname === "/api/quiz") {
    return method === "POST" ? quiz.POST(request) : methodNotAllowed();
  }
  if (pathname === "/api/gold") {
    return method === "GET" ? gold.GET(request)
      : method === "POST" ? gold.POST(request)
        : method === "DELETE" ? gold.DELETE(request)
          : methodNotAllowed();
  }
  if (pathname === "/api/health") {
    return method === "GET" ? health.GET() : methodNotAllowed();
  }
  if (pathname === "/api/rules") {
    return method === "GET" ? rules.GET(request) : method === "PUT" ? rules.PUT(request) : methodNotAllowed();
  }
  if (pathname === "/api/settings") {
    return method === "GET" ? settings.GET(request) : method === "PUT" ? settings.PUT(request) : methodNotAllowed();
  }
  if (pathname === "/api/workspace") {
    return method === "GET" ? workspace.GET(request) : method === "PUT" ? workspace.PUT(request) : methodNotAllowed();
  }
  return notFound();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      try {
        return await handleApiRequest(request);
      } catch (error) {
        console.error("API request failed.", error);
        return Response.json({ error: "The request could not be completed." }, { status: 500 });
      }
    }

    const response = await env.ASSETS.fetch(request);
    const fileName = pathname.slice(pathname.lastIndexOf("/") + 1);
    if (response.status !== 404 || request.method !== "GET" || fileName.includes(".")) return response;
    return env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
  },
};
