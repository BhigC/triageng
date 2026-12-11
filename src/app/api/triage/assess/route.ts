import { generateTriageAssessment } from "@/lib/gemini";
import { buildEmergencyResult, detectRedFlags } from "@/lib/red-flags";
import { AssessRequestSchema } from "@/types/triage";

export const maxDuration = 30;

/**
 * POST /api/triage/assess
 * Validates intake + follow-up answers, enforces server-side red-flag defense-in-depth,
 * and returns a structured, localized TriageResult.
 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = AssessRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Invalid triage assessment payload.",
      },
      { status: 400 },
    );
  }

  const { intake, answers } = parsed.data;
  const combinedDescription = [
    intake.description,
    ...answers.map((a) => a.answer),
  ]
    .filter(Boolean)
    .join(" ");

  const matches = detectRedFlags({
    ...intake,
    description: combinedDescription,
  });
  if (matches.length > 0) {
    const emergencyResult = buildEmergencyResult(intake, matches);
    if (answers.length > 0) {
      emergencyResult.doctorSummary = {
        ...emergencyResult.doctorSummary,
        followupAnswers: answers,
      };
    }
    return Response.json(emergencyResult, {
      status: 200,
    });
  }

  const result = await generateTriageAssessment(intake, answers);
  return Response.json(result, { status: 200 });
}
