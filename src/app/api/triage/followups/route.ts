import { generateFollowups } from "@/lib/gemini";
import { buildEmergencyResult, detectRedFlags } from "@/lib/red-flags";
import { SymptomIntakeSchema } from "@/types/triage";

export const maxDuration = 30;

/**
 * POST /api/triage/followups
 * Validates symptom intake, short-circuits immediately on deterministic emergency red flags,
 * and otherwise returns 2-3 localized clarifying follow-up questions.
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

  const parsed = SymptomIntakeSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid symptom intake payload.",
      },
      { status: 400 },
    );
  }

  const matches = detectRedFlags(parsed.data);
  if (matches.length > 0) {
    return Response.json(
      {
        emergencyResult: buildEmergencyResult(parsed.data, matches),
        questions: [],
        source: "red-flag-guard",
      },
      { status: 200 },
    );
  }

  const { questions, source } = await generateFollowups(parsed.data);
  return Response.json({ questions, source }, { status: 200 });
}
