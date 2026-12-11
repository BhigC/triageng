import type { Metadata } from "next";
import {
  Hanken_Grotesk,
  JetBrains_Mono,
  Source_Sans_3,
} from "next/font/google";
import "./globals.css";

const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-hanken-grotesk",
  display: "swap",
});

const sourceSans3 = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-source-sans-3",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TriageNG — Multilingual Symptom Triage for Nigeria",
  description:
    "Calm, evidence-guided symptom triage, safety red-flag screening, and clinician handoff summaries in English, Nigerian Pidgin, Yoruba, Igbo, and Hausa.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${hankenGrotesk.variable} ${sourceSans3.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[var(--bg-ground)] font-sans text-[var(--text-ink)] antialiased">
        {children}
      </body>
    </html>
  );
}
