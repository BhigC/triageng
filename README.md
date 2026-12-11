# TriageNG

> Multilingual AI symptom triage for Nigeria with red-flag safety guards, audio advice, doctor summary cards & clinic map.

Built by **Collins Olukoju (`@bhigc`)** for **Zura Hack: Beta Edition** (**Social Impact** track).

---

## Why TriageNG?

Millions of Nigerians self-medicate or delay clinic care because consultations are costly, hospital queues are long, and trustworthy health guidance is rarely available in local languages (**Nigerian Pidgin, Yorùbá, Igbo, Hausa**). When patients reach a doctor, recounting symptom timelines eats into limited consultation time.

**TriageNG** delivers structured clinical guidance in under 60 seconds with **zero login friction**:

1. **Multilingual Guided Symptom Intake:** Enter symptoms via quick chips, free text, or browser voice input in **English, Pidgin, Yorùbá, Igbo, or Hausa**.
2. **Deterministic Red-Flag Safety Engine (Client + Server):** Runs synchronously *before* any AI call across all 5 languages (including Hausa hooked letters and Nigerian English idioms) to catch life-threatening emergencies (chest pain + breathing distress, severe bleeding, stroke/seizure signs, pregnancy emergencies, infant fever, self-harm) and immediately surface 1-tap `112` / `767` emergency buttons.
3. **Structured Traffic-Light Triage + Audio Playback:** Powered by **Google Gemini 3.5 Flash Lite** (with a resilient 5-language clinical fallback if `GEMINI_API_KEY` is unavailable) returning `Emergency`, `Visit Clinic (24–48h)`, or `Safe Home Care` — complete with spoken **"Listen"** playback.
4. **Doctor-Ready Summary Card:** Always formatted in crisp clinical English regardless of patient language, with 1-click **WhatsApp Share**, **Copy Summary**, and **Print / Save PDF**.
5. **Nearby Clinics & Hospitals Map:** Live GPS + free OpenStreetMap Overpass API rendered on an interactive Leaflet map, with automatic fallback to a curated 5-city Nigerian hospital directory (**Lagos, Abuja, Port Harcourt, Ibadan, Kano**).
6. **Zero-Login Local History:** Auto-saves up to 15 recent assessments privately in browser `localStorage`.

---

## Quick Judge Demo (3 One-Click Presets)

Open the app and click any preset in the top demo bar:
- **Pidgin — Fever & Chills** → Guided follow-ups → **Visit Clinic (24–48h)** + Pidgin audio + Doctor Summary Card
- **English — Crushing Chest Pain** → Instant deterministic **Emergency (`112` / `767`)** short-circuit
- **Yorùbá — Mild Cold & Headache** → Guided follow-ups → **Safe Home Care** + Yorùbá audio

---

## Local Development

```bash
npm install
cp .env.example .env.local
# Optional: add your free Google Gemini API key to .env.local
# GEMINI_API_KEY=your_key_here
npm run dev
```

Open `http://localhost:3000`. *(TriageNG runs cleanly even without `GEMINI_API_KEY` via its deterministic 5-language clinical fallback.)*

### Tests & Build

```bash
npx vitest run    # 72 unit & API route tests across 6 suites
npx tsc --noEmit  # Strict TypeScript check
npm run build     # Production Next.js build
```

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4
- **AI & Validation:** `@google/genai` (`gemini-3.5-flash-lite`), Zod
- **Maps & Clinics:** Leaflet + OpenStreetMap Overpass API + Curated Nigerian Hospital Directory
- **Voice & Storage:** Web Speech API (STT/TTS), Browser `localStorage`
- **Testing:** Vitest

---

> **Clinical Disclaimer:** TriageNG provides health guidance only and is not a medical diagnosis. In an emergency, call **112** or **767** immediately.
