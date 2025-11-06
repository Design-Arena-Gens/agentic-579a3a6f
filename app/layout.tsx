import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Vision Prompt Studio",
  description: "Capture or upload images and analyze them with AI prompts."
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="sv">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
