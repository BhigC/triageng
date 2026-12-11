# TriageNG Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy **TriageNG**, a multilingual Nigerian AI symptom triage web app with deterministic red-flag safety guards, local-language audio playback, printable/WhatsApp-shareable Doctor-Ready Summary Cards, and a nearby clinic map.

**Architecture:** Lean Next.js 15 App Router TypeScript monolith with zero database or login friction. Client intake runs a synchronous multilingual red-flag detector before calling two Gemini `2.5-flash` structured JSON API routes (`/api/triage/followups` and `/api/triage/assess`, each with deterministic fallbacks), renders a Calm Clinical Editorial result workspace with Web Speech STT/TTS, persists up to 15 sessions in `localStorage`, and queries OpenStreetMap Overpass via `/api/clinics` with a curated 5-city Nigerian hospital fallback.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, `@google/genai`, `lucide-react`, `leaflet` + `react-leaflet` (dynamic client-only import), `zod`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-triageng-design.md`

## Global Constraints

- Framework & language: Next.js 15 App Router, React 19, TypeScript strict mode, Tailwind CSS v4.
- Zero signup wall: every core feature works immediately on load; history persists under `localStorage` key `triageng_history_v1` (max 15 entries).
- Supported `LanguageCode` values: `"en" | "pcm" | "yo" | "ig" | "ha"`.
- Non-dismissible disclaimer on every triage result: `"TriageNG provides health guidance only and is not a medical diagnosis. In an emergency, call 112 or 767 immediately."`
- `detectRedFlags(intake)` MUST run synchronously on client AND server before any AI call; any match forces `urgency: "emergency"` and skips follow-ups.
- Never prescribe specific prescription drug dosages.
- Missing/failing `GEMINI_API_KEY` MUST gracefully return HTTP 200 with a valid deterministic fallback (`source: "fallback"`).
- Light-first Calm Clinical Editorial palette: canvas `#FAFAF9`, surface `#FFFFFF`, primary `#0F766E`, emergency `#DC2626` / `#FEF2F2`, clinic `#D97706` / `#FFFBEB`, home `#059669` / `#ECFDF5`.
- Three one-click Judge Demo presets on intake screen: Pidgin fever/chills (`clinic`), English crushing chest pain (`emergency`), Yoruba mild cold/headache (`home`).
- Mobile-first (375px–1440px) with clean `@media print` styling for the Doctor-Ready Summary Card.

## Review Focus

1. **Multilingual emergency phrasing (e.g., Pidgin `"my chest dey pain me, I no fit breathe"`):** Must trigger deterministic `emergency` short-circuit before AI (pinned in Task 2).
2. **Benign symptom with partial overlap (e.g., `"mild chest congestion with runny nose"`):** Must NOT falsely trigger cardiac emergency (pinned in Task 2).
3. **Missing or failing `GEMINI_API_KEY` during live judging:** `/api/triage/followups` and `/api/triage/assess` must return HTTP 200 with structured fallback (`source: "fallback"`) instead of HTTP 500 (pinned in Tasks 4 & 5).
4. **Corrupted `localStorage` JSON, SSR `window` absence, or >15 saved sessions:** `loadSessions` and `saveSession` must recover safely without throwing and cap at 15 newest items (pinned in Task 6).
5. **Overpass API timeout, invalid coordinates, or GPS denied on `/api/clinics`:** Must return HTTP 200 with curated Nigerian hospitals (`source: "curated"`) instead of failing (pinned in Task 5).

---

## File Structure

