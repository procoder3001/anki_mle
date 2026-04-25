import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Technical Mastery",
  description: "Private gamified flashcards for technical mastery.",
  manifest: "/manifest.webmanifest"
};

export const viewport: Viewport = {
  themeColor: "#18332f",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
