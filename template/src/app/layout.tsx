import type { Metadata } from "next";
import type { ReactNode } from "react";

import { DemoSignIn } from "@/shared/ui/demo-sign-in";

import "./globals.css";

export const metadata: Metadata = {
  title: "atemplate app",
  description: "reactive-state と Upwind で作るアプリ",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ja">
      <body className="mx-auto max-w-2xl space-y-6 p-6 antialiased">
        <DemoSignIn />
        {children}
      </body>
    </html>
  );
}
