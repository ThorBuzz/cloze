import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { getRequestSession } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  const session = await getRequestSession(request);
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  if (file.size > 12 * 1024 * 1024) return NextResponse.json({ error: "File must be smaller than 12 MB." }, { status: 413 });
  const buffer = Buffer.from(await file.arrayBuffer());
  const extension = file.name.split(".").pop()?.toLowerCase();
  try {
    let text: string;
    if (extension === "txt" || extension === "md") text = buffer.toString("utf8");
    else if (extension === "docx") text = (await mammoth.extractRawText({ buffer })).value;
    else if (extension === "pdf") {
      const parser = new PDFParse({ data: buffer });
      try {
        text = (await parser.getText()).text;
      } finally {
        await parser.destroy();
      }
    }
    else return NextResponse.json({ error: "Upload a .txt, .md, .docx, or .pdf file." }, { status: 415 });
    return NextResponse.json({ title: file.name.replace(/\.[^.]+$/, ""), text: text.trim() });
  } catch {
    return NextResponse.json({ error: "The file could not be read. Try exporting it as plain text." }, { status: 422 });
  }
}
