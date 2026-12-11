import { describe, it, expect } from "vitest";
import {
  detectRedFlags,
  buildEmergencyResult,
  MEDICAL_DISCLAIMER,
} from "@/lib/red-flags";
import type { LanguageCode, SymptomIntake } from "@/types/triage";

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

  it("does not falsely flag mild heavy chest congestion", () => {
    const matches = detectRedFlags({
      ...base,
      description: "mild heavy chest congestion",
      severity: 3,
    });
    expect(matches).toEqual([]);
  });

  it("does not falsely flag Nigerian English 'pass out watery stool'", () => {
    const matches = detectRedFlags({
      ...base,
      language: "pcm",
      description: "I dey pass out watery stool since morning",
      severity: 5,
    });
    expect(matches.some((m) => m.id === "neurological_stroke")).toBe(false);
    expect(matches).toEqual([]);
  });

  it("does not falsely flag pregnancy blood test", () => {
    const matches = detectRedFlags({
      ...base,
      description: "I am pregnant and came for a blood test",
      severity: 2,
    });
    expect(matches.some((m) => m.id === "pregnancy_emergency")).toBe(false);
    expect(matches).toEqual([]);
  });

  it("does not falsely flag mild headache or common cold symptoms", () => {
    const matches = detectRedFlags({
      ...base,
      description: "light cough, blocked nose, and mild sore throat since yesterday",
      selectedChips: ["Cough", "Sore throat"],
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

  it("flags infant with fever via chip only", () => {
    const matches = detectRedFlags({
      ...base,
      ageGroup: "infant",
      selectedChips: ["Fever"],
      description: "",
    });
    expect(matches.some((m) => m.id === "infant_fever")).toBe(true);
  });

  it("flags infant with hot body in Nigerian languages without Fever chip", () => {
    const pidginMatches = detectRedFlags({
      ...base,
      language: "pcm",
      ageGroup: "infant",
      description: "pikin body dey hot since morning",
    });
    const yorubaMatches = detectRedFlags({
      ...base,
      language: "yo",
      ageGroup: "infant",
      description: "ara ọmọ ń gbóná gan",
    });
    const igboMatches = detectRedFlags({
      ...base,
      language: "ig",
      ageGroup: "infant",
      description: "ahu nwa na-ekpo oku",
    });
    const hausaMatches = detectRedFlags({
      ...base,
      language: "ha",
      ageGroup: "infant",
      description: "jikin jariri yana da zazzaɓi",
    });
    expect(pidginMatches.some((m) => m.id === "infant_fever")).toBe(true);
    expect(yorubaMatches.some((m) => m.id === "infant_fever")).toBe(true);
    expect(igboMatches.some((m) => m.id === "infant_fever")).toBe(true);
    expect(hausaMatches.some((m) => m.id === "infant_fever")).toBe(true);
  });

  it("does not flag adult with Fever chip alone as infant_fever", () => {
    const matches = detectRedFlags({
      ...base,
      ageGroup: "adult",
      selectedChips: ["Fever"],
      description: "mild fever and body ache",
    });
    expect(matches.some((m) => m.id === "infant_fever")).toBe(false);
    expect(matches).toEqual([]);
  });

  it("flags pregnancy bleeding and builds emergency TriageResult with disclaimer", () => {
    const intake: SymptomIntake = {
      ...base,
      description: "I am pregnant and having heavy bleeding",
    };
    const matches = detectRedFlags(intake);
    expect(matches.some((m) => m.id === "pregnancy_emergency")).toBe(true);
    const result = buildEmergencyResult(intake, matches);
    expect(result.urgency).toBe("emergency");
    expect(result.source).toBe("red-flag-guard");
    expect(result.disclaimer).toBe(MEDICAL_DISCLAIMER);
  });

  it("catches cardiac_respiratory across English, Yoruba, Igbo, and Hausa", () => {
    const cases: Array<{ language: LanguageCode; description: string; chips?: string[] }> = [
      {
        language: "en",
        description: "crushing chest pain and shortness of breath",
      },
      {
        language: "yo",
        description: "àyà ń dùn mi gan, mi ò lè mí dáadáa",
      },
      {
        language: "ig",
        description: "obi mgbu siri ike, iku ume na-esiri m ike",
      },
      {
        language: "ha",
        description: "kirji na yana ciwo sosai, ba zan iya numfashi ba",
      },
      {
        language: "en",
        chips: ["Chest pain", "Difficulty breathing"],
        description: "",
      },
    ];

    for (const c of cases) {
      const matches = detectRedFlags({
        ...base,
        language: c.language,
        selectedChips: c.chips ?? [],
        description: c.description,
      });
      expect(matches.some((m) => m.id === "cardiac_respiratory")).toBe(true);
    }
  });

  it("catches severe_bleeding across languages", () => {
    const cases: Array<{ language: LanguageCode; description: string }> = [
      { language: "en", description: "coughing up blood and bleeding won't stop" },
      { language: "pcm", description: "blood dey comot plenty, e no wan stop" },
      { language: "yo", description: "èjè ń dà púpọ̀, kò dáwọ́ dúró" },
      { language: "ig", description: "obara na-agba nke ukwuu, o naghi akwusi" },
      { language: "ha", description: "jini yana zuba da yawa ya ki tsayawa" },
    ];

    for (const c of cases) {
      const matches = detectRedFlags({
        ...base,
        language: c.language,
        description: c.description,
      });
      expect(matches.some((m) => m.id === "severe_bleeding")).toBe(true);
    }
  });

  it("catches neurological_stroke across languages", () => {
    const cases: Array<{ language: LanguageCode; description: string }> = [
      { language: "en", description: "sudden slurred speech and face droop" },
      { language: "en", description: "my brother just had a seizure and fainted" },
      { language: "pcm", description: "im mouth bend one side and e dey convulse" },
      { language: "yo", description: "ó dákú lójijì, ènìyàn rẹ̀ kò lè sọ̀rọ̀" },
      { language: "ig", description: "o dara mba, ihu ya gbagoro, o na-ama jijiji" },
      { language: "ha", description: "ya suma kwatsam kuma bakinsa ya karkace" },
    ];

    for (const c of cases) {
      const matches = detectRedFlags({
        ...base,
        language: c.language,
        description: c.description,
      });
      expect(matches.some((m) => m.id === "neurological_stroke")).toBe(true);
    }
  });

  it("catches pregnancy_emergency with abdominal pain or blurred vision", () => {
    const cases: Array<{ language: LanguageCode; description: string }> = [
      { language: "en", description: "pregnant 7 months with blurred vision and severe headache" },
      { language: "pcm", description: "I get belle and my belle dey pain me bad with blood" },
      { language: "yo", description: "oyun wà ní ara mi, inú ń dùn mí púpọ̀ pẹ̀lú èjè" },
      { language: "ig", description: "adi m ime, afo na-egbu m mgbu na obara na-agba" },
      { language: "ha", description: "ina da ciki, ciki na yana ciwo sosai da jini" },
    ];

    for (const c of cases) {
      const matches = detectRedFlags({
        ...base,
        language: c.language,
        description: c.description,
      });
      expect(matches.some((m) => m.id === "pregnancy_emergency")).toBe(true);
    }
  });

  it("normalizes Hausa hooked letters (ɓ, ɗ, ƙ, ƴ, 'y) across emergency categories", () => {
    const chest = detectRedFlags({
      ...base,
      language: "ha",
      description: "ciwon ƙirji da kasa numfashi",
    });
    const bleeding = detectRedFlags({
      ...base,
      language: "ha",
      description: "jini ya ƙi tsayawa",
    });
    const seizure = detectRedFlags({
      ...base,
      language: "ha",
      description: "yana da farfaɗiya",
    });
    expect(chest.some((m) => m.id === "cardiac_respiratory")).toBe(true);
    expect(bleeding.some((m) => m.id === "severe_bleeding")).toBe(true);
    expect(seizure.some((m) => m.id === "neurological_stroke")).toBe(true);
  });

  it("catches self_harm across languages", () => {
    const cases: Array<{ language: LanguageCode; description: string }> = [
      { language: "en", description: "I want to kill myself tonight" },
      { language: "pcm", description: "I wan end my life, I don tire" },
      { language: "yo", description: "mo fẹ́ pa ara mi" },
      { language: "ig", description: "achoro m igbu onwe m" },
      { language: "ha", description: "ina son kashe kaina" },
    ];

    for (const c of cases) {
      const matches = detectRedFlags({
        ...base,
        language: c.language,
        description: c.description,
      });
      expect(matches.some((m) => m.id === "self_harm")).toBe(true);
    }
  });
});

describe("buildEmergencyResult", () => {
  it("uses exact required MEDICAL_DISCLAIMER", () => {
    expect(MEDICAL_DISCLAIMER).toBe(
      "TriageNG provides health guidance only and is not a medical diagnosis. In an emergency, call 112 or 767 immediately."
    );
  });

  it("populates localized UI fields and clinical-English doctorSummary for all 5 languages", () => {
    const languages: LanguageCode[] = ["en", "pcm", "yo", "ig", "ha"];

    for (const language of languages) {
      const intake: SymptomIntake = {
        ...base,
        language,
        sex: "female",
        selectedChips: ["Chest pain"],
        description: "crushing chest pain and difficulty breathing",
      };
      const matches = detectRedFlags(intake);
      const result = buildEmergencyResult(intake, matches);

      expect(result.id).toBeTruthy();
      expect(result.urgency).toBe("emergency");
      expect(result.language).toBe(language);
      expect(result.source).toBe("red-flag-guard");
      expect(result.disclaimer).toBe(MEDICAL_DISCLAIMER);

      expect(result.headline.trim().length).toBeGreaterThan(0);
      expect(result.summary.trim().length).toBeGreaterThan(0);
      expect(result.audioScript.trim().length).toBeGreaterThan(0);
      expect(result.immediateActions.length).toBeGreaterThan(0);
      expect(result.redFlagsToWatch.length).toBeGreaterThan(0);
      expect(result.possibleCauses.length).toBeGreaterThan(0);
      expect(result.selfCareTips.length).toBeGreaterThan(0);

      // Clinical-English doctorSummary assertions
      expect(result.doctorSummary.triageLevel).toBe("emergency");
      expect(result.doctorSummary.ageGroup).toBe("adult");
      expect(result.doctorSummary.sex).toBe("female");
      expect(result.doctorSummary.severityScore).toBe(6);
      expect(result.doctorSummary.onsetAndDuration).toBe("today");
      expect(result.doctorSummary.chiefComplaint.length).toBeGreaterThan(0);
      expect(result.doctorSummary.reportedSymptoms).toContain("Chest pain");
      expect(result.doctorSummary.redFlagsScreened.length).toBeGreaterThan(0);
      expect(result.doctorSummary.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

      // Ensure no prescription dosages appear
      const combinedText = [
        result.headline,
        result.summary,
        result.audioScript,
        ...result.immediateActions,
        ...result.redFlagsToWatch,
        ...result.selfCareTips,
      ].join(" ");
      expect(combinedText).not.toMatch(/\b\d+\s*(mg|ml|mcg|iu|tablets?)\b/i);
    }
  });

  it("uses crisis-specific redFlagsToWatch and selfCareTips when self_harm is the only match", () => {
    const intake: SymptomIntake = {
      ...base,
      language: "en",
      description: "I want to kill myself tonight",
    };
    const matches = detectRedFlags(intake);
    const result = buildEmergencyResult(intake, matches);

    const combinedGuidance = [
      ...result.redFlagsToWatch,
      ...result.selfCareTips,
    ].join(" ");
    expect(combinedGuidance).not.toMatch(/painkillers|bleeding|herbal mixtures/i);
    expect(combinedGuidance).toMatch(/trusted|isolated|harm/i);
  });
});
