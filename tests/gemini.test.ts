import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const { mockGenerateContent, mockConstructor } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn(),
  mockConstructor: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = {
      generateContent: mockGenerateContent,
    };

    constructor(opts: unknown) {
      mockConstructor(opts);
    }
  },
}));

import { generateFollowups, generateTriageAssessment } from "@/lib/gemini";
import { DEMO_PRESETS } from "@/data/demo-presets";
import { MEDICAL_DISCLAIMER } from "@/lib/red-flags";
import type { LanguageCode, SymptomIntake } from "@/types/triage";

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

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    mockGenerateContent.mockReset();
    mockConstructor.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  });

  it("returns 2-3 structured fallback follow-up questions when key is absent", async () => {
    const res = await generateFollowups(intake);
    expect(res.source).toBe("fallback");
    expect(res.questions.length).toBeGreaterThanOrEqual(2);
    expect(res.questions.length).toBeLessThanOrEqual(3);
    for (const q of res.questions) {
      expect(q.id.length).toBeGreaterThan(0);
      expect(q.question.length).toBeGreaterThan(0);
      expect(q.options.length).toBeGreaterThanOrEqual(2);
    }
    expect(mockConstructor).not.toHaveBeenCalled();
  });

  it("returns a complete clinical fallback TriageResult when key is absent", async () => {
    const res = await generateTriageAssessment(intake, [
      { question: "Are you able to keep fluids down?", answer: "Yes" },
    ]);
    expect(res.source).toBe("fallback");
    expect(["emergency", "clinic", "home"]).toContain(res.urgency);
    expect(res.doctorSummary.chiefComplaint.length).toBeGreaterThan(0);
    expect(res.disclaimer).toBe(MEDICAL_DISCLAIMER);
    expect(res.disclaimer).toContain("112 or 767");
    expect(mockConstructor).not.toHaveBeenCalled();
  });

  it("treats blank whitespace GEMINI_API_KEY as missing and uses fallback", async () => {
    process.env.GEMINI_API_KEY = "   ";
    const followups = await generateFollowups(intake);
    const result = await generateTriageAssessment(intake, []);
    expect(followups.source).toBe("fallback");
    expect(result.source).toBe("fallback");
    expect(mockConstructor).not.toHaveBeenCalled();
  });

  it("supports localized fallback follow-ups across all 5 Nigerian languages", async () => {
    const languages: LanguageCode[] = ["en", "pcm", "yo", "ig", "ha"];
    for (const language of languages) {
      const res = await generateFollowups({ ...intake, language });
      expect(res.source).toBe("fallback");
      expect(res.questions.length).toBeGreaterThanOrEqual(2);
      expect(res.questions.length).toBeLessThanOrEqual(3);
      expect(res.questions[0].options.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("routes Preset 1 (Pidgin fever/chills) fallback to 'clinic' with malaria/typhoid guidance", async () => {
    const preset1 = DEMO_PRESETS[0].intake;
    const res = await generateTriageAssessment(preset1, [
      {
        question: "You fit drink water and hold food down without vomiting?",
        answer: "Yes, I fit drink",
      },
    ]);
    expect(res.source).toBe("fallback");
    expect(res.urgency).toBe("clinic");
    expect(res.language).toBe("pcm");
    expect(res.doctorSummary.triageLevel).toBe("clinic");
    expect(
      res.possibleCauses.some((c) => /malaria|typhoid/i.test(c.name + " " + c.note)),
    ).toBe(true);
    expect(
      res.immediateActions.some((a) => /RDT|test|malaria|clinic|hospital/i.test(a)),
    ).toBe(true);
  });

  it("routes Preset 3 (Yorùbá mild cold/headache) fallback to 'home'", async () => {
    const preset3 = DEMO_PRESETS[2].intake;
    const res = await generateTriageAssessment(preset3, [
      {
        question: "Ṣé o lè mu omi dáadáa láì bì?",
        answer: "Bẹ́ẹ̀ ni",
      },
    ]);
    expect(res.source).toBe("fallback");
    expect(res.urgency).toBe("home");
    expect(res.language).toBe("yo");
    expect(res.doctorSummary.triageLevel).toBe("home");
    expect(res.selfCareTips.length).toBeGreaterThanOrEqual(2);
    expect(res.disclaimer).toBe(MEDICAL_DISCLAIMER);
  });

  it("escalates severe fallback cases when severity is critical or fluids cannot be kept down", async () => {
    const severeIntake: SymptomIntake = {
      language: "en",
      ageGroup: "older_adult",
      duration: "3 days",
      severity: 9,
      selectedChips: ["Fever", "Vomiting", "Dizziness"],
      description: "High fever, repeated vomiting, cannot stand without feeling faint",
    };
    const res = await generateTriageAssessment(severeIntake, [
      {
        question: "Are you able to keep fluids down?",
        answer: "No, vomiting everything",
      },
    ]);
    expect(res.source).toBe("fallback");
    expect(["clinic", "emergency"]).toContain(res.urgency);
    expect(res.urgency).toBe("emergency");
  });

  it("escalates Yorùbá severe follow-up answers accurately via normalized matching", async () => {
    const yoSevere: SymptomIntake = {
      language: "yo",
      ageGroup: "adult",
      duration: "2 days",
      severity: 7,
      selectedChips: ["Fever", "Vomiting"],
      description: "Ara mi n gbona mo si n bi",
    };
    const res = await generateTriageAssessment(yoSevere, [
      {
        question: "Ṣé o lè mu omi dáadáa láì bì?",
        answer: "Rárá, mo ń bì gbogbo rẹ̀",
      },
    ]);
    expect(res.source).toBe("fallback");
    expect(res.urgency).toBe("emergency");
  });
});

describe("gemini structured API integration and resilience", () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-api-key";
    mockGenerateContent.mockReset();
    mockConstructor.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  });

  it("parses and validates Gemini follow-up JSON using gemini-2.5-flash", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        questions: [
          {
            id: "q-fluids",
            question: "You fit drink water without throwing up?",
            options: ["Yes, I fit drink", "Small small", "No, I dey vomit am"],
          },
          {
            id: "q-eyes",
            question: "Your eye yellow or your urine dark well-well?",
            options: ["No", "Yes", "Not sure"],
          },
        ],
      }),
    });

    const res = await generateFollowups(intake);
    expect(res.source).toBe("gemini");
    expect(res.questions).toHaveLength(2);
    expect(res.questions[0].id).toBe("q-fluids");
    expect(mockGenerateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-2.5-flash",
        config: expect.objectContaining({
          responseMimeType: "application/json",
        }),
      }),
    );
  });

  it("parses and validates Gemini triage assessment JSON and enforces MEDICAL_DISCLAIMER", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        urgency: "clinic",
        headline: "Go Clinic Within 24 to 48 Hours",
        summary: "Your fever and night chills fit be malaria or another infection.",
        audioScript: "Abeg go nearby clinic within 24 to 48 hours for malaria test.",
        redFlagsToWatch: ["Confusion or fainting", "Non-stop vomiting"],
        possibleCauses: [
          {
            name: "Malaria",
            likelihood: "common",
            note: "Very common cause of fever and night chills; confirm with RDT test.",
          },
        ],
        immediateActions: [
          "Visit a clinic or diagnostic lab for a Malaria RDT test within 24 hours.",
        ],
        selfCareTips: ["Drink plenty clean water or ORS to stay hydrated."],
        doctorSummary: {
          chiefComplaint: "2-3 day history of fever, headache, and nocturnal rigors.",
          onsetAndDuration: "2-3 days",
          reportedSymptoms: ["Fever", "Headache", "Chills / shivering"],
          redFlagsScreened: ["No chest pain, dyspnea, hemorrhage, or altered consciousness reported"],
        },
      }),
    });

    const res = await generateTriageAssessment(intake, [
      { question: "Can you keep fluids down?", answer: "Yes" },
    ]);

    expect(res.source).toBe("gemini");
    expect(res.urgency).toBe("clinic");
    expect(res.language).toBe("pcm");
    expect(res.disclaimer).toBe(MEDICAL_DISCLAIMER);
    expect(res.doctorSummary.triageLevel).toBe("clinic");
    expect(res.doctorSummary.ageGroup).toBe("adult");
    expect(res.doctorSummary.severityScore).toBe(7);
    expect(res.doctorSummary.followupAnswers).toHaveLength(1);
    expect(res.id.length).toBeGreaterThan(0);
  });

  it("falls back cleanly when Gemini returns malformed JSON or fails Zod validation", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: "{ not valid json",
    });
    const followups = await generateFollowups(intake);
    expect(followups.source).toBe("fallback");
    expect(followups.questions.length).toBeGreaterThanOrEqual(2);

    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        urgency: "invalid-tier",
        headline: "",
      }),
    });
    const assessment = await generateTriageAssessment(intake, []);
    expect(assessment.source).toBe("fallback");
    expect(assessment.disclaimer).toBe(MEDICAL_DISCLAIMER);
  });

  it("falls back cleanly when Gemini throws an API error", async () => {
    mockGenerateContent.mockRejectedValueOnce(new Error("Network error 503"));
    const followups = await generateFollowups(intake);
    expect(followups.source).toBe("fallback");

    mockGenerateContent.mockRejectedValueOnce(new Error("Rate limit 429"));
    const assessment = await generateTriageAssessment(intake, []);
    expect(assessment.source).toBe("fallback");
  });

  it("enforces the 12-second timeout and falls back cleanly when Gemini hangs", async () => {
    vi.useFakeTimers();
    mockGenerateContent.mockImplementation(
      () => new Promise(() => {}),
    );

    const promise = generateTriageAssessment(intake, []);
    await vi.advanceTimersByTimeAsync(12_500);
    const res = await promise;

    expect(res.source).toBe("fallback");
    expect(["emergency", "clinic", "home"]).toContain(res.urgency);
    expect(res.disclaimer).toBe(MEDICAL_DISCLAIMER);
  });
});