- `src/types/triage.ts` — All shared domain types & Zod schemas.
- `src/lib/red-flags.ts` — Deterministic multilingual red-flag rules & instant emergency result builder.
- `src/data/nigeria-hospitals.ts` — Curated Nigerian hospitals across Lagos, Abuja, Port Harcourt, Ibadan, Kano + Haversine helper.
- `src/data/demo-presets.ts` — 3 Judge Demo presets, localized symptom chips, and UI copy map.
- `src/lib/doctor-card.ts` — Plain-text and WhatsApp URL formatters for the Doctor-Ready Summary Card.
- `src/lib/gemini.ts` — Gemini `2.5-flash` structured JSON client + deterministic follow-up & triage fallbacks.
- `src/lib/storage.ts` — Safe `localStorage` session persistence (`triageng_history_v1`, max 15).
- `src/hooks/useSpeech.ts` — Browser Web Speech API hook for voice input (STT) and audio playback (TTS).
- `src/app/api/triage/followups/route.ts` — POST route returning 2–3 follow-up questions.
- `src/app/api/triage/assess/route.ts` — POST route returning `TriageResult` (with server-side red-flag guard).
- `src/app/api/clinics/route.ts` — GET route proxying Overpass API with 6s timeout + curated fallback.
- `src/components/Header.tsx` — Top bar with TriageNG brand, 5-language switcher, and History drawer trigger.
- `src/components/DemoPresetBar.tsx` — 3 one-click Judge Demo scenario pills.
- `src/components/SymptomIntakeForm.tsx` — Guided Step 1 intake (age, sex, duration, severity, chips, text, voice mic).
- `src/components/FollowupStep.tsx` — Step 2 targeted follow-up questions with quick-tap options.
- `src/components/UrgencyBanner.tsx` — Traffic-light verdict card, Listen audio button, 112/767 emergency CTA, disclaimer.
- `src/components/DoctorSummaryCard.tsx` — Clinical English SBAR-style card with WhatsApp share, Copy, and Print PDF.
- `src/components/ClinicFinder.tsx` & `src/components/ClinicMap.tsx` — GPS + city selector + Leaflet map + hospital cards.
- `src/components/HistoryDrawer.tsx` — Slide-over drawer for saved local sessions.
- `src/app/page.tsx` — Main stateful wizard orchestrating Intake → Follow-ups → Result Workspace.

---

### Task 1: Project Scaffold, Theme Tokens & Core Types

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.env.example`, `.gitignore`
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `src/types/triage.ts`
- Test: `tests/types.test.ts`

**Interfaces:**
- Produces in `src/types/triage.ts`:
  - `LanguageCode = "en" | "pcm" | "yo" | "ig" | "ha"`
  - `UrgencyLevel = "emergency" | "clinic" | "home"`
  - `AgeGroup = "infant" | "child" | "adult" | "older_adult"`
  - `SymptomIntake`, `FollowupQuestion`, `FollowupAnswer`, `PossibleCause`, `DoctorSummary`, `TriageResult`, `ClinicLocation`, `SavedSession`
  - `SymptomIntakeSchema`, `AssessRequestSchema` (Zod validators)

- [ ] **Step 1: Initialize Next.js 15 TypeScript project & install dependencies**

Run inside `/Users/mac/Desktop/THE BHIGC FROM LAPPY/MY WEBSITES/zura hack`:
```bash
npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes
npm install @google/genai lucide-react zod leaflet react-leaflet
npm install -D @types/leaflet vitest @vitejs/plugin-react
```
Expected: `package.json` created with Next.js 15, Tailwind CSS v4, `@google/genai`, `zod`, `leaflet`, `react-leaflet`, `vitest`.

- [ ] **Step 2: Configure Vitest, `.env.example`, and Calm Clinical Editorial theme tokens**

Create `vitest.config.ts` with `@` alias resolving to `./src`. Create `.env.example` containing `GEMINI_API_KEY=your_gemini_api_key_here`. Update `src/app/layout.tsx` to load `Plus Jakarta Sans` via `next/font/google` and set page title `"TriageNG — Multilingual Symptom Triage for Nigeria"`. Update `src/app/globals.css` with `#FAFAF9` background, `#0F766E` primary custom properties, and `@media print` rules that hide `.no-print` elements and format `.print-card` cleanly.

- [ ] **Step 3: Write failing test for Zod intake validation in `tests/types.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { SymptomIntakeSchema } from "@/types/triage";

describe("SymptomIntakeSchema", () => {
  it("accepts a valid Pidgin intake", () => {
    const parsed = SymptomIntakeSchema.safeParse({
      language: "pcm",
      ageGroup: "adult",
      duration: "2-3 days",
      severity: 7,
      selectedChips: ["Fever", "Headache"],
      description: "My body dey hot since yesterday",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects empty symptoms when both chips and description are blank", () => {
    const parsed = SymptomIntakeSchema.safeParse({
      language: "en",
      ageGroup: "adult",
      duration: "today",
      severity: 5,
      selectedChips: [],
      description: "   ",
    });
    expect(parsed.success).toBe(false);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run tests/types.test.ts`  
