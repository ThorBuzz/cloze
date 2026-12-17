import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./atlas.css";

export const metadata: Metadata = {
  title: "ClozeForge | MDCG Stage 1 Study Studio",
  description: "Source-backed medical cloze cards for Ghana MDCG Stage 1 revision.",
  icons: { icon: "/icon.svg", shortcut: "/icon.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
