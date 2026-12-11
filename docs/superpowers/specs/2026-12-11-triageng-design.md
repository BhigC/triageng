# TriageNG — Design Specification

**Date:** 2026-12-11  
**Author:** Collins Olukoju (`@bhigc`, solo builder)  
**Event:** Zura Hack: Beta Edition (Track: **Social Impact** · Deadline: **Sun, Dec 20, 2026, 11:59 pm**)  
**One-Line Description (≤ 120 chars):**  
`Multilingual AI symptom triage for Nigeria with red-flag safety guards, audio advice, doctor summary cards & clinic map.` *(120 chars)*

---

## 1. Problem & Goal

Millions of Nigerians self-medicate or delay visiting a clinic because consultations are expensive, hospital queues are long, and reliable health guidance is rarely available in local languages (**Nigerian Pidgin, Yoruba, Igbo, Hausa**). When patients do reach a clinic, they spend precious minutes trying to recall symptom timelines.

**TriageNG** solves this in under 60 seconds with zero login friction:
1. Patients describe symptoms via quick chips, free text, or voice in **English, Pidgin, Yoruba, Igbo, or Hausa**.
2. A **deterministic Red-Flag Safety Gate** runs immediately before any AI call to catch life-threatening emergencies (chest pain, breathing distress, severe bleeding, stroke signs, pregnancy bleeding, infant fever <3 months) and surface `112` / `767` emergency numbers instantly.
3. For non-emergency cases, TriageNG asks **2–3 targeted follow-up questions** and outputs a **structured Traffic-Light Triage Card** (`🔴 Emergency`, `🟡 Visit Clinic in 24–48h`, `🟢 Safe Home Care`), spoken **audio guidance** in the user's chosen language, a **Doctor-Ready Summary Card** (WhatsApp-shareable + printable PDF), and a **Nearby Clinics & Hospitals map**.

---

## 2. Approaches Considered

| Approach | Summary | Effort | Risk | Tradeoffs |
| :--- | :--- | :--- | :--- | :--- |
| **A. Lean Next.js App Router Monolith (Recommended)** | Next.js 15 + TypeScript + Tailwind CSS, Gemini `2.5-flash` structured JSON routes, deterministic Red-Flag Guard, Browser Web Speech API (STT/TTS), OpenStreetMap Overpass + Leaflet + curated NG fallback, `localStorage` history, Vercel deploy. | **M (5–7 days solo)** | **Low** | Zero DB/auth friction for judges, free-tier APIs, resilient offline/fallback behavior. Browser TTS voice accents vary slightly by OS. |
| **B. Full-Stack with Supabase + Auth + Paid Neural TTS** | Adds Postgres, login, and OpenAI/ElevenLabs neural TTS. | **L (10+ days)** | **High** | Better local-language voice timbre, but adds login friction, billing risk, and tight deadline pressure for a solo builder. |
| **C. Client-Only Rule Tree (No AI)** | Hardcoded symptom decision tree without LLM. | **S (3–4 days)** | **Med** | Zero API cost, but cannot understand free-text Pidgin/Yoruba/Igbo/Hausa input or generate nuanced follow-up questions. |

**Selected Approach:** **Approach A** — maximizes Zura Hack's four equal judging criteria (**Impact, Execution, Design, Pitch**) with zero external failure points that could break a live judge test.

---

## 3. Global Constraints

- **Framework & Language:** Next.js 15 (App Router), React 19, TypeScript (strict mode), Tailwind CSS v4.
- **Zero Signup Wall:** All core flows work immediately on page load; history persists in `localStorage` under key `triageng_history_v1` (max 15 entries).
- **Supported Languages (`LanguageCode`):** `"en"` (English), `"pcm"` (Nigerian Pidgin), `"yo"` (Yoruba), `"ig"` (Igbo), `"ha"` (Hausa).
- **Clinical Safety First:**
  - Every triage result MUST display a non-dismissible disclaimer: *"TriageNG provides health guidance only and is not a medical diagnosis. In an emergency, call 112 or 767 immediately."*
  - Deterministic red-flag detection (`detectRedFlags`) MUST execute synchronously before any AI call and short-circuit directly to `"emergency"` urgency.
  - Never prescribe specific prescription drug dosages.
