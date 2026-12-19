import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Year-in-Review Analyst",
  description:
    "Ingest your year, uncover evidence-backed insights, challenge conclusions, plan next year, and export a privacy-safe story.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
