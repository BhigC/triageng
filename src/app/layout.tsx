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
  metadataBase: new URL("https://triageng.vercel.app"),
  title: "TriageNG — Multilingual Symptom Triage for Nigeria",
  description:
    "Symptom triage in English, Pidgin, Yorùbá, Igbo, and Hausa with instant 112/767 emergency red-flag guards, spoken audio advice, doctor summary cards, and nearby clinics.",
  openGraph: {
    type: "website",
    url: "https://triageng.vercel.app",
    siteName: "TriageNG",
    title: "TriageNG — Multilingual Symptom Triage for Nigeria",
    description:
      "Fast symptom triage in English, Pidgin, Yorùbá, Igbo & Hausa with instant 112/767 emergency guards, audio advice, Doctor-Ready Summary Cards, and a nearby clinics map.",
  },
  twitter: {
    card: "summary_large_image",
    title: "TriageNG — Multilingual Symptom Triage for Nigeria",
    description:
      "Symptom triage in English, Pidgin, Yorùbá, Igbo & Hausa with instant 112/767 emergency guards, Doctor Summary Cards, and nearby clinics.",
  },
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