- **Graceful Degradation:** If `GEMINI_API_KEY` is missing, rate-limited, or errors, API routes MUST return a valid deterministic clinical fallback response with `source: "fallback"` so the UI never crashes during judging.
- **Visual Direction (Calm Clinical Editorial — Light-First):**
  - Canvas `#FAFAF9`, elevated surface `#FFFFFF`, primary emerald/teal `#0F766E`, primary hover `#115E59`, slate text `#0F172A` / `#475569`.
  - Urgency semantics: Emergency `#DC2626` (bg `#FEF2F2`), Clinic `#D97706` (bg `#FFFBEB`), Home `#059669` (bg `#ECFDF5`).
  - Mobile-first responsive layout (375px–1440px) with clean `@media print` stylesheet for the Doctor-Ready Summary Card.
- **Judge Demo Mode:** 3 one-click preset buttons on the intake screen:
  1. **Pidgin — Fever & Chills (Yellow / Clinic)**
  2. **English — Crushing Chest Pain (Instant Red / Emergency)**
  3. **Yoruba — Mild Cold & Headache (Green / Home Care)**

---

## 4. Core User Flow & Architecture

```
[Landing / Language Selector + 3 Judge Demo Presets]
                        │
                        ▼
[Step 1: Guided Symptom Intake]
  - Age group, Sex (optional), Duration, Severity (1–10)
  - Quick symptom chips + Free text + Mic Voice Input
                        │
                        ▼
      ┌───────────────────────────────────┐
      │ detectRedFlags(input) [SYNC]      │
      └──────┬─────────────────────┬──────┘
         Triggered             Not triggered
             │                     │
             │                     ▼
             │        [POST /api/triage/followups]
             │          (Gemini 2.5-flash JSON + fallback)
             │                     │
             │                     ▼
             │        [Step 2: 2–3 Targeted Follow-Up Qs]
             │                     │
             │                     ▼
             │        [POST /api/triage/assess]
             │          (Gemini 2.5-flash JSON + fallback)
             │                     │
             └──────────┬──────────┘
                        ▼
[Step 3: Triage Result Workspace]
  1. Traffic-Light Urgency Banner + Audio Playback ("Listen")
  2. Red-Flag Warning Signs + Possible Causes + Immediate Next Steps
  3. Doctor-Ready Summary Card (Clinical English · WhatsApp Share · Copy · Print PDF)
  4. Nearby Clinics & Hospitals (GPS -> /api/clinics Overpass -> Leaflet Map + Curated NG Fallback)
  5. Auto-saved to localStorage History Drawer
```

---

## 5. Key Modules & Data Contracts

- `src/types/triage.ts` — Shared TypeScript types (`LanguageCode`, `UrgencyLevel`, `SymptomIntake`, `FollowupQuestion`, `TriageResult`, `DoctorSummary`, `ClinicLocation`, `SavedSession`).
- `src/lib/red-flags.ts` — Deterministic multilingual red-flag detector + emergency result builder (`detectRedFlags`, `buildEmergencyResult`).
- `src/lib/gemini.ts` — `@google/genai` client wrapper (`gemini-2.5-flash`) with strict JSON schema parsing, timeout guard (12s), and deterministic fallback builders (`generateFollowups`, `generateTriageAssessment`).
- `src/data/nigeria-hospitals.ts` — Curated Nigerian hospital & emergency directory across **Lagos, Abuja, Port Harcourt, Ibadan, and Kano** (real teaching/general hospitals + `112` / `767` emergency numbers).
- `src/data/demo-presets.ts` — The 3 one-click Judge Demo presets + localized quick symptom chips and UI strings.
- `src/lib/doctor-card.ts` — Formats the Doctor-Ready Summary into plain text and WhatsApp share URL (`formatDoctorSummaryText`, `buildWhatsAppShareUrl`).
- `src/lib/storage.ts` — Safe `localStorage` CRUD for recent triage sessions.
- `src/app/api/triage/followups/route.ts` — Validated POST endpoint returning 2–3 follow-up questions.
- `src/app/api/triage/assess/route.ts` — Validated POST endpoint returning `TriageResult` (also re-runs `detectRedFlags` server-side as defense-in-depth).
- `src/app/api/clinics/route.ts` — GET endpoint querying OpenStreetMap Overpass API with 6s timeout + Haversine distance sorting + curated Nigerian fallback.

---

## 6. Verification & Launch Plan (Before Dec 20)

- **Unit tests (Vitest):** Red-flag detector (all emergency classes + multilingual keywords + false-positive guard), Doctor Summary formatter, storage helpers, and API route validation/fallback paths.
- **Manual QA:** Mobile (375px) & desktop (1440px), all 3 judge demo presets, voice input/output fallback when unsupported, GPS denied fallback, print-to-PDF layout.
- **Submission Package:** Deploy to Vercel, verify live URL, record ≤2-minute X demo video (`#zurahack` + `@zura_hack`), keep repo + X post public, submit in Zura dashboard before Dec 20, 11:59 pm.
