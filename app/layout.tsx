import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Skill Forge",
  description: "Build, eval and sync custom AI skills with GitHub",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
