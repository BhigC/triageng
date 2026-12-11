import { z } from "zod";

/** Supported triage interaction languages for Nigeria. */
export type LanguageCode = "en" | "pcm" | "yo" | "ig" | "ha";

/** Clinical urgency routing buckets. */
export type UrgencyLevel = "emergency" | "clinic" | "home";

/** Patient age bracket used for clinical risk stratification. */
export type AgeGroup = "infant" | "child" | "adult" | "older_adult";

/** Optional patient sex selection for symptom context. */
export type SexOption = "female" | "male" | "prefer_not_to_say";

export const LanguageCodeSchema = z.enum(["en", "pcm", "yo", "ig", "ha"]);
export const UrgencyLevelSchema = z.enum(["emergency", "clinic", "home"]);
export const AgeGroupSchema = z.enum([
  "infant",
  "child",
  "adult",
  "older_adult",
]);
export const SexOptionSchema = z.enum(["female", "male", "prefer_not_to_say"]);

/** Structured symptom intake submitted by the patient or caregiver. */
export interface SymptomIntake {
  language: LanguageCode;
  ageGroup: AgeGroup;
  sex?: SexOption;
  duration: string;
  severity: number;
  selectedChips: string[];
  description: string;
}

/** Adaptive clarifying question presented after initial intake. */
export interface FollowupQuestion {
  id: string;
  question: string;
  options: string[];
}

/** Patient's answer to a follow-up clarifying question. */
export interface FollowupAnswer {
  question: string;
  answer: string;
}

/** Possible cause listed as non-diagnostic clinical context. */
export interface PossibleCause {
  name: string;
  likelihood: "common" | "possible" | "less-likely";
  note: string;
}

/** Structured clinical handoff summary for a doctor, nurse, or pharmacy. */
export interface DoctorSummary {
  chiefComplaint: string;
  onsetAndDuration: string;
  ageGroup: AgeGroup;
  sex?: SexOption;
  severityScore: number;
  reportedSymptoms: string[];
  followupAnswers: FollowupAnswer[];
  triageLevel: UrgencyLevel;
  redFlagsScreened: string[];
  generatedAt: string;
}

/** Full triage assessment returned by red-flag guard, Gemini, or fallback. */
export interface TriageResult {
  id: string;
  urgency: UrgencyLevel;
  language: LanguageCode;
  headline: string;
  summary: string;
  audioScript: string;
  redFlagsToWatch: string[];
  possibleCauses: PossibleCause[];
  immediateActions: string[];
  selfCareTips: string[];
  doctorSummary: DoctorSummary;
  disclaimer: string;
  source: "red-flag-guard" | "gemini" | "fallback";
}

/** Verified Nigerian health facility or emergency center location. */
export interface ClinicLocation {
  id: string;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  phone?: string;
  distanceKm?: number;
  type: "hospital" | "clinic" | "emergency";
}

/** LocalStorage-persisted triage session record. */
export interface SavedSession {
  id: string;
  createdAt: string;
  intake: SymptomIntake;
  result: TriageResult;
}

/** Zod validator for symptom intake requiring at least one chip or text description. */
export const SymptomIntakeSchema = z
  .object({
    language: LanguageCodeSchema,
    ageGroup: AgeGroupSchema,
    sex: SexOptionSchema.optional(),
    duration: z.string().trim().min(1, "Duration is required"),
    severity: z.number().int().min(1).max(10),
    selectedChips: z.array(z.string().trim().min(1)),
    description: z.string(),
  })
  .refine(
    (data) =>
      data.selectedChips.length > 0 || data.description.trim().length > 0,
    {
      message: "Please select at least one symptom or describe how you feel.",
      path: ["description"],
    },
  );

export const FollowupAnswerSchema = z.object({
  question: z.string().trim().min(1),
  answer: z.string().trim().min(1),
});

/** Zod validator for final triage assessment requests. */
export const AssessRequestSchema = z.object({
  intake: SymptomIntakeSchema,
  answers: z.array(FollowupAnswerSchema).default([]),
});