Expected: FAIL (`Cannot find module '@/types/triage'`).

- [ ] **Step 5: Implement `src/types/triage.ts`**

Define all exported TypeScript types and Zod schemas (`SymptomIntakeSchema` with `.refine` requiring either `selectedChips.length > 0` or `description.trim().length > 0`, and `AssessRequestSchema` pairing `intake` with `answers: FollowupAnswer[]`).

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run tests/types.test.ts`  
Expected: PASS (2/2).

- [ ] **Step 7: Commit**

```bash
git init && git add -A && git commit -m "chore: scaffold TriageNG Next.js app, theme tokens, and core types"
```

---

### Task 2: Deterministic Red-Flag Safety Engine

**Files:**
- Create: `src/lib/red-flags.ts`
- Test: `tests/red-flags.test.ts`

**Interfaces:**
- Consumes: `SymptomIntake`, `TriageResult`, `LanguageCode` from `@/types/triage`
- Produces:
  - `RedFlagMatch = { id: string; label: string; matchedPhrase: string }`
  - `detectRedFlags(intake: SymptomIntake): RedFlagMatch[]`
  - `buildEmergencyResult(intake: SymptomIntake, matches: RedFlagMatch[]): TriageResult`
  - `MEDICAL_DISCLAIMER: string`

- [ ] **Step 1: Write failing tests in `tests/red-flags.test.ts`**

Pin all emergency categories AND Review Focus items #1 & #2:
```ts
import { describe, it, expect } from "vitest";
import { detectRedFlags, buildEmergencyResult, MEDICAL_DISCLAIMER } from "@/lib/red-flags";
import type { SymptomIntake } from "@/types/triage";

const base: SymptomIntake = {
  language: "en",
  ageGroup: "adult",
  duration: "today",
  severity: 6,
  selectedChips: [],
  description: "",
};

describe("detectRedFlags", () => {
  it("catches Pidgin chest pain + breathing difficulty", () => {
    const matches = detectRedFlags({
      ...base,
      language: "pcm",
      description: "my chest dey pain me, I no fit breathe well",
    });
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.some((m) => m.id === "cardiac_respiratory")).toBe(true);
  });

  it("does not falsely flag mild chest congestion with runny nose", () => {
    const matches = detectRedFlags({
      ...base,
      description: "mild chest congestion with runny nose and light cough",
      severity: 3,
    });
    expect(matches).toEqual([]);
  });

  it("flags infant (<3m/infant ageGroup) with fever", () => {
    const matches = detectRedFlags({
      ...base,
      ageGroup: "infant",
      selectedChips: ["Fever"],
      description: "baby body is hot",
    });
    expect(matches.some((m) => m.id === "infant_fever")).toBe(true);
  });

  it("flags pregnancy bleeding and builds emergency TriageResult with disclaimer", () => {
    const matches = detectRedFlags({
      ...base,
      description: "I am pregnant and having heavy bleeding",
    });
    expect(matches.some((m) => m.id === "pregnancy_emergency")).toBe(true);
    const result = buildEmergencyResult(
      { ...base, description: "I am pregnant and having heavy bleeding" },
      matches
    );
    expect(result.urgency).toBe("emergency");
    expect(result.source).toBe("red-flag-guard");
    expect(result.disclaimer).toBe(MEDICAL_DISCLAIMER);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/red-flags.test.ts`  
Expected: FAIL (`Cannot find module '@/lib/red-flags'`).

- [ ] **Step 3: Implement `src/lib/red-flags.ts`**

Implement rule groups covering: `cardiac_respiratory` (crushing/tight/severe chest pain, chest pain + short of breath, Pidgin `chest dey pain` + `no fit breathe`, Yoruba `àyà ń dùn` / `èémí`, Hausa `kirji` / `numfashi`, Igbo `obi mgbu` / `iku ume`), `severe_bleeding`, `neurological_stroke` (slurred speech, face droop, fainting, seizure/convulsion), `pregnancy_emergency` (pregnant + bleeding/severe abdominal pain/blurred vision), `infant_fever` (`ageGroup === "infant"` + fever chip or hot body), and `self_harm`. Include localized emergency headlines & audio scripts for all 5 languages (`en`, `pcm`, `yo`, `ig`, `ha`) and exact `MEDICAL_DISCLAIMER` verbatim from Global Constraints.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/red-flags.test.ts`  
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add src/lib/red-flags.ts tests/red-flags.test.ts
git commit -m "feat: add deterministic multilingual red-flag safety engine"
```

---

### Task 3: Curated Nigerian Hospitals, Judge Demo Presets & Doctor Summary Formatter

**Files:**
- Create: `src/data/nigeria-hospitals.ts`
- Create: `src/data/demo-presets.ts`
- Create: `src/lib/doctor-card.ts`
- Test: `tests/doctor-card.test.ts`

**Interfaces:**
- Produces in `src/data/nigeria-hospitals.ts`:
  - `NIGERIA_CITIES = ["Lagos", "Abuja", "Port Harcourt", "Ibadan", "Kano"] as const`
  - `CURATED_HOSPITALS: Record<NigeriaCity, ClinicLocation[]>`
  - `haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number`
- Produces in `src/data/demo-presets.ts`:
  - `LANGUAGE_LABELS: Record<LanguageCode, string>`
  - `SYMPTOM_CHIPS: { id: string; labels: Record<LanguageCode, string> }[]`
  - `DEMO_PRESETS: { id: string; badge: string; title: string; subtitle: string; intake: SymptomIntake }[]` (exactly 3 presets)
- Produces in `src/lib/doctor-card.ts`:
  - `formatDoctorSummaryText(result: TriageResult): string`
  - `buildWhatsAppShareUrl(result: TriageResult): string`

- [ ] **Step 1: Write failing tests in `tests/doctor-card.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { formatDoctorSummaryText, buildWhatsAppShareUrl } from "@/lib/doctor-card";
import { CURATED_HOSPITALS, haversineKm } from "@/data/nigeria-hospitals";
import { DEMO_PRESETS } from "@/data/demo-presets";
import type { TriageResult } from "@/types/triage";

const sampleResult: TriageResult = {
  id: "test-1",
  urgency: "clinic",
  language: "pcm",
  headline: "Go clinic within 24–48 hours",
  summary: "Your fever and chills need a malaria test.",
  audioScript: "Please visit a clinic soon for a malaria test.",
  redFlagsToWatch: ["Confusion", "Difficulty breathing"],
  possibleCauses: [{ name: "Malaria", likelihood: "common", note: "Common with fever and chills in Nigeria." }],
  immediateActions: ["Visit a clinic for an RDT malaria test"],
  selfCareTips: ["Drink plenty of water and ORS"],
  doctorSummary: {
    chiefComplaint: "Fever, chills, and body aches",
    onsetAndDuration: "2–3 days",
    ageGroup: "adult",
    severityScore: 7,
    reportedSymptoms: ["Fever", "Chills", "Headache"],
    followupAnswers: [{ question: "Have you had chills?", answer: "Yes, mostly at night" }],
    triageLevel: "clinic",
    redFlagsScreened: "No immediate emergency red flags reported",
    generatedAt: "2026-12-11T14:00:00.000Z",
  },
  disclaimer: "TriageNG provides health guidance only and is not a medical diagnosis. In an emergency, call 112 or 767 immediately.",
  source: "gemini",
};

describe("doctor-card & datasets", () => {
  it("formats clinical English Doctor Summary with triage level and answers", () => {
    const text = formatDoctorSummaryText(sampleResult);
    expect(text).toContain("TRIAGENG DOCTOR-READY SUMMARY");
    expect(text).toContain("VISIT CLINIC (24-48H)");
    expect(text).toContain("Fever, chills, and body aches");
    expect(text).toContain("Yes, mostly at night");
  });

  it("builds a valid WhatsApp share URL", () => {
    const url = buildWhatsAppShareUrl(sampleResult);
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("TRIAGENG DOCTOR-READY SUMMARY");
  });

  it("provides curated hospitals for all 5 Nigerian cities and 3 demo presets", () => {
    expect(Object.keys(CURATED_HOSPITALS)).toEqual(["Lagos", "Abuja", "Port Harcourt", "Ibadan", "Kano"]);
    expect(DEMO_PRESETS).toHaveLength(3);
    expect(haversineKm(6.5244, 3.3792, 6.5244, 3.3792)).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/doctor-card.test.ts`  
Expected: FAIL (missing modules).

- [ ] **Step 3: Implement `src/data/nigeria-hospitals.ts`, `src/data/demo-presets.ts`, and `src/lib/doctor-card.ts`**

Populate `CURATED_HOSPITALS` with 3–4 real major hospitals per city (e.g., LUTH, LASUTH, Reddington in Lagos; National Hospital Abuja, Garki Hospital in Abuja; UPTH in Port Harcourt; UCH Ibadan in Ibadan; AKTH in Kano) with accurate coordinates, addresses, and emergency phone numbers (`112` / `767`). Populate `DEMO_PRESETS` with the 3 spec presets (Pidgin fever/chills, English crushing chest pain, Yoruba mild cold/headache). Implement `formatDoctorSummaryText` and `buildWhatsAppShareUrl`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/doctor-card.test.ts`  
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add src/data/nigeria-hospitals.ts src/data/demo-presets.ts src/lib/doctor-card.ts tests/doctor-card.test.ts
git commit -m "feat: add Nigerian hospital directory, judge demo presets, and doctor summary formatter"
```

---

### Task 4: Gemini Structured Triage Client & Resilient Fallbacks

**Files:**
- Create: `src/lib/gemini.ts`
- Test: `tests/gemini.test.ts`

**Interfaces:**
- Consumes: `SymptomIntake`, `FollowupQuestion`, `FollowupAnswer`, `TriageResult` from `@/types/triage`; `MEDICAL_DISCLAIMER` from `@/lib/red-flags`
- Produces:
  - `generateFollowups(intake: SymptomIntake): Promise<{ questions: FollowupQuestion[]; source: "gemini" | "fallback" }>`
  - `generateTriageAssessment(intake: SymptomIntake, answers: FollowupAnswer[]): Promise<TriageResult>`

- [ ] **Step 1: Write failing tests in `tests/gemini.test.ts`**

Pin Review Focus #3 (missing `GEMINI_API_KEY` must never throw and must return valid structured fallback):
```ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { generateFollowups, generateTriageAssessment } from "@/lib/gemini";
import type { SymptomIntake } from "@/types/triage";

const intake: SymptomIntake = {
  language: "pcm",
  ageGroup: "adult",
  duration: "2-3 days",
  severity: 7,
  selectedChips: ["Fever", "Headache"],
  description: "My body dey hot and I dey shiver for night",
};

describe("gemini fallback behavior", () => {
  const originalKey = process.env.GEMINI_API_KEY;
  beforeEach(() => { delete process.env.GEMINI_API_KEY; });
  afterEach(() => {
    if (originalKey) process.env.GEMINI_API_KEY = originalKey;
  });

  it("returns 2-3 structured fallback follow-up questions when key is absent", async () => {
    const res = await generateFollowups(intake);
    expect(res.source).toBe("fallback");
    expect(res.questions.length).toBeGreaterThanOrEqual(2);
    expect(res.questions.length).toBeLessThanOrEqual(3);
  });

  it("returns a complete clinical fallback TriageResult when key is absent", async () => {
    const res = await generateTriageAssessment(intake, [
      { question: "Are you able to keep fluids down?", answer: "Yes" },
    ]);
    expect(res.source).toBe("fallback");
    expect(["emergency", "clinic", "home"]).toContain(res.urgency);
    expect(res.doctorSummary.chiefComplaint.length).toBeGreaterThan(0);
    expect(res.disclaimer).toContain("112 or 767");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/gemini.test.ts`  
Expected: FAIL (`Cannot find module '@/lib/gemini'`).

- [ ] **Step 3: Implement `src/lib/gemini.ts`**

Use `@google/genai` (`GoogleGenAI`) targeting `gemini-2.5-flash` with `responseMimeType: "application/json"`, a 12-second timeout via `Promise.race`, strict system instructions enforcing Nigeria clinical context, zero prescription dosing, patient-language output for patient fields + clinical English for `doctorSummary`, and clean deterministic fallback generators when `GEMINI_API_KEY` is missing or the API call fails/times out.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/gemini.test.ts`  
Expected: PASS (2/2).

- [ ] **Step 5: Commit**

```bash
git add src/lib/gemini.ts tests/gemini.test.ts
git commit -m "feat: add Gemini structured triage client with deterministic fallbacks"
```

---

### Task 5: API Routes (`/api/triage/followups`, `/api/triage/assess`, `/api/clinics`)

**Files:**
- Create: `src/app/api/triage/followups/route.ts`
- Create: `src/app/api/triage/assess/route.ts`
- Create: `src/app/api/clinics/route.ts`
- Test: `tests/api-routes.test.ts`

**Interfaces:**
- Consumes: `SymptomIntakeSchema`, `AssessRequestSchema`, `detectRedFlags`, `buildEmergencyResult`, `generateFollowups`, `generateTriageAssessment`, `CURATED_HOSPITALS`, `haversineKm`
- Produces:
  - `POST /api/triage/followups` → `{ emergencyResult?: TriageResult; questions: FollowupQuestion[]; source: "red-flag-guard" | "gemini" | "fallback" }`
  - `POST /api/triage/assess` → `TriageResult`
  - `GET /api/clinics?lat=&lng=&city=` → `{ clinics: ClinicLocation[]; source: "overpass" | "curated"; city: string }`

- [ ] **Step 1: Write failing tests in `tests/api-routes.test.ts`**

Pin server-side red-flag defense-in-depth, invalid body 400 handling, and Review Focus #5 (`/api/clinics` fallback when coordinates are omitted/invalid):
```ts
import { describe, it, expect } from "vitest";
import { POST as followupsPost } from "@/app/api/triage/followups/route";
import { POST as assessPost } from "@/app/api/triage/assess/route";
import { GET as clinicsGet } from "@/app/api/clinics/route";

describe("API routes", () => {
  it("POST /api/triage/followups short-circuits red-flag emergencies", async () => {
    const req = new Request("http://localhost/api/triage/followups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: "en",
        ageGroup: "adult",
        duration: "today",
        severity: 9,
        selectedChips: ["Chest Pain"],
        description: "Crushing chest pain and I cannot breathe",
      }),
    });
    const res = await followupsPost(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.source).toBe("red-flag-guard");
    expect(data.emergencyResult.urgency).toBe("emergency");
  });

  it("POST /api/triage/assess returns 400 on invalid payload", async () => {
    const req = new Request("http://localhost/api/triage/assess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const res = await assessPost(req);
    expect(res.status).toBe(400);
  });

  it("GET /api/clinics falls back to curated Nigerian hospitals when coords missing", async () => {
    const req = new Request("http://localhost/api/clinics?city=Abuja");
    const res = await clinicsGet(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.source).toBe("curated");
    expect(data.city).toBe("Abuja");
    expect(data.clinics.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/api-routes.test.ts`  
Expected: FAIL (missing route files).

- [ ] **Step 3: Implement all three API route handlers**

- `followups/route.ts`: Validate with `SymptomIntakeSchema` (400 on error) → run `detectRedFlags` first (return `emergencyResult` immediately if matched) → else call `generateFollowups`.
- `assess/route.ts`: Validate with `AssessRequestSchema` (400 on error) → run `detectRedFlags` first (return `buildEmergencyResult` if matched) → else call `generateTriageAssessment`.
- `clinics/route.ts`: Parse `lat`, `lng`, `city`. If valid finite coordinates are present, query `https://overpass-api.de/api/interpreter` (10km radius for `amenity~"hospital|clinic"`, `AbortSignal.timeout(6000)`), map & sort top 8 by `haversineKm`. On any error, empty result, or missing coords, return `CURATED_HOSPITALS[city]` (`source: "curated"`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/api-routes.test.ts`  
Expected: PASS (3/3).

- [ ] **Step 5: Commit**

```bash
git add src/app/api tests/api-routes.test.ts
git commit -m "feat: add triage followups, assess, and nearby clinics API routes"
```

---

### Task 6: LocalStorage History & Browser Speech Hooks

**Files:**
- Create: `src/lib/storage.ts`
- Create: `src/hooks/useSpeech.ts`
- Test: `tests/storage.test.ts`

**Interfaces:**
- Produces in `src/lib/storage.ts`:
  - `STORAGE_KEY = "triageng_history_v1"`
  - `MAX_SESSIONS = 15`
  - `loadSessions(): SavedSession[]`
  - `saveSession(session: SavedSession): SavedSession[]`
  - `deleteSession(id: string): SavedSession[]`
  - `clearSessions(): void`
- Produces in `src/hooks/useSpeech.ts`:
  - `useSpeech(language: LanguageCode)` returning `{ isListening, isSpeaking, sttSupported, ttsSupported, startListening, stopListening, speak, stopSpeaking }`

- [ ] **Step 1: Write failing tests in `tests/storage.test.ts`**

Pin Review Focus #4 (corrupted JSON recovery + 15-session cap):
```ts
import { describe, it, expect, beforeEach } from "vitest";
import { loadSessions, saveSession, deleteSession, STORAGE_KEY, MAX_SESSIONS } from "@/lib/storage";
import type { SavedSession } from "@/types/triage";

const mockStorage = new Map<string, string>();
Object.defineProperty(globalThis, "window", {
  value: {
    localStorage: {
      getItem: (k: string) => mockStorage.get(k) ?? null,
      setItem: (k: string, v: string) => mockStorage.set(k, v),
      removeItem: (k: string) => mockStorage.delete(k),
    },
  },
  writable: true,
});

const makeSession = (id: string): SavedSession => ({
  id,
  createdAt: new Date().toISOString(),
  intake: { language: "en", ageGroup: "adult", duration: "today", severity: 5, selectedChips: ["Fever"], description: "Fever" },
  result: {} as SavedSession["result"],
});

describe("storage", () => {
  beforeEach(() => mockStorage.clear());

  it("recovers safely from corrupted JSON", () => {
    mockStorage.set(STORAGE_KEY, "{not valid json");
    expect(loadSessions()).toEqual([]);
  });

  it("caps stored sessions at MAX_SESSIONS (15) keeping newest first", () => {
    for (let i = 1; i <= 18; i++) saveSession(makeSession(`s-${i}`));
    const list = loadSessions();
    expect(list).toHaveLength(MAX_SESSIONS);
    expect(list[0].id).toBe("s-18");
    expect(deleteSession("s-18")).toHaveLength(MAX_SESSIONS - 1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/storage.test.ts`  
Expected: FAIL (`Cannot find module '@/lib/storage'`).

- [ ] **Step 3: Implement `src/lib/storage.ts` and `src/hooks/useSpeech.ts`**

In `storage.ts`, guard `typeof window === "undefined"` and wrap `localStorage` access in `try/catch`. In `useSpeech.ts`, wrap `window.SpeechRecognition || window.webkitSpeechRecognition` (using `en-NG` for English/Pidgin and best-effort locales for Yoruba/Igbo/Hausa) and `window.speechSynthesis` cleanly with graceful no-ops when unsupported.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/storage.test.ts`  
Expected: PASS (2/2).

- [ ] **Step 5: Commit**

```bash
git add src/lib/storage.ts src/hooks/useSpeech.ts tests/storage.test.ts
git commit -m "feat: add resilient localStorage history helpers and browser speech hook"
```

---

### Task 7: Intake Flow, Judge Demo Bar & Follow-Up UI Components

**Files:**
- Create: `src/components/Header.tsx`
- Create: `src/components/DemoPresetBar.tsx`
- Create: `src/components/SymptomIntakeForm.tsx`
- Create: `src/components/FollowupStep.tsx`

**Interfaces:**
- Consumes: `LanguageCode`, `SymptomIntake`, `FollowupQuestion`, `FollowupAnswer` from `@/types/triage`; `LANGUAGE_LABELS`, `SYMPTOM_CHIPS`, `DEMO_PRESETS` from `@/data/demo-presets`; `useSpeech` from `@/hooks/useSpeech`
- Produces:
  - `Header({ language, onLanguageChange, historyCount, onOpenHistory })`
  - `DemoPresetBar({ onSelectPreset })`
  - `SymptomIntakeForm({ intake, onChange, onSubmit, isLoading })`
  - `FollowupStep({ language, questions, onBack, onComplete, isLoading })`

- [ ] **Step 1: Build `Header.tsx` and `DemoPresetBar.tsx`**

Implement a calm, light-first sticky header with the TriageNG logo mark, a 5-language pill switcher (`EN`, `Pidgin`, `Yorùbá`, `Igbo`, `Hausa`), and a History button with count badge (all tagged `.no-print`). Implement `DemoPresetBar` displaying the 3 one-click Judge Demo cards (Pidgin Yellow, Instant Red Emergency, Yoruba Green) so judges can launch a realistic scenario in one tap.

- [ ] **Step 2: Build `SymptomIntakeForm.tsx` and `FollowupStep.tsx`**

Implement the Step 1 intake card: Age group selector (`Infant`, `Child`, `Adult`, `Older Adult`), optional Sex selector, Duration pills, interactive Severity slider (1–10 with color cue), localized clickable symptom chips, symptom description textarea with integrated Voice Mic button (showing live listening pulse when active), and primary emerald `"Check My Symptoms"` CTA. Implement `FollowupStep.tsx` rendering 2–3 numbered clarifying questions with clickable quick-answer chips + optional custom input, Back button, and `"Get Triage Result"` CTA.

- [ ] **Step 3: Verify TypeScript compilation**

Run: `npx tsc --noEmit`  
Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/Header.tsx src/components/DemoPresetBar.tsx src/components/SymptomIntakeForm.tsx src/components/FollowupStep.tsx
git commit -m "feat: add header, judge demo presets, symptom intake, and follow-up UI"
```

---

### Task 8: Triage Result Workspace, Doctor Card, Clinic Map & Main Page Wiring

**Files:**
- Create: `src/components/UrgencyBanner.tsx`
- Create: `src/components/DoctorSummaryCard.tsx`
- Create: `src/components/ClinicMap.tsx`
- Create: `src/components/ClinicFinder.tsx`
- Create: `src/components/HistoryDrawer.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: All components from Task 7, `detectRedFlags`, `buildEmergencyResult`, `formatDoctorSummaryText`, `buildWhatsAppShareUrl`, `loadSessions`, `saveSession`, `deleteSession`, `useSpeech`, `NIGERIA_CITIES`
- Produces: Complete end-to-end TriageNG application at `/`

- [ ] **Step 1: Build `UrgencyBanner.tsx` and `DoctorSummaryCard.tsx`**

- `UrgencyBanner.tsx`: High-contrast traffic-light hero card (`#DC2626` / `#D97706` / `#059669`), prominent **"Listen in [Language]"** audio toggle button, 1-tap `tel:112` & `tel:767` buttons when `urgency === "emergency"`, structured sections for Immediate Next Steps, Possible Causes (with likelihood badges), Red Flags to Watch, Self-Care Tips, and the non-dismissible `MEDICAL_DISCLAIMER` footer.
- `DoctorSummaryCard.tsx`: Clean clinical sheet (`.print-card`) always displayed in crisp clinical English with Chief Complaint, Onset/Duration, Age Group, Severity (`X/10`), Reported Symptoms, Follow-Up Q&A, Triage Level, Red-Flag Screening Status, and 3 action buttons: **Share on WhatsApp**, **Copy Summary** (with `"Copied!"` confirmation), and **Print / Save PDF** (`window.print()`).

- [ ] **Step 2: Build `ClinicMap.tsx`, `ClinicFinder.tsx`, and `HistoryDrawer.tsx`**

- `ClinicMap.tsx`: Client-only Leaflet map (`leaflet/dist/leaflet.css`) rendering clinic markers and popups, imported via `next/dynamic(..., { ssr: false })` inside `ClinicFinder.tsx`.
- `ClinicFinder.tsx`: Requests geolocation on user click (or auto-loads curated city selector: Lagos, Abuja, Port Harcourt, Ibadan, Kano), calls `/api/clinics`, displays interactive map + distance-sorted hospital cards with 1-tap Google Maps directions and phone call links.
- `HistoryDrawer.tsx`: Slide-over panel showing saved `localStorage` sessions with urgency badge, timestamp, 1-click reopen, and delete.

- [ ] **Step 3: Wire the full flow in `src/app/page.tsx`**

Connect Intake → synchronous `detectRedFlags` check → `/api/triage/followups` → `FollowupStep` → `/api/triage/assess` → Result Workspace (`UrgencyBanner` + `DoctorSummaryCard` + `ClinicFinder`), auto-saving each completed result to `localStorage`, and wiring the 3 Judge Demo presets (Preset 2 triggers the instant red-flag emergency path; Presets 1 & 3 pre-fill intake and launch straight into follow-ups).

- [ ] **Step 4: Run full test suite & production build check**

Run:
```bash
npx vitest run && npm run build
```
Expected: All Vitest tests PASS and `next build` succeeds with 0 TypeScript or build errors.

- [ ] **Step 5: Commit**

```bash
git add src/components src/app/page.tsx
git commit -m "feat: complete TriageNG result workspace, doctor card, clinic map, and main flow"
```
