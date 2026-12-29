import type { Metadata } from "next";
import { Barlow, Barlow_Semi_Condensed } from "next/font/google";
import "./globals.css";

const body = Barlow({ variable: "--font-body", subsets: ["latin"], weight: ["400", "500", "600"] });
const display = Barlow_Semi_Condensed({ variable: "--font-display", subsets: ["latin"], weight: ["600"] });

export const metadata: Metadata = {
  // Shared links need a full address for their preview picture.
  metadataBase: new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  title: "BriefReady: turn a vague request into a clear brief",
  description:
    "Paste a client's message. See what is confirmed, unclear and missing, with their exact words as proof, and copy the questions to ask.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
