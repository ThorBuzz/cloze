import { NextResponse } from "next/server";

export const runtime = "nodejs";

export function GET() {
  return NextResponse.json({ error: "Unknown auth endpoint." }, { status: 404 });
}

export function POST() {
  return NextResponse.json({ error: "Unknown auth endpoint." }, { status: 404 });
}