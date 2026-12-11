import { describe, it, expect } from "vitest";
import {
  formatDoctorSummaryText,
  buildWhatsAppShareUrl,
} from "@/lib/doctor-card";
import {
  NIGERIA_CITIES,
  CURATED_HOSPITALS,
  haversineKm,
} from "@/data/nigeria-hospitals";
import {
  LANGUAGE_LABELS,
  SYMPTOM_CHIPS,
  DEMO_PRESETS,
  UI_COPY,
} from "@/data/demo-presets";
import { detectRedFlags } from "@/lib/red-flags";
import {
  SymptomIntakeSchema,
  type LanguageCode,
  type TriageResult,
} from "@/types/triage";

const sampleClinicResult: TriageResult = {
  id: "test-1",
  urgency: "clinic",
  language: "pcm",
  headline: "Go clinic within 24–48 hours",
  summary: "Your fever and chills need a malaria test.",
  audioScript: "Please visit a clinic soon for a malaria test.",
  redFlagsToWatch: ["Confusion", "Difficulty breathing"],
  possibleCauses: [
    {
      name: "Malaria",
      likelihood: "common",
      note: "Common with fever and chills in Nigeria.",
    },
  ],
  immediateActions: ["Visit a clinic for an RDT malaria test"],
  selfCareTips: ["Drink plenty of water and ORS"],
  doctorSummary: {
    chiefComplaint: "Fever, chills, and body aches",
    onsetAndDuration: "2–3 days",
    ageGroup: "adult",
    sex: "female",
    severityScore: 7,
    reportedSymptoms: ["Fever", "Chills", "Headache"],
    followupAnswers: [
      { question: "Have you had chills?", answer: "Yes, mostly at night" },
    ],
    triageLevel: "clinic",
    redFlagsScreened: ["No immediate emergency red flags reported"],
    generatedAt: "2026-12-11T14:00:00.000Z",
  },
  disclaimer:
    "TriageNG provides health guidance only and is not a medical diagnosis. In an emergency, call 112 or 767 immediately.",
  source: "gemini",
};

describe("doctor-card formatter", () => {
  it("formats clinical English Doctor Summary with triage level, patient details, and answers", () => {
    const text = formatDoctorSummaryText(sampleClinicResult);
    expect(text).toContain("TRIAGENG DOCTOR-READY SUMMARY");
    expect(text).toContain("VISIT CLINIC (24-48H)");
    expect(text).toContain("Fever, chills, and body aches");
    expect(text).toContain("2–3 days");
    expect(text).toContain("7/10");
    expect(text).toContain("female");
    expect(text).toContain("Fever, Chills, Headache");
    expect(text).toContain("Have you had chills?");
    expect(text).toContain("Yes, mostly at night");
    expect(text).toContain("No immediate emergency red flags reported");
    expect(text).toContain("2026-12-11T14:00:00.000Z");
    expect(text).toContain("not a medical diagnosis");
  });

  it("formats emergency and home urgency labels accurately and handles omitted optional fields", () => {
    const emergencyResult: TriageResult = {
      ...sampleClinicResult,
      urgency: "emergency",
      doctorSummary: {
        ...sampleClinicResult.doctorSummary,
        sex: undefined,
        triageLevel: "emergency",
        followupAnswers: [],
        redFlagsScreened: [
          "Severe chest pain or breathing difficulty [crushing chest pain]",
        ],
      },
    };
    const emergencyText = formatDoctorSummaryText(emergencyResult);
    expect(emergencyText).toContain("EMERGENCY — SEEK CARE NOW");
    expect(emergencyText).toContain("crushing chest pain");
    expect(emergencyText).not.toContain("Sex:");

    const homeResult: TriageResult = {
      ...sampleClinicResult,
      urgency: "home",
      doctorSummary: {
        ...sampleClinicResult.doctorSummary,
        triageLevel: "home",
        followupAnswers: [],
        redFlagsScreened: [],
      },
    };
    const homeText = formatDoctorSummaryText(homeResult);
    expect(homeText).toContain("SAFE HOME CARE");
    expect(homeText).toContain("None reported");
  });

  it("builds a valid WhatsApp share URL encoding the full summary", () => {
    const url = buildWhatsAppShareUrl(sampleClinicResult);
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    const decoded = decodeURIComponent(url.replace("https://wa.me/?text=", ""));
    expect(decoded).toBe(formatDoctorSummaryText(sampleClinicResult));
  });
});

describe("Nigerian curated hospital directory & haversineKm", () => {
  it("provides 3–4 curated hospitals for all 5 Nigerian cities", () => {
    expect([...NIGERIA_CITIES]).toEqual([
      "Lagos",
      "Abuja",
      "Port Harcourt",
      "Ibadan",
      "Kano",
    ]);
    expect(Object.keys(CURATED_HOSPITALS)).toEqual([
      "Lagos",
      "Abuja",
      "Port Harcourt",
      "Ibadan",
      "Kano",
    ]);

    for (const city of NIGERIA_CITIES) {
      const facilities = CURATED_HOSPITALS[city];
      expect(facilities.length).toBeGreaterThanOrEqual(3);
      expect(facilities.length).toBeLessThanOrEqual(4);
      for (const facility of facilities) {
        expect(facility.id.length).toBeGreaterThan(0);
        expect(facility.name.length).toBeGreaterThan(0);
        expect(facility.address.length).toBeGreaterThan(0);
        expect(facility.city).toBe(city);
        expect(facility.lat).toBeGreaterThan(4);
        expect(facility.lat).toBeLessThan(14);
        expect(facility.lng).toBeGreaterThan(2);
        expect(facility.lng).toBeLessThan(15);
        expect(facility.phone).toBeTruthy();
        expect(["hospital", "clinic", "emergency"]).toContain(facility.type);
      }
    }
  });

  it("computes exact 0 distance for identical coordinates and accurate Lagos–Abuja distance", () => {
    expect(haversineKm(6.5244, 3.3792, 6.5244, 3.3792)).toBe(0);
    const lagosToAbuja = haversineKm(6.5244, 3.3792, 9.0765, 7.3986);
    expect(lagosToAbuja).toBeGreaterThan(500);
    expect(lagosToAbuja).toBeLessThan(560);
  });
});

describe("localized copy, symptom chips & judge demo presets", () => {
  const languages: LanguageCode[] = ["en", "pcm", "yo", "ig", "ha"];

  it("exports language labels and localized UI copy for all 5 Nigerian languages", () => {
    for (const lang of languages) {
      expect(LANGUAGE_LABELS[lang]).toBeTruthy();
      const copy = UI_COPY[lang];
      expect(copy.heroTitle.length).toBeGreaterThan(0);
      expect(copy.heroSubtitle.length).toBeGreaterThan(0);
      expect(copy.startButton.length).toBeGreaterThan(0);
      expect(copy.listeningLabel.length).toBeGreaterThan(0);
      expect(copy.voiceButton.length).toBeGreaterThan(0);
      expect(copy.durationLabel.length).toBeGreaterThan(0);
      expect(copy.severityLabel.length).toBeGreaterThan(0);
      expect(copy.symptomsLabel.length).toBeGreaterThan(0);
      expect(copy.descriptionPlaceholder.length).toBeGreaterThan(0);
    }
  });

  it("exports 10–12 clinical symptom chips localized across all 5 languages", () => {
    expect(SYMPTOM_CHIPS.length).toBeGreaterThanOrEqual(10);
    expect(SYMPTOM_CHIPS.length).toBeLessThanOrEqual(12);
    for (const chip of SYMPTOM_CHIPS) {
      expect(chip.id.length).toBeGreaterThan(0);
      expect(chip.canonical.length).toBeGreaterThan(0);
      for (const lang of languages) {
        expect(chip.labels[lang].length).toBeGreaterThan(0);
      }
    }
  });

  it("provides 3 valid Judge Demo presets where only preset 2 triggers red flags", () => {
    expect(DEMO_PRESETS).toHaveLength(3);
    for (const preset of DEMO_PRESETS) {
      expect(SymptomIntakeSchema.safeParse(preset.intake).success).toBe(true);
    }

    const [pidginMalaria, englishCardiac, yorubaCold] = DEMO_PRESETS;
    expect(pidginMalaria.intake.language).toBe("pcm");
    expect(detectRedFlags(pidginMalaria.intake)).toEqual([]);

    expect(englishCardiac.intake.language).toBe("en");
    const cardiacFlags = detectRedFlags(englishCardiac.intake);
    expect(cardiacFlags.length).toBeGreaterThan(0);
    expect(cardiacFlags.some((f) => f.id === "cardiac_respiratory")).toBe(true);

    expect(yorubaCold.intake.language).toBe("yo");
    expect(detectRedFlags(yorubaCold.intake)).toEqual([]);
  });
});
