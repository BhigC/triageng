import { describe, it, expect } from "vitest";
import { SymptomIntakeSchema, AssessRequestSchema } from "@/types/triage";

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

  it("accepts valid intake with chips only and blank description", () => {
    const parsed = SymptomIntakeSchema.safeParse({
      language: "yo",
      ageGroup: "child",
      sex: "female",
      duration: "less than 24 hours",
      severity: 6,
      selectedChips: ["Fever"],
      description: "",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects invalid severity outside 1-10", () => {
    const low = SymptomIntakeSchema.safeParse({
      language: "en",
      ageGroup: "adult",
      duration: "today",
      severity: 0,
      selectedChips: ["Cough"],
      description: "",
    });
    const high = SymptomIntakeSchema.safeParse({
      language: "en",
      ageGroup: "adult",
      duration: "today",
      severity: 11,
      selectedChips: ["Cough"],
      description: "",
    });
    expect(low.success).toBe(false);
    expect(high.success).toBe(false);
  });
});

describe("AssessRequestSchema", () => {
  it("pairs a valid intake with follow-up answers", () => {
    const parsed = AssessRequestSchema.safeParse({
      intake: {
        language: "ig",
        ageGroup: "older_adult",
        duration: "3 days",
        severity: 8,
        selectedChips: ["Chest pain"],
        description: "Pain when breathing",
      },
      answers: [
        {
          question: "Does the pain spread to your arm or jaw?",
          answer: "No",
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});
