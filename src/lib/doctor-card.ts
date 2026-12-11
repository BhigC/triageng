import type { AgeGroup, TriageResult, UrgencyLevel } from "@/types/triage";

const URGENCY_LABELS: Record<UrgencyLevel, string> = {
  emergency: "EMERGENCY — SEEK CARE NOW",
  clinic: "VISIT CLINIC (24-48H)",
  home: "SAFE HOME CARE",
};

const AGE_GROUP_LABELS: Record<AgeGroup, string> = {
  infant: "Infant (< 1 year)",
  child: "Child (1–17 years)",
  adult: "Adult (18–64 years)",
  older_adult: "Older Adult (65+ years)",
};

/**
 * Formats a TriageResult into a crisp clinical-English handoff note suitable
 * for copying, printing, or sharing with a Nigerian clinician or pharmacist.
 */
export function formatDoctorSummaryText(result: TriageResult): string {
  const { doctorSummary } = result;
  const urgencyLabel =
    URGENCY_LABELS[doctorSummary.triageLevel] ??
    URGENCY_LABELS[result.urgency];
  const ageLabel =
    AGE_GROUP_LABELS[doctorSummary.ageGroup] ?? doctorSummary.ageGroup;

  const lines: string[] = [
    "TRIAGENG DOCTOR-READY SUMMARY",
    "=============================",
    `Urgency Level: ${urgencyLabel}`,
    `Chief Complaint: ${doctorSummary.chiefComplaint}`,
    `Onset & Duration: ${doctorSummary.onsetAndDuration}`,
    `Age Group: ${ageLabel}`,
  ];

  if (doctorSummary.sex) {
    lines.push(`Sex: ${doctorSummary.sex}`);
  }

  lines.push(`Severity Score: ${doctorSummary.severityScore}/10`);
  lines.push(
    `Reported Symptoms: ${
      doctorSummary.reportedSymptoms.length > 0
        ? doctorSummary.reportedSymptoms.join(", ")
        : "None specified"
    }`,
  );

  lines.push("Follow-Up Q&A:");
  if (doctorSummary.followupAnswers.length > 0) {
    for (const item of doctorSummary.followupAnswers) {
      lines.push(`  - Q: ${item.question}`);
      lines.push(`    A: ${item.answer}`);
    }
  } else {
    lines.push("  - None recorded");
  }

  lines.push(
    `Red-Flag Screening: ${
      doctorSummary.redFlagsScreened.length > 0
        ? doctorSummary.redFlagsScreened.join("; ")
        : "None reported"
    }`,
  );
  lines.push(`Generated At: ${doctorSummary.generatedAt}`);
  lines.push(`Disclaimer: ${result.disclaimer}`);

  return lines.join("\n");
}

/**
 * Builds a WhatsApp deep-link URL pre-filled with the clinical-English
 * Doctor-Ready Summary for quick sharing with a doctor or family member.
 */
export function buildWhatsAppShareUrl(result: TriageResult): string {
  const text = formatDoctorSummaryText(result);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
