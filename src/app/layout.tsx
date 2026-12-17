import "./globals.css";
import "./app.css";
import "./redesign.css";
import "./workspace.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DM_Sans } from "next/font/google";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });
export const metadata: Metadata = {
  title: "ClozeForge | MDCG Stage 1 Study Studio",
  description: "Source-backed medical cloze cards for Ghana MDCG Stage 1 revision.",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-overlap-transition className={`h-full antialiased ${dmSans.variable}`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
