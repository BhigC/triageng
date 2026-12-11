import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { LanguageCodeSchema, type LanguageCode } from "@/types/triage";

export const maxDuration = 30;

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.8-flash",
] as const;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: "English",
  pcm: "Nigerian Pidgin",
  yo: "Yorùbá",
  ig: "Igbo",
  ha: "Hausa",
};

const TranscriptSchema = z.object({
  transcript: z.string().trim(),
});

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function normalizeMimeType(rawType: string): string {
  const base = rawType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (
    base === "audio/webm" ||
    base === "audio/mp4" ||
    base === "audio/ogg" ||
    base === "audio/wav" ||
    base === "audio/mpeg" ||
    base === "audio/aac"
  ) {
    return base;
  }
  return "audio/webm";
}

/**
 * POST /api/triage/transcribe
 * Transcribes spoken Nigerian health symptoms (English, Pidgin, Yorùbá, Igbo, Hausa)
 * from browser MediaRecorder audio via Gemini 2.5 Flash multimodal input.
 */
export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      { error: "Server voice transcription is not configured." },
      { status: 503 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { error: "Expected multipart form data with an audio file." },
      { status: 400 },
    );
  }

  const audioEntry = formData.get("audio");
  if (!(audioEntry instanceof Blob) || audioEntry.size === 0) {
    return Response.json(
      { error: "No audio recording was received." },
      { status: 400 },
    );
  }

  if (audioEntry.size > MAX_AUDIO_BYTES) {
    return Response.json(
      { error: "Audio clip is too large. Please keep recordings under 30 seconds." },
      { status: 413 },
    );
  }

  const langEntry = formData.get("language");
  const parsedLang = LanguageCodeSchema.safeParse(
    typeof langEntry === "string" ? langEntry : "en",
  );
  const language: LanguageCode = parsedLang.success ? parsedLang.data : "en";

  try {
    const arrayBuffer = await audioEntry.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString("base64");
    const mimeType = normalizeMimeType(audioEntry.type);

    const ai = new GoogleGenAI({ apiKey });
    let rawText: string | undefined;
    let lastErr: unknown;

    for (const model of GEMINI_MODELS) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                mimeType,
                data: base64Audio,
              },
            },
            {
              text: [
                `Transcribe this patient's spoken health symptoms faithfully in ${LANGUAGE_NAMES[language]} (or the exact Nigerian language spoken, including Nigerian Pidgin, Yorùbá, Igbo, Hausa, or English).`,
                `Do not add commentary, diagnoses, or extra words. If there is only silence or unintelligible noise, return {"transcript": ""}.`,
                `Return ONLY valid JSON: {"transcript": "..."}`,
              ].join("\n"),
            },
          ],
          config: {
            responseMimeType: "application/json",
            temperature: 0,
          },
        });
        rawText = response.text;
        break;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err ?? "");
        if (!/(?:503|429|404|UNAVAILABLE|NOT_FOUND|high demand)/i.test(msg)) {
          throw err;
        }
      }
    }

    if (rawText === undefined && lastErr) {
      throw lastErr;
    }
    if (!rawText) {
      return Response.json({ transcript: "" }, { status: 200 });
    }

    const parsed = TranscriptSchema.parse(JSON.parse(stripJsonFences(rawText)));
    return Response.json({ transcript: parsed.transcript }, { status: 200 });
  } catch (err) {
    if (process.env.NODE_ENV !== "test") {
      console.error(
        "[TriageNG Gemini transcribe error]",
        err instanceof Error ? err.message : "unknown error",
      );
    }
    return Response.json(
      { error: "Could not transcribe audio right now. Please try again or type your symptoms." },
      { status: 502 },
    );
  }
}
