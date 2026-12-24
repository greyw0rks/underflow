import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/geist";
import "./globals.css";
import "./app-shell.css";
import "./dashboard-streams.css";
import "./insights.css";
import "./demo-docs.css";

export const metadata: Metadata = {
  title: "UNDERFLOW — Money moves. Numbers stay private.",
  description:
    "Confidential token streaming with permissioned financial visibility on BNB Smart Chain.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
