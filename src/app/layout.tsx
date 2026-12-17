import "./globals.css";
import "./app.css";
import "../styles/redesign.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DM_Sans } from "next/font/google";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });
import "./globals.css";
import "./app.css";

export const metadata: Metadata = {
  title: "ClozeForge | MDCG Stage 1 Study Studio",
  description: "Source-backed medical cloze cards for Ghana MDCG Stage 1 revision.",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`h-full antialiased ${dmSans.variable}`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
