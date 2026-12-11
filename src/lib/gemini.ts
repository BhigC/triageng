import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { MEDICAL_DISCLAIMER } from "@/lib/red-flags";
import type {
  FollowupAnswer,
  FollowupQuestion,
  LanguageCode,
  PossibleCause,
  SymptomIntake,
  TriageResult,
  UrgencyLevel,
} from "@/types/triage";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.8-flash",
] as const;
const GEMINI_TIMEOUT_MS = 12_000;

function isRetriableModelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /(?:503|429|404|UNAVAILABLE|NOT_FOUND|RESOURCE_EXHAUSTED|high demand|overloaded)/i.test(
    msg,
  );
}

async function generateJsonWithCascade(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction: string;
    temperature: number;
  },
): Promise<string> {
  return withTimeout(async (abortSignal) => {
    let lastError: unknown;
    for (let i = 0; i < GEMINI_MODELS.length; i += 1) {
      const model = GEMINI_MODELS[i];
      try {
        const response = await ai.models.generateContent({
          model,
          contents: params.contents,
          config: {
            systemInstruction: params.systemInstruction,
            responseMimeType: "application/json",
            temperature: params.temperature,
            abortSignal,
          },
        });
        const rawText = response?.text;
        if (rawText) {
          return rawText;
        }
        lastError = new Error(`Empty Gemini response from ${model}`);
      } catch (err) {
        lastError = err;
        if (abortSignal.aborted || !isRetriableModelError(err)) {
          throw err;
        }
      }
    }
    throw lastError ?? new Error("All Gemini models failed");
  }, GEMINI_TIMEOUT_MS);
}

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: "English",
  pcm: "Nigerian Pidgin",
  yo: "Yorùbá",
  ig: "Igbo",
  ha: "Hausa",
};

const FollowupQuestionSchema = z.object({
  id: z.string().trim().min(1),
  question: z.string().trim().min(1),
  options: z.array(z.string().trim().min(1)).min(2).max(5),
});

const FollowupsOutputSchema = z.object({
  questions: z.array(FollowupQuestionSchema).min(2).max(3),
});

const PossibleCauseSchema = z.object({
  name: z.string().trim().min(1),
  likelihood: z.enum(["common", "possible", "less-likely"]),
  note: z.string().trim().min(1),
});

const GeminiAssessmentOutputSchema = z.object({
  urgency: z.enum(["emergency", "clinic", "home"]),
  headline: z.string().trim().min(1),
  summary: z.string().trim().min(1),
  audioScript: z.string().trim().min(1),
  redFlagsToWatch: z.array(z.string().trim().min(1)).min(1),
  possibleCauses: z.array(PossibleCauseSchema).min(1),
  immediateActions: z.array(z.string().trim().min(1)).min(1),
  selfCareTips: z.array(z.string().trim().min(1)).min(1),
  doctorSummary: z.object({
    chiefComplaint: z.string().trim().min(1),
    onsetAndDuration: z.string().trim().min(1),
    reportedSymptoms: z.array(z.string().trim().min(1)).min(1),
    redFlagsScreened: z.array(z.string().trim().min(1)).min(1),
  }),
});

type SymptomCluster = "febrile" | "respiratory" | "gi" | "general";

function createResultId(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `triage-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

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

async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(new Error(`Gemini request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  const opPromise = operation(controller.signal);
  opPromise.catch(() => {});

  try {
    return await Promise.race([opPromise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

function buildSystemInstruction(language: LanguageCode): string {
  const langLabel = LANGUAGE_NAMES[language];
  return [
    "You are TriageNG, a careful, empathetic Nigeria-aware clinical triage nurse.",
    "Clinical context: consider conditions common in Nigeria (such as malaria, typhoid/enteric fever, viral upper respiratory infections, pneumonia, gastroenteritis/dehydration, hypertension complications, and maternal/pediatric danger signs).",
    "Safety rules:",
    "1. NEVER prescribe specific prescription drug dosages (no mg, tablet counts, or antimalarial/antibiotic regimens).",
    "2. NEVER give a definitive diagnosis; frame causes as possibilities and recommend diagnostic confirmation (such as a Malaria RDT or clinician evaluation) when appropriate.",
    `3. Write ALL patient-facing text (follow-up questions/options, headline, summary, audioScript, redFlagsToWatch, possibleCauses, immediateActions, selfCareTips) in natural, respectful ${langLabel} (language code: ${language}).`,
    "4. ALWAYS write doctorSummary (chiefComplaint, onsetAndDuration, reportedSymptoms, redFlagsScreened) in crisp, concise clinical English regardless of the patient's language.",
    "5. Output ONLY valid JSON matching the requested schema.",
  ].join("\n");
}

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[’‘`ʼ]/g, "'")
    .replace(/ɓ/g, "b")
    .replace(/ɗ/g, "d")
    .replace(/ƙ/g, "k")
    .replace(/ƴ/g, "y")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function inferSymptomCluster(intake: SymptomIntake): SymptomCluster {
  const combined = normalizeForMatch(
    [...intake.selectedChips, intake.description].join(" "),
  );
  const withoutNegatedFever = combined.replace(
    /\b(?:no|without|not)\s+(?:any\s+)?(?:high\s+)?(?:fever|hot body|chills|shiver\w*|iba|ahu oku|zazzabi)\b/g,
    " ",
  );

  if (
    /\b(fever|hot body|chills|shiver\w*|iba|ahu oku|zazzabi|malaria|rigor\w*)\b/.test(
      withoutNegatedFever,
    )
  ) {
    return "febrile";
  }

  if (
    /\b(vomit\w*|diarrh(?:ea|oea)|running belle|watery stool|stomach|belle|afo|ciki|amai|gudawa|eebi|igbe)\b/.test(
      combined,
    )
  ) {
    return "gi";
  }

  if (
    /\b(cough\w*|cold|catarrh|sore throat|blocked nose|runny nose|imu|iko|ukwara|tari|headache|ori)\b/.test(
      combined,
    )
  ) {
    return "respiratory";
  }

  return "general";
}

interface FallbackQuestionTemplate {
  id: string;
  question: Record<LanguageCode, string>;
  options: Record<LanguageCode, string[]>;
}

const QUESTION_TEMPLATES: Record<SymptomCluster, FallbackQuestionTemplate[]> = {
  febrile: [
    {
      id: "q-hydration",
      question: {
        en: "Are you able to drink water and keep fluids down without vomiting?",
        pcm: "You fit drink water and hold food down without vomiting?",
        yo: "Ṣé o lè mu omi dáadáa láì bì?",
        ig: "Ị nwere ike ịṅụ mmiri ma debe nri n'afọ n'agbọghị agbọ?",
        ha: "Za ka iya shan ruwa kuma abinci ya zauna ba tare da amai ba?",
      },
      options: {
        en: ["Yes, keeping fluids down", "Drinking only a little", "No, vomiting everything"],
        pcm: ["Yes, I fit drink", "Small small only", "No, I dey vomit everything"],
        yo: ["Bẹ́ẹ̀ ni, mo lè mu", "Díẹ̀ díẹ̀ ni", "Rárá, mo ń bì gbogbo rẹ̀"],
        ig: ["Ee, ana m aṅụ nke ọma", "Naanị ntakịrị", "Mba, ana m agbọ agbọ"],
        ha: ["Eh, ina iya sha", "Kaɗan kaɗan kawai", "A'a, ina amai sosai"],
      },
    },
    {
      id: "q-malaria-rdt",
      question: {
        en: "Have you done a malaria test (RDT) or taken any fever medicine already?",
        pcm: "You don do malaria test or take any fever medicine since e start?",
        yo: "Ṣé o ti ṣe àyẹ̀wò ibà tàbí o ti lo oògùn kankan?",
        ig: "Ị meeela nyocha iba (malaria test) ma ọ bụ ṅụọ ọgwụ ọ bụla?",
        ha: "Ka yi gwajin zazzabin cizon sauro (malaria) ko ka sha wani magani?",
      },
      options: {
        en: ["No test or medicine yet", "Took pain reliever only", "Started malaria medicine"],
        pcm: ["I never test or take medicine", "Only paracetamol I take", "I don start malaria medicine"],
        yo: ["Mi ò tíì ṣe àyẹ̀wò tàbí lo oògùn", "Oògùn ìrora nìkan ni mo lò", "Mo ti bẹ̀rẹ̀ oògùn ibà"],
        ig: ["Emebeghị m nyocha ma ọ bụ ọgwụ", "Naanị ọgwụ mgbu ka m ṅụrụ", "Amalitela m ọgwụ iba"],
        ha: ["Ban yi gwaji ko shan magani ba", "Maganin ciwo kawai na sha", "Na fara maganin malaria"],
      },
    },
    {
      id: "q-danger-signs",
      question: {
        en: "Have you noticed extreme weakness, yellow eyes, or confusion?",
        pcm: "Your eye don yellow, body weak well-well, or head dey scatter?",
        yo: "Ṣé ara rẹ rẹ̀ lọ́pọ̀lọpọ̀, ojú rẹ pọ́n, tàbí orí ń dàrú?",
        ig: "Àhụ́ ọ̀ dị gị njọ nke ukwuu, anya gị na-acha odo odo, ma ọ bụ isi na-agbagwoju gị?",
        ha: "Shin kana jin tsananin kasala, idanu sun yi rawaya, ko rudewa?",
      },
      options: {
        en: ["No, none of these", "Feeling very weak", "Yes, noticeable confusion or yellow eyes"],
        pcm: ["No, none of dem", "Body weak well-well", "Yes, eye yellow or head dey scatter"],
        yo: ["Rárá, kò sí", "Ara mi rẹ̀ púpọ̀", "Bẹ́ẹ̀ ni, ó hàn gbangba"],
        ig: ["Mba, ọ dịghị", "Ahụ adịghị ike nke ukwuu", "Ee, ọ na-egosi"],
        ha: ["A'a, babu ko ɗaya", "Ina jin kasala sosai", "Eh, ina ganin haka"],
      },
    },
  ],
  respiratory: [
    {
      id: "q-breathing",
      question: {
        en: "Are you breathing comfortably at rest, or feeling short of breath?",
        pcm: "Your breathing dey normal when you sit down, or e dey hard?",
        yo: "Ṣé èémí rẹ̀ rọrùn nígbà tí o bá jókòó, tàbí ó ń ṣòro?",
        ig: "Iku ume gị ọ̀ dị mfe mgbe ị nọdụrụ ala, ka ọ na-esiri gị ike?",
        ha: "Numfashinka yana tafiya daidai idan ka zauna, ko yana da wahala?",
      },
      options: {
        en: ["Breathing normally", "Slightly blocked nose only", "Short of breath at rest"],
        pcm: ["Breathing dey normal", "Only nose dey block", "Breathing dey hard even when I sit"],
        yo: ["Èémí mi rọrùn", "Imú mi dí díẹ̀ nìkan", "Èémí ń ṣòro nígbà ìsinmi"],
        ig: ["Ana m eku ume nke ọma", "Naanị imi mechiri emechi", "Iku ume na-esiri m ike"],
        ha: ["Numfashi yana daidai", "Hanci kawai ya toshe", "Numfashi yana wahala ko a zaune"],
      },
    },
    {
      id: "q-hydration-mild",
      question: {
        en: "Are you able to drink fluids and rest comfortably?",
        pcm: "You fit drink water well and sleep/rest small?",
        yo: "Ṣé o lè mu omi dáadáa kí o sì sinmi?",
        ig: "Ị nwere ike ịṅụ mmiri nke ọma ma zuo ike?",
        ha: "Za ka iya shan ruwa sosai kuma ka huta?",
      },
      options: {
        en: ["Yes, drinking and resting fine", "Appetite is low", "No, unable to keep fluids down"],
        pcm: ["Yes, I dey drink well", "Mouth bitter, I no hungry", "No, I no fit hold water"],
        yo: ["Bẹ́ẹ̀ ni, mo ń mu omi dáadáa", "Mi ò fi bẹ́ẹ̀ fẹ́ jẹun", "Rárá, mi ò lè mu omi dúró"],
        ig: ["Ee, ana m aṅụ mmiri nke ọma", "Agụụ anaghị agụ m", "Mba, enweghị m ike idebe mmiri"],
        ha: ["Eh, ina shan ruwa sosai", "Ba na jin yunwa sosai", "A'a, ruwa ba ya zama"],
      },
    },
  ],
  gi: [
    {
      id: "q-gi-fluids",
      question: {
        en: "Can you keep water or ORS down without vomiting?",
        pcm: "You fit drink water or ORS without vomiting am out?",
        yo: "Ṣé o lè mu omi tàbí ORS láì bì?",
        ig: "Ị nwere ike ịṅụ mmiri ma ọ bụ ORS n'agbọghị agbọ?",
        ha: "Za ka iya shan ruwa ko maganin ORS ba tare da amai ba?",
      },
      options: {
        en: ["Yes, keeping fluids down", "Small sips only", "No, vomiting everything"],
        pcm: ["Yes, e dey stay", "Small sip only", "No, everything dey comot"],
        yo: ["Bẹ́ẹ̀ ni, ó ń dúró", "Díẹ̀ díẹ̀ nìkan", "Rárá, gbogbo rẹ̀ ń bì jade"],
        ig: ["Ee, ọ na-anọ n'afọ", "Naanị obere obere", "Mba, ihe niile na-apụta"],
        ha: ["Eh, yana zama", "Kaɗan kaɗan kawai", "A'a, komai yana dawowa"],
      },
    },
    {
      id: "q-gi-stool",
      question: {
        en: "Have you noticed blood in your stool, black stool, or high fever?",
        pcm: "Blood dey your shit, e black well-well, or hot body join am?",
        yo: "Ṣé ẹ̀jẹ̀ wà nínú ìgbẹ́ rẹ, tàbí ibà líle wà?",
        ig: "Ọ̀ dị ọbara n'ime nsị gị, ma ọ bụ ahụ ọkụ siri ike?",
        ha: "Shin akwai jini a cikin bayan gida, ko zazzaɓi mai zafi?",
      },
      options: {
        en: ["No blood or high fever", "Mild fever only", "Yes, blood or severe pain"],
        pcm: ["No blood, no strong fever", "Small hot body dey", "Yes, blood or strong pain"],
        yo: ["Rárá, kò sí ẹ̀jẹ̀", "Ibà díẹ̀ nìkan", "Bẹ́ẹ̀ ni, ẹ̀jẹ̀ tàbí ìrora líle wà"],
        ig: ["Mba, ọbara adịghị", "Ahụ ọkụ ntakịrị", "Ee, ọbara ma ọ bụ oke mgbu"],
        ha: ["A'a, babu jini", "Zazzaɓi kaɗan kawai", "Eh, akwai jini ko tsananin ciwo"],
      },
    },
  ],
  general: [
    {
      id: "q-gen-trend",
      question: {
        en: "Are your symptoms getting worse, staying the same, or improving?",
        pcm: "Di sickness dey worse, dey same place, or dey better?",
        yo: "Ṣé àìsàn náà ń pọ̀ sí i, ó wà ní ipò kan náà, tàbí ó ń dín kù?",
        ig: "Mgbaàmà gị ọ̀ na-akawanye njọ, nọ otu ebe, ka ọ na-akawanye mma?",
        ha: "Alamun suna ƙara tsanani, suna nan yadda suke, ko suna raguwa?",
      },
      options: {
        en: ["Getting worse", "About the same", "Slowly improving"],
        pcm: ["E dey worse", "E still dey same", "E dey better small-small"],
        yo: ["Ó ń pọ̀ sí i", "Ó wà bákan náà", "Ó ń dín kù díẹ̀díẹ̀"],
        ig: ["Ọ na-akawanye njọ", "Ọ dị otu ahụ", "Ọ na-akawanye mma nwayọọ"],
        ha: ["Yana ƙara tsanani", "Yana nan yadda yake", "Yana sauƙi kaɗan"],
      },
    },
    {
      id: "q-gen-fluids",
      question: {
        en: "Are you able to eat, drink water, and walk around normally?",
        pcm: "You fit chop, drink water, and waka normal?",
        yo: "Ṣé o lè jẹun, mu omi, kí o sì rìn dáadáa?",
        ig: "Ị nwere ike iri nri, ịṅụ mmiri, ma na-agagharị nke ọma?",
        ha: "Za ka iya cin abinci, shan ruwa, da tafiya kamar yadda aka saba?",
      },
      options: {
        en: ["Yes, able to manage", "Struggling a bit", "No, too weak or dizzy"],
        pcm: ["Yes, I fit manage", "E hard small", "No, body weak or eye dey turn"],
        yo: ["Bẹ́ẹ̀ ni, mo lè ṣe é", "Ó ṣòro díẹ̀", "Rárá, ara rẹ̀ jù"],
        ig: ["Ee, ana m eme ya", "Ọ na-esiri ike ntakịrị", "Mba, ahụ adịghị ike"],
        ha: ["Eh, ina iyawa", "Yana da ɗan wahala", "A'a, kasala ko jiri sun yi yawa"],
      },
    },
  ],
};

function buildFallbackFollowups(intake: SymptomIntake): FollowupQuestion[] {
  const cluster = inferSymptomCluster(intake);
  const templates = QUESTION_TEMPLATES[cluster];
  const lang = intake.language;

  return templates.slice(0, 3).map((tpl) => ({
    id: tpl.id,
    question: tpl.question[lang] ?? tpl.question.en,
    options: tpl.options[lang] ?? tpl.options.en,
  }));
}

const SEVERE_ANSWER_PATTERNS: RegExp[] = [
  // Unable to keep fluids down / persistent vomiting
  /\b(no,?\s*(i dey )?vomit\w*|everything dey comot|cannot keep|unable to keep|no fit hold water)\b/,
  /\b(rara,\s*(mo n bi|gbogbo re n bi|mi o le mu omi duro)|mba,\s*(ana m agbo|enweghi m ike idebe mmiri|ihe niile na-aputa)|a'a,\s*(ina amai|ruwa ba ya zama|komai yana dawowa))\b/,
  // Breathing distress at rest
  /\b(short of breath|breathing dey hard|eemi n soro|iku ume na-esiri m ike|numfashi yana wahala)\b/,
  // Affirmative blood in stool or severe pain (never bare negated "blood"/"obara")
  /\b(yes,?\s*blood|blood or (?:strong|severe) pain|blood in (?:stool|vomit|urine)|eje tabi irora|obara ma o bu|akwai jini)\b/,
  // Neurological / yellow eyes / severe weakness
  /\b(eye yellow|head dey scatter|confusion|too weak|body weak or eye dey turn)\b/,
  /\b(bee ni,\s*o han gbangba|ee,\s*o na-egosi|eh,\s*ina ganin haka)\b/,
  /\b(rara,\s*ara re ju|mba,\s*ahu adighi ike|a'a,\s*kasala ko jiri)\b/,
  /\bgiri\b/,
];

function hasSevereEscalationAnswer(answers: FollowupAnswer[]): boolean {
  return answers.some((item) => {
    const normalized = normalizeForMatch(item.answer);
    return SEVERE_ANSWER_PATTERNS.some((pattern) => pattern.test(normalized));
  });
}

function determineFallbackUrgency(
  intake: SymptomIntake,
  answers: FollowupAnswer[],
  cluster: SymptomCluster,
): UrgencyLevel {
  const severeAnswer = hasSevereEscalationAnswer(answers);

  if (severeAnswer && (intake.severity >= 7 || intake.ageGroup !== "adult")) {
    return "emergency";
  }

  if (intake.severity >= 9) {
    return "emergency";
  }

  const prolonged = /\b(3|4|5|6|7|weeks?|months?|long|many days)\b/i.test(
    intake.duration,
  );

  if (
    severeAnswer ||
    intake.severity >= 5 ||
    cluster === "febrile" ||
    prolonged ||
    (intake.ageGroup === "infant" && intake.severity >= 4) ||
    (intake.ageGroup === "older_adult" && intake.severity >= 5)
  ) {
    return "clinic";
  }

  return "home";
}

interface LocalizedTierCopy {
  headline: string;
  summary: string;
  audioScript: string;
  redFlagsToWatch: string[];
  immediateActions: string[];
  selfCareTips: string[];
  causesByCluster: Record<SymptomCluster, PossibleCause[]>;
}

const FALLBACK_COPY: Record<
  UrgencyLevel,
  Record<LanguageCode, LocalizedTierCopy>
> = {
  emergency: {
    en: {
      headline: "Seek Urgent Medical Evaluation Today",
      summary:
        "Your symptom severity and warning signs mean you should be evaluated at a hospital emergency unit right away rather than waiting at home.",
      audioScript:
        "Your symptoms need urgent hospital attention right now. Please go to the nearest hospital emergency unit immediately, or call 112 or 767, and ask someone you trust to accompany you.",
      redFlagsToWatch: [
        "Worsening dizziness, fainting, or confusion",
        "Inability to keep fluids down for more than 12 hours",
        "Trouble breathing, chest pain, or heavy bleeding",
      ],
      immediateActions: [
        "Go to the nearest hospital emergency department right away or call 112 or 767.",
        "Have a family member or neighbour accompany you — do not drive yourself.",
        "Bring any medications you have already taken so the doctor can review them.",
      ],
      selfCareTips: [
        "Rest quietly while arranging urgent transport to the hospital.",
        "Take small sips of water or ORS only if you are awake and not choking.",
        "Avoid unprescribed medications or herbal mixtures before clinical assessment.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Severe malaria or systemic bacterial infection",
            likelihood: "possible",
            note: "High fever with inability to keep fluids down or severe weakness requires urgent hospital testing and IV assessment.",
          },
          {
            name: "Severe dehydration or enteric fever",
            likelihood: "possible",
            note: "Prompt blood work and hospital rehydration prevent dangerous complications.",
          },
        ],
        respiratory: [
          {
            name: "Acute lower respiratory infection or severe asthma flare",
            likelihood: "possible",
            note: "Breathing distress or high severity needs immediate oxygen and chest evaluation.",
          },
        ],
        gi: [
          {
            name: "Severe gastroenteritis with dehydration",
            likelihood: "possible",
            note: "Persistent vomiting or bloody stool can rapidly deplete fluids and electrolytes.",
          },
        ],
        general: [
          {
            name: "Acute systemic illness requiring urgent stabilization",
            likelihood: "possible",
            note: "Severe symptoms need prompt in-person clinician assessment.",
          },
        ],
      },
    },
    pcm: {
      headline: "Go Emergency Hospital Sharp-Sharp Today",
      summary:
        "How your body dey strong reach and di danger sign wey show mean say you need urgent hospital check right now.",
      audioScript:
        "Dis symptom need urgent hospital check right now. Abeg go nearest hospital emergency unit immediately, or call 112 or 767, and make somebody follow you go.",
      redFlagsToWatch: [
        "Eye dey turn more, fainting, or head dey scatter",
        "Person no fit hold water at all for body",
        "Breathing dey hard or chest pain join am",
      ],
      immediateActions: [
        "Go nearest hospital emergency unit right now or call 112 or 767.",
        "Make family member or neighbour carry you — no drive yourself.",
        "Carry any medicine pack wey you don take show doctor.",
      ],
      selfCareTips: [
        "Rest gently while una dey arrange fast transport go hospital.",
        "Sip water or ORS small-small only if person dey alert and no dey vomit non-stop.",
        "No mix strong agbo or unprescribed drugs before doctor check you.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Serious malaria or strong infection",
            likelihood: "possible",
            note: "High hot body with non-stop vomiting or plenty weakness need urgent hospital test and drip check.",
          },
        ],
        respiratory: [
          {
            name: "Serious chest or breathing infection",
            likelihood: "possible",
            note: "Hard breathing need urgent hospital check right away.",
          },
        ],
        gi: [
          {
            name: "Serious running belle or dehydration",
            likelihood: "possible",
            note: "When water no dey stay for body, hospital drip and test dey very important.",
          },
        ],
        general: [
          {
            name: "Serious acute sickness wey need urgent doctor",
            likelihood: "possible",
            note: "High severity symptoms need emergency doctor review today.",
          },
        ],
      },
    },
    yo: {
      headline: "Lọ sí Ilé-Ìwòsàn Pàjáwìrì Lónìí Lẹ́sẹ̀kẹsẹ̀",
      summary:
        "Bí àìsàn rẹ ṣe le tó àti àwọn àmì ewu tó hàn fi hàn pé o nílò àyẹ̀wò pàjáwìrì ní ilé-ìwòsàn báyìí.",
      audioScript:
        "Àìsàn yìí nílò àyẹ̀wò pàjáwìrì ní ilé-ìwòsàn lẹ́sẹ̀kẹsẹ̀. Jọ̀wọ́ lọ sí ilé-ìwòsàn tó sún mọ́ ọ báyìí tàbí pe 112 tàbí 767.",
      redFlagsToWatch: [
        "Òòyì líle, dídákú, tàbí ìdàrú ọpọlọ",
        "Àìlè mu omi dúró rárá",
        "Ìṣòro mímí tàbí ìrora àyà",
      ],
      immediateActions: [
        "Lọ sí ẹ̀ka pàjáwìrì ilé-ìwòsàn tó sún mọ́ ọ báyìí tàbí pe 112 tàbí 767.",
        "Jẹ́ kí mọ̀lẹ́bí tàbí aládùúgbò bá ọ lọ.",
        "Mú gbogbo oògùn tí o ti lò lọ sí ilé-ìwòsàn.",
      ],
      selfCareTips: [
        "Simi jẹ́ẹ́jẹ́ẹ́ nígbà tí ẹ ń lọ sí ilé-ìwòsàn.",
        "Mu omi tàbí ORS díẹ̀díẹ̀ tí kò bá sí èébì líle.",
        "Má ṣe lo àgbo tàbí oògùn tí dókítà kò kọ.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Ibà líle tàbí àkóràn ara tó pọ̀",
            likelihood: "possible",
            note: "Ibà gíga pẹ̀lú èébì tàbí àárẹ̀ líle nílò àyẹ̀wò ilé-ìwòsàn lẹ́sẹ̀kẹsẹ̀.",
          },
        ],
        respiratory: [
          {
            name: "Àkóràn àyà tàbí ìṣòro èémí",
            likelihood: "possible",
            note: "Ìṣòro mímí nílò ìtọ́jú ilé-ìwòsàn lẹ́sẹ̀kẹsẹ̀.",
          },
        ],
        gi: [
          {
            name: "Gbígbẹ omi ara látàrí èébì tàbí ìgbẹ́ gbuuru",
            likelihood: "possible",
            note: "Ilé-ìwòsàn lè fún ọ ní omi ìtọ́jú kíákíá.",
          },
        ],
        general: [
          {
            name: "Àìsàn tó nílò àyẹ̀wò kíákíá",
            likelihood: "possible",
            note: "Àìsàn líle yẹ kí dókítà yẹ̀ ẹ́ wò lẹ́sẹ̀kẹsẹ̀.",
          },
        ],
      },
    },
    ig: {
      headline: "Gaa Ụlọ Ọgwụ Mberede Taa Ozugbo",
      summary:
        "Otú mgbaàmà gị siri sie ike na ihe ịdọ aka ná ntị pụtara na ị kwesịrị ịga ngalaba mberede ụlọ ọgwụ ozugbo.",
      audioScript:
        "Mgbaàmà gị chọrọ nyocha ngwa ngwa n'ụlọ ọgwụ ugbu a. Biko gaa ụlọ ọgwụ kacha nso ma ọ bụ kpọọ 112 ma ọ bụ 767.",
      redFlagsToWatch: [
        "Isi ọgbaghara siri ike ma ọ bụ ịda mba",
        "Enweghị ike idebe mmiri n'afọ",
        "Nsogbu iku ume ma ọ bụ mgbu obi",
      ],
      immediateActions: [
        "Gaa ngalaba mberede ụlọ ọgwụ kacha nso ugbu a ma ọ bụ kpọọ 112 ma ọ bụ 767.",
        "Gwa onye ezinụlọ ka o soro gị gaa.",
        "Were ọgwụ ọ bụla ị ṅụrụla gaa gosi dọkịta.",
      ],
      selfCareTips: [
        "Zuo ike nwayọọ ka unu na-aga ụlọ ọgwụ.",
        "Ṅụọ mmiri ma ọ bụ ORS obere obere ma ọ bụrụ na ị naghị agbọ agbọ ugbu a.",
        "Aṅụla ọgwụ dọkịta edeghị tupu e nyochaa gị.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Iba siri ike ma ọ bụ ọrịa ọbara",
            likelihood: "possible",
            note: "Ahụ ọkụ siri ike na adịghị ike chọrọ nyocha ụlọ ọgwụ ozugbo.",
          },
        ],
        respiratory: [
          {
            name: "Ọrịa obi na iku ume dị egwu",
            likelihood: "possible",
            note: "Nsogbu iku ume chọrọ nlekọta dọkịta ozugbo.",
          },
        ],
        gi: [
          {
            name: "Ọnọdụ ụkọ mmiri n'ahụ site n'agbọ na afọ ọsịsa",
            likelihood: "possible",
            note: "Nyocha na mmiri ụlọ ọgwụ dị mkpa ozugbo.",
          },
        ],
        general: [
          {
            name: "Ọrịa dị ngwa chọrọ nyocha dọkịta",
            likelihood: "possible",
            note: "Mgbaàmà siri ike chọrọ nyocha ụlọ ọgwụ taa.",
          },
        ],
      },
    },
    ha: {
      headline: "Je Sashin Gaggawa na Asibiti Yau Nan Take",
      summary:
        "Tsananin alamun da kake ji suna nuna kana buƙatar ganin likita a sashin gaggawa na asibiti nan take.",
      audioScript:
        "Wadannan alamun suna buƙatar kulawar gaggawa a asibiti yanzu. Don Allah ka je asibiti mafi kusa nan take ko ka kira 112 ko 767.",
      redFlagsToWatch: [
        "Tsananin jiri, suma, ko rudewa",
        "Kasa riƙe ruwa a ciki saboda amai",
        "Wahalar numfashi ko ciwon ƙirji",
      ],
      immediateActions: [
        "Je sashin gaggawa na asibiti mafi kusa yanzu ko kira 112 ko 767.",
        "Nemi ɗan uwa ko aboki ya raka ka — kada ka tuƙa mota da kanka.",
        "Ɗauki duk maganin da ka sha domin nunawa likita.",
      ],
      selfCareTips: [
        "Huta a hankali yayin da kake shirin zuwa asibiti.",
        "Sha ruwa ko ORS kaɗan-kaɗan idan ba ka yin amai yanzu.",
        "Kada ka sha wani magani ba tare da shawarar likita ba.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Zazzabin malaria mai tsanani ko wata cuta",
            likelihood: "possible",
            note: "Zazzaɓi mai zafi tare da amai ko kasala yana buƙatar gwaji da kulawar asibiti nan take.",
          },
        ],
        respiratory: [
          {
            name: "Matsalar huhu ko numfashi mai tsanani",
            likelihood: "possible",
            note: "Wahalar numfashi tana buƙatar ganin likita nan take.",
          },
        ],
        gi: [
          {
            name: "Rashin ruwa a jiki saboda amai ko gudawa",
            likelihood: "possible",
            note: "Asibiti zai iya yin gwaji da ƙarin ruwa cikin gaggawa.",
          },
        ],
        general: [
          {
            name: "Rashin lafiya mai tsanani da ke buƙatar likita",
            likelihood: "possible",
            note: "Alamomi masu tsanani suna buƙatar dubawar gaggawa yau.",
          },
        ],
      },
    },
  },
  clinic: {
    en: {
      headline: "Visit a Clinic Within 24–48 Hours",
      summary:
        "Your symptoms should be checked by a clinician or diagnostic lab within 24–48 hours so the real cause can be confirmed with proper testing rather than guessing.",
      audioScript:
        "Please visit a clinic or hospital within 24 to 48 hours for a proper checkup and laboratory test such as a Malaria RDT. Stay well hydrated, avoid taking unconfirmed antibiotics, and go to emergency care immediately if danger signs appear.",
      redFlagsToWatch: [
        "Confusion, severe drowsiness, fainting, or convulsions",
        "Repeated vomiting or inability to keep water/ORS down",
        "Difficulty breathing, chest pain, yellow eyes, or symptoms worsening rapidly",
      ],
      immediateActions: [
        "Visit a primary health clinic or hospital within 24–48 hours for a Malaria RDT and clinician review.",
        "Ask for diagnostic confirmation (Malaria RDT, blood test, or typhoid evaluation) before starting prescription medicines.",
        "Seek emergency care right away if you develop confusion, persistent vomiting, or trouble breathing.",
      ],
      selfCareTips: [
        "Drink plenty of clean water, Oral Rehydration Salts (ORS), or light fluids throughout the day.",
        "Rest in a cool, ventilated room and wear light clothing if your body feels hot.",
        "Avoid mixing herbal concoctions or unprescribed antibiotics without a confirmed test.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Malaria (requires RDT or microscopy confirmation)",
            likelihood: "common",
            note: "Fever, chills, and headache are classic malaria symptoms in Nigeria; confirm with a Malaria RDT test before treatment.",
          },
          {
            name: "Typhoid / enteric fever or viral febrile illness",
            likelihood: "possible",
            note: "Persistent fever over several days can also be viral or bacterial and needs clinical evaluation.",
          },
        ],
        respiratory: [
          {
            name: "Lower respiratory infection or bacterial bronchitis",
            likelihood: "possible",
            note: "Moderate or persistent cough and fever should be listened to by a clinician.",
          },
          {
            name: "Viral upper respiratory tract infection",
            likelihood: "common",
            note: "Commonly causes cough, headache, and body aches; a clinic check rules out chest infection.",
          },
        ],
        gi: [
          {
            name: "Acute gastroenteritis or food/water-borne infection",
            likelihood: "common",
            note: "Needs hydration support and clinician evaluation if fever or persistent diarrhea is present.",
          },
          {
            name: "Enteric fever (typhoid) or malaria-associated GI symptoms",
            likelihood: "possible",
            note: "Stomach pain and fever together warrant lab testing at a clinic.",
          },
        ],
        general: [
          {
            name: "Moderate systemic or infectious illness",
            likelihood: "possible",
            note: "Symptoms at this severity or duration benefit from an in-person clinical exam within 24–48 hours.",
          },
        ],
      },
    },
    pcm: {
      headline: "Visit Clinic Within 24 to 48 Hours",
      summary:
        "Di fever and body signs wey you get need doctor check and proper test inside 24 to 48 hours make dem know whether na malaria, typhoid, or another infection.",
      audioScript:
        "Abeg go nearby clinic or hospital within 24 to 48 hours make dem do Malaria RDT test and check your body well. Drink plenty clean water or ORS, no just swallow random strong drugs without test, and rush go hospital immediately if you start to vomit non-stop or feel faint.",
      redFlagsToWatch: [
        "Head dey scatter, eye dey turn, or person dey faint",
        "Non-stop vomiting or you no fit hold water/ORS for belle",
        "Breathing dey hard, chest pain, or eye yellow well-well",
      ],
      immediateActions: [
        "Visit nearby clinic or diagnostic lab within 24–48 hours for Malaria RDT test and doctor review.",
        "Confirm wetin dey do you with test first before you start any strong malaria or typhoid medicine.",
        "Go emergency hospital sharp-sharp if vomiting no stop, breathing hard, or person dey confuse.",
      ],
      selfCareTips: [
        "Drink plenty clean water, ORS, or light pap/tea so water no go finish for body.",
        "Rest well for airy room and wear light cloth when body dey hot.",
        "No mix random agbo or buy antibiotics without test and doctor advice.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Malaria (need RDT test to confirm)",
            likelihood: "common",
            note: "Hot body, night shivering, and headache dey very common for malaria; do Malaria RDT test at clinic or pharmacy.",
          },
          {
            name: "Typhoid fever or viral fever",
            likelihood: "possible",
            note: "Fever wey last 2–3 days fit also be typhoid or viral infection — doctor test go clear doubt.",
          },
        ],
        respiratory: [
          {
            name: "Chest infection or strong cold",
            likelihood: "possible",
            note: "Cough and body weakness wey strong need doctor make e listen to your chest.",
          },
        ],
        gi: [
          {
            name: "Stomach infection (gastroenteritis)",
            likelihood: "common",
            note: "Running belle and belle pain need ORS and clinic check to stop dehydration.",
          },
          {
            name: "Typhoid or malaria wey affect belle",
            likelihood: "possible",
            note: "Clinic test go help confirm di real cause.",
          },
        ],
        general: [
          {
            name: "Infection wey need clinic check",
            likelihood: "possible",
            note: "Because e strong reach dis level, make doctor examine you within 24–48 hours.",
          },
        ],
      },
    },
    yo: {
      headline: "Lọ sí Ilé-Ìwòsàn Láàárín Wákàtí 24–48",
      summary:
        "Àwọn àmì àìsàn rẹ nílò àyẹ̀wò dókítà àti àyẹ̀wò ẹ̀jẹ̀ (bí i Malaria RDT) láàárín wákàtí 24–48 láti mọ ohun tó ń fà á gan-an.",
      audioScript:
        "Jọ̀wọ́ lọ sí ilé-ìwòsàn láàárín wákàtí mẹ́rìnlélógún sí méjìdínláàádọ́ta fún àyẹ̀wò ibà àti ìmọ̀ràn dókítà. Mu omi púpọ̀, má sì lo oògùn líle láì ṣe àyẹ̀wò.",
      redFlagsToWatch: [
        "Ìdàrú ọpọlọ, oorun àṣejù, tàbí dídákú",
        "Èébì leralera tàbí àìlè mu omi dúró",
        "Ìṣòro mímí, ìrora àyà, tàbí ojú pípọ́n",
      ],
      immediateActions: [
        "Lọ sí ilé-ìwòsàn tàbí yàrá àyẹ̀wò láàárín wákàtí 24–48 fún àyẹ̀wò ibà (Malaria RDT).",
        "Ṣe àyẹ̀wò dájú kí o tó bẹ̀rẹ̀ oògùn ibà tàbí oògùn kòkòrò.",
        "Wá ìtọ́jú pàjáwìrì lẹ́sẹ̀kẹsẹ̀ bí àmì ewu bá hàn.",
      ],
      selfCareTips: [
        "Mu omi mímọ́ tàbí ORS dáadáa kí ara má ba à gbẹ.",
        "Simi ní ibi tí afẹ́fẹ́ ti ń fẹ́ dáadáa.",
        "Yẹra fún mímu àgbo tàbí oògùn tí kò ní ìtọ́kasí dókítà.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Ibà (Malaria — nílò àyẹ̀wò RDT)",
            likelihood: "common",
            note: "Ara gbígbóná, òtútù, àti orí fífọ́ sábà máa ń jẹ́ ibà; ṣe àyẹ̀wò láti jẹ́rìí sí i.",
          },
          {
            name: "Ibà jẹ̀dọ̀jẹ̀dọ̀ / Typhoid tàbí àkóràn ara",
            likelihood: "possible",
            note: "Ibà tó pẹ́ ju ọjọ́ méjì lọ nílò àyẹ̀wò ilé-ìwòsàn.",
          },
        ],
        respiratory: [
          {
            name: "Àkóràn àyà tàbí ikọ́ líle",
            likelihood: "possible",
            note: "Ikọ́ líle tàbí àárẹ̀ nílò kí dókítà gbọ́ àyà rẹ.",
          },
        ],
        gi: [
          {
            name: "Àkóràn inú tàbí ìgbẹ́ gbuuru",
            likelihood: "common",
            note: "Mu ORS kí o sì lọ rí dókítà fún àyẹ̀wò.",
          },
        ],
        general: [
          {
            name: "Àìsàn tó nílò àyẹ̀wò dókítà",
            likelihood: "possible",
            note: "Àyẹ̀wò láàárín wákàtí 24–48 yóò ran ọ́ lọ́wọ́ láti gba ìtọ́jú tó tọ́.",
          },
        ],
      },
    },
    ig: {
      headline: "Gaa Ụlọ Ọgwụ N'ime Awa 24–48",
      summary:
        "Mgbaàmà gị chọrọ ka dọkịta nyochaa gị ma mee nyocha ọbara (dịka Malaria RDT) n'ime awa 24–48 iji chọpụta ezigbo ihe kpatara ya.",
      audioScript:
        "Biko gaa ụlọ ọgwụ dị nso n'ime awa iri abụọ na anọ ruo iri anọ na asatọ maka nyocha iba na ndụmọdụ dọkịta. Ṅụọ mmiri nke ọma ma zere ịṅụ ọgwụ n'enweghị nyocha.",
      redFlagsToWatch: [
        "Isi mgbagwoju anya, oke ụra, ma ọ bụ ịda mba",
        "Agbọ ugboro ugboro ma ọ bụ enweghị ike idebe mmiri",
        "Nsogbu iku ume, mgbu obi, ma ọ bụ anya ịcha odo odo",
      ],
      immediateActions: [
        "Gaa ụlọ ọgwụ ma ọ bụ ụlọ nyocha n'ime awa 24–48 maka nyocha Malaria RDT.",
        "Chọpụta ihe na-eme gị site na nyocha tupu ịmalite ọgwụ siri ike.",
        "Chọọ enyemaka mberede ozugbo ma ọ bụrụ na ihe ịdọ aka ná ntị pụta.",
      ],
      selfCareTips: [
        "Ṅụọ mmiri dị ọcha ma ọ bụ ORS mgbe niile.",
        "Zuo ike n'ebe ikuku dị mma.",
        "Zere ịṅụ ọgwụ mgbochi nje n'enweghị ndụmọdụ dọkịta.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Iba (Malaria — chọrọ nyocha RDT)",
            likelihood: "common",
            note: "Ahụ ọkụ, oyi, na isi ọwụwa na-egosikarị iba; mee nyocha RDT iji chọpụta nke ọma.",
          },
          {
            name: "Typhoid ma ọ bụ ọrịa nje ọzọ",
            likelihood: "possible",
            note: "Ahụ ọkụ na-adịgide adịgide chọrọ nyocha dọkịta.",
          },
        ],
        respiratory: [
          {
            name: "Ọrịa iku ume ma ọ bụ ụkwara siri ike",
            likelihood: "possible",
            note: "Dọkịta kwesịrị ịlele obi gị n'ime awa 24–48.",
          },
        ],
        gi: [
          {
            name: "Ọrịa afọ (gastroenteritis)",
            likelihood: "common",
            note: "Ṅụọ ORS ma gaa ụlọ ọgwụ maka nyocha.",
          },
        ],
        general: [
          {
            name: "Ọrịa chọrọ nyocha dọkịta",
            likelihood: "possible",
            note: "Nyocha n'ụlọ ọgwụ n'ime awa 24–48 ga-enyere gị aka inweta ọgwụ kwesịrị ekwesị.",
          },
        ],
      },
    },
    ha: {
      headline: "Je Asibiti Cikin Awanni 24–48",
      summary:
        "Alamomin da kake ji suna buƙatar likita ya duba ka kuma a yi gwaji (kamar Malaria RDT) cikin awanni 24–48 don tabbatar da ainihin abin da ke damunka.",
      audioScript:
        "Don Allah ka je asibiti mafi kusa cikin awanni 24 zuwa 48 domin yin gwajin malaria da ganin likita. Ka sha ruwa sosai kuma kada ka sha magunguna ba tare da gwaji ba.",
      redFlagsToWatch: [
        "Rudewa, tsananin bacci, ko suma",
        "Amai akai-akai ko kasa riƙe ruwa a ciki",
        "Wahalar numfashi, ciwon ƙirji, ko rawayar idanu",
      ],
      immediateActions: [
        "Je asibiti ko dakin gwaji cikin awanni 24–48 don yin gwajin Malaria RDT da ganin likita.",
        "Tabbatar da sakamakon gwaji kafin fara shan magunguna masu ƙarfi.",
        "Nemi taimakon gaggawa nan take idan alamun haɗari suka bayyana.",
      ],
      selfCareTips: [
        "Sha ruwa mai tsafta ko ORS akai-akai don gujewa ƙarancin ruwa.",
        "Huta a ɗaki mai iska kuma ka sanya tufafi marasa nauyi.",
        "Guji shan magungunan gargajiya ko antibiotics ba tare da umarnin likita ba.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Zazzabin cizon sauro (Malaria — yana buƙatar gwajin RDT)",
            likelihood: "common",
            note: "Zazzaɓi, sanyi, da ciwon kai alamun malaria ne da aka saba gani; a yi gwaji kafin magani.",
          },
          {
            name: "Zazzabin Typhoid ko cutar virus",
            likelihood: "possible",
            note: "Zazzaɓin da ya wuce kwana biyu yana buƙatar gwajin likita.",
          },
        ],
        respiratory: [
          {
            name: "Cutar ƙirji ko tari mai tsanani",
            likelihood: "possible",
            note: "Likita ya kamata ya duba ƙirjinka cikin awanni 24–48.",
          },
        ],
        gi: [
          {
            name: "Cutar ciki da gudawa",
            likelihood: "common",
            note: "Sha ORS kuma ka je asibiti don a duba ka.",
          },
        ],
        general: [
          {
            name: "Rashin lafiya da ke buƙatar dubawar likita",
            likelihood: "possible",
            note: "Ganin likita cikin awanni 24–48 zai taimaka wajen samun magani mai kyau.",
          },
        ],
      },
    },
  },
  home: {
    en: {
      headline: "Safe Home Care & Symptom Monitoring",
      summary:
        "Your symptoms currently appear mild with no emergency warning signs. Rest, stay hydrated, and monitor how you feel over the next 24–48 hours.",
      audioScript:
        "Your symptoms look mild right now with no emergency warning signs. Rest well, drink plenty of water or warm fluids, and visit a clinic if you develop a high fever, worsening pain, or if symptoms do not improve within two to three days.",
      redFlagsToWatch: [
        "New high fever or worsening chills",
        "Difficulty breathing, chest pain, or severe headache",
        "Symptoms getting worse or lasting more than 3 days without improvement",
      ],
      immediateActions: [
        "Rest at home and track whether symptoms improve over the next 48 hours.",
        "Speak with a licensed pharmacist or visit a clinic if symptoms worsen or new fever starts.",
      ],
      selfCareTips: [
        "Drink plenty of clean water, warm tea, or light broth to stay hydrated.",
        "Get adequate sleep and avoid strenuous activity while recovering.",
        "Use a cool damp cloth on your forehead or saline nasal drops if congested.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Early viral illness",
            likelihood: "possible",
            note: "Mild low-grade symptoms may be an early viral infection; monitor temperature and test for malaria if fever rises.",
          },
        ],
        respiratory: [
          {
            name: "Common viral cold (upper respiratory infection)",
            likelihood: "common",
            note: "Blocked nose, light cough, and mild headache usually improve with rest and fluids in 3–5 days.",
          },
          {
            name: "Mild allergic rhinitis or dust irritation",
            likelihood: "possible",
            note: "Dry air, harmattan dust, or allergens can trigger nasal congestion and mild headache.",
          },
        ],
        gi: [
          {
            name: "Mild stomach upset",
            likelihood: "common",
            note: "Mild symptoms often settle with oral hydration and bland meals.",
          },
        ],
        general: [
          {
            name: "Mild self-limiting viral or fatigue-related symptoms",
            likelihood: "common",
            note: "Rest, hydration, and monitoring are safe first steps while symptoms stay mild.",
          },
        ],
      },
    },
    pcm: {
      headline: "Safe Home Care — Rest and Watch Your Body",
      summary:
        "Your symptom dey mild right now and no danger sign dey. Rest well, drink plenty water, and watch how body dey go for di next 2 days.",
      audioScript:
        "Your body sign dey mild now, no danger sign dey. Abeg rest well, drink plenty water or warm tea, and go clinic if high fever start or e no better after two to three days.",
      redFlagsToWatch: [
        "Strong hot body or night shivering start",
        "Breathing dey hard or chest pain",
        "Sickness dey worse or e pass 3 days without better",
      ],
      immediateActions: [
        "Rest for house and check how your body dey feel inside di next 48 hours.",
        "Visit clinic or talk to licensed pharmacist if fever start or e dey worse.",
      ],
      selfCareTips: [
        "Drink plenty clean water or warm tea to keep body fresh.",
        "Sleep well and rest from heavy work.",
        "Wash hands regular and stay for fresh airy place.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Mild early viral body ache",
            likelihood: "possible",
            note: "If hot body rise or pass 2 days, go do Malaria RDT test.",
          },
        ],
        respiratory: [
          {
            name: "Normal cold (catarrh) and mild headache",
            likelihood: "common",
            note: "Blocked nose and light cough dey normally calm down with rest and warm water inside 3–5 days.",
          },
          {
            name: "Dust or harmattan irritation",
            likelihood: "possible",
            note: "Dry air and dust fit block nose and cause light cough.",
          },
        ],
        gi: [
          {
            name: "Light belle upset",
            likelihood: "common",
            note: "Drink water and eat light food while you watch am.",
          },
        ],
        general: [
          {
            name: "Mild tiredness or light viral cold",
            likelihood: "common",
            note: "Good rest and water dey help body recover quick.",
          },
        ],
      },
    },
    yo: {
      headline: "Ìtọ́jú Aláìléwu Nílé — Simi Kí O Sí Máa Kíyèsí Ara Rẹ",
      summary:
        "Àmì àìsàn rẹ kò le lọ́wọ́lọ́wọ́, kò sì sí àmì ewu pàjáwìrì. Simi dáadáa, mu omi púpọ̀, kí o sì kíyèsí ara rẹ fún ọjọ́ méjì.",
      audioScript:
        "Àmì àìsàn rẹ fúyẹ́ lọ́wọ́lọ́wọ́, kò sì sí àmì ewu. Simi dáadáa, mu omi púpọ̀ tàbí omi gbígbóná, kí o sì lọ sí ilé-ìwòsàn tí ibà bá bẹ̀rẹ̀ tàbí tí kò bá dín kù lẹ́yìn ọjọ́ méjì sí mẹ́ta.",
      redFlagsToWatch: [
        "Ibà líle tuntun tàbí òtútù gbígbọ̀n",
        "Ìṣòro mímí tàbí ìrora àyà",
        "Àìsàn tí ó ń pọ̀ sí i tàbí tó kọjá ọjọ́ mẹ́ta láì dín kù",
      ],
      immediateActions: [
        "Simi nílé kí o sì ṣàkíyèsí bí ara rẹ ṣe ń yípadà láàárín wákàtí 48.",
        "Lọ sí ilé-ìwòsàn tàbí bá oníṣègùn òyìnbó sọ̀rọ̀ bí ibà bá pọ̀ sí i.",
      ],
      selfCareTips: [
        "Mu omi mímọ́ púpọ̀, tíì gbígbóná, tàbí omi ọbẹ̀ fẹ́ẹ́rẹ́fẹ́.",
        "Sùn dáadáa kí o sì yẹra fún iṣẹ́ líle lónìí.",
        "Lo aṣọ tútù lórí iwájú orí bí orí bá ń fọ́ díẹ̀.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Àìsàn ara fẹ́ẹ́rẹ́fẹ́",
            likelihood: "possible",
            note: "Tí ibà bá ga sí i, lọ ṣe àyẹ̀wò ibà (Malaria RDT).",
          },
        ],
        respiratory: [
          {
            name: "Òtútù lásán (Common cold) àti orí fífọ́ díẹ̀",
            likelihood: "common",
            note: "Imú dídì àti ikọ́ fẹ́ẹ́rẹ́fẹ́ sábà máa ń sàn pẹ̀lú ìsinmi àti omi mímu láàárín ọjọ́ díẹ̀.",
          },
          {
            name: "Ìbínú imú látàrí eruku tàbí ọyẹ́",
            likelihood: "possible",
            note: "Eruku tàbí afẹ́fẹ́ gbígbẹ lè fa imú dídì àti ikọ́ díẹ̀.",
          },
        ],
        gi: [
          {
            name: "Ìdàrú inú fẹ́ẹ́rẹ́fẹ́",
            likelihood: "common",
            note: "Mu omi dáadáa kí o sì jẹ oúnjẹ fẹ́ẹ́rẹ́fẹ́.",
          },
        ],
        general: [
          {
            name: "Àárẹ̀ tàbí òtútù fẹ́ẹ́rẹ́fẹ́",
            likelihood: "common",
            note: "Ìsinmi àti omi mímu tó pọ̀ máa ń ràn án lọ́wọ́.",
          },
        ],
      },
    },
    ig: {
      headline: "Nlekọta Nchebe N'ụlọ & Nleba Anya",
      summary:
        "Mgbaàmà gị dị nwayọọ ugbu a ma enweghị ihe ịdọ aka ná ntị mberede. Zuo ike, ṅụọ mmiri nke ọma, ma lelee ahụ gị n'ime awa 24–48.",
      audioScript:
        "Mgbaàmà gị dị nwayọọ ugbu a. Biko zuo ike nke ọma, ṅụọ mmiri ma ọ bụ tii dị ọkụ, ma gaa ụlọ ọgwụ ma ọ bụrụ na ahụ ọkụ amalite ma ọ bụ na ọ naghị akawanye mma mgbe ụbọchị abụọ ma ọ bụ atọ gasịrị.",
      redFlagsToWatch: [
        "Ahụ ọkụ siri ike ma ọ bụ oyi ọhụrụ",
        "Nsogbu iku ume ma ọ bụ mgbu obi",
        "Mgbaàmà na-akawanye njọ ma ọ bụ gafee ụbọchị atọ",
      ],
      immediateActions: [
        "Zuo ike n'ụlọ ma hụ ma mgbaàmà gị ọ̀ na-ebelata n'ime awa 48.",
        "Gaa ụlọ ọgwụ ma ọ bụ gwa onye na-ere ọgwụ nwere ikike okwu ma ọ bụrụ na ọ ka njọ.",
      ],
      selfCareTips: [
        "Ṅụọ mmiri dị ọcha ma ọ bụ ihe ọṅụṅụ dị ọkụ nke ukwuu.",
        "Rahụ ụra nke ọma ma zere ọrụ siri ike.",
        "Chebe onwe gị pụọ na uzuzu ma zuo ike n'ebe ikuku dị mma.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Ọrịa nje dị nwayọọ",
            likelihood: "possible",
            note: "Ọ bụrụ na ahụ ọkụ bawanye, mee nyocha Malaria RDT.",
          },
        ],
        respiratory: [
          {
            name: "Oyi nkịtị (Common cold) na isi ọwụwa dị nwayọọ",
            likelihood: "common",
            note: "Imi mechiri emechi na obere ụkwara na-adịkarị mma site na izu ike na ịṅụ mmiri.",
          },
        ],
        gi: [
          {
            name: "Obere mgbakasị afọ",
            likelihood: "common",
            note: "Ṅụọ mmiri nke ọma ma rie nri dị mfe.",
          },
        ],
        general: [
          {
            name: "Ike ọgwụgwụ dị nwayọọ ma ọ bụ oyi nkịtị",
            likelihood: "common",
            note: "Izu ike na ịṅụ mmiri na-enyere ahụ aka igbake.",
          },
        ],
      },
    },
    ha: {
      headline: "Kulawa Cikin Aminci A Gida Da Bibiyar Jiki",
      summary:
        "Alamunka suna da sauƙi a yanzu kuma babu alamar gaggawa. Ka huta, ka sha ruwa sosai, kuma ka kula da yanayin jikinka na tsawon awanni 24–48.",
      audioScript:
        "Alamunka suna da sauƙi yanzu ba tare da alamar haɗari ba. Ka huta sosai, ka sha ruwa mai yawa ko shayi mai ɗumi, kuma ka je asibiti idan zazzabi ya tashi ko bai ragu ba bayan kwana biyu ko uku.",
      redFlagsToWatch: [
        "Sabon zazzabi mai zafi ko rawar jiki",
        "Wahalar numfashi ko ciwon ƙirji",
        "Alamomi suna ƙara tsanani ko sun wuce kwana uku ba sauƙi",
      ],
      immediateActions: [
        "Ka huta a gida kuma ka lura ko alamun suna raguwa cikin awanni 48.",
        "Tuntuɓi likita ko ƙwararren mai harhaɗa magunguna idan zazzabi ya ƙaru.",
      ],
      selfCareTips: [
        "Sha ruwa mai tsafta ko shayi mai ɗumi akai-akai.",
        "Ka samu isasshen bacci kuma ka guji aiki mai wahala.",
        "Ka zauna a wuri mai iska mai kyau kuma ka guji ƙura.",
      ],
      causesByCluster: {
        febrile: [
          {
            name: "Ƙaramar cutar virus ta farko",
            likelihood: "possible",
            note: "Idan zazzabi ya ƙaru, a je a yi gwajin Malaria RDT.",
          },
        ],
        respiratory: [
          {
            name: "Mura ta yau da kullum da ƙaramin ciwon kai",
            likelihood: "common",
            note: "Toshewar hanci da ƙaramin tari sukan warke da hutu da shan ruwa cikin kwana 3–5.",
          },
        ],
        gi: [
          {
            name: "Ƙaramin ciwon ciki",
            likelihood: "common",
            note: "Sha ruwa sosai kuma ka ci abinci mai sauƙi.",
          },
        ],
        general: [
          {
            name: "Gajiya ko ƙaramar mura",
            likelihood: "common",
            note: "Hutu da shan ruwa suna taimakawa jiki ya warke da sauri.",
          },
        ],
      },
    },
  },
};

function buildClinicalSymptomsList(intake: SymptomIntake): string[] {
  const symptoms = [...intake.selectedChips];
  if (intake.description.trim().length > 0) {
    symptoms.push(
      `Patient report (${intake.language}): "${intake.description.trim()}"`,
    );
  }
  return symptoms.length > 0 ? symptoms : ["Unspecified symptoms"];
}

function buildFallbackAssessment(
  intake: SymptomIntake,
  answers: FollowupAnswer[],
): TriageResult {
  const cluster = inferSymptomCluster(intake);
  const urgency = determineFallbackUrgency(intake, answers, cluster);
  const copy = FALLBACK_COPY[urgency][intake.language] ?? FALLBACK_COPY[urgency].en;
  const possibleCauses =
    copy.causesByCluster[cluster] ?? copy.causesByCluster.general;

  const summaryChips =
    intake.selectedChips.length > 0
      ? intake.selectedChips.join(", ")
      : "general symptoms";
  const chiefComplaint = intake.description.trim()
    ? `${summaryChips} — patient report (${intake.language}): "${intake.description.trim()}"`
    : summaryChips;

  const redFlagsScreened =
    urgency === "emergency"
      ? [
          `Escalated by deterministic fallback triage (severity ${intake.severity}/10${
            hasSevereEscalationAnswer(answers)
              ? "; severe follow-up response reported"
              : ""
          })`,
        ]
      : [
          "No immediate emergency red-flag trigger on initial screening",
          ...(answers.length > 0
            ? [`Follow-up responses reviewed (${answers.length})`]
            : []),
        ];

  return {
    id: createResultId(),
    urgency,
    language: intake.language,
    headline: copy.headline,
    summary: copy.summary,
    audioScript: copy.audioScript,
    redFlagsToWatch: copy.redFlagsToWatch,
    possibleCauses,
    immediateActions: copy.immediateActions,
    selfCareTips: copy.selfCareTips,
    doctorSummary: {
      chiefComplaint,
      onsetAndDuration: intake.duration,
      ageGroup: intake.ageGroup,
      ...(intake.sex ? { sex: intake.sex } : {}),
      severityScore: intake.severity,
      reportedSymptoms: buildClinicalSymptomsList(intake),
      followupAnswers: answers,
      triageLevel: urgency,
      redFlagsScreened,
      generatedAt: new Date().toISOString(),
    },
    disclaimer: MEDICAL_DISCLAIMER,
    source: "fallback",
  };
}

/**
 * Generates 2–3 adaptive, localized clarifying follow-up questions using Gemini 2.5 Flash
 * with strict Zod validation and deterministic multi-language fallback.
 */
export async function generateFollowups(
  intake: SymptomIntake,
): Promise<{ questions: FollowupQuestion[]; source: "gemini" | "fallback" }> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      questions: buildFallbackFollowups(intake),
      source: "fallback",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      `Generate 2 to 3 concise, clinically useful follow-up triage questions with 2 to 4 short clickable options each.`,
      `Patient language: ${LANGUAGE_NAMES[intake.language]} (${intake.language}). Write every question and option in this language.`,
      `Patient intake JSON: ${JSON.stringify(intake)}`,
      `Return JSON matching exactly: { "questions": [{ "id": "q-1", "question": "...", "options": ["...", "..."] }] }`,
    ].join("\n");

    const rawText = await generateJsonWithCascade(ai, {
      contents: prompt,
      systemInstruction: buildSystemInstruction(intake.language),
      temperature: 0.2,
    });

    const parsedJson = JSON.parse(stripJsonFences(rawText));
    const validated = FollowupsOutputSchema.parse(parsedJson);

    return {
      questions: validated.questions,
      source: "gemini",
    };
  } catch (err) {
    if (process.env.NODE_ENV !== "test") {
      console.error(
        "[TriageNG Gemini followups fallback]",
        err instanceof Error ? err.message : "unknown error",
      );
    }
    return {
      questions: buildFallbackFollowups(intake),
      source: "fallback",
    };
  }
}

/**
 * Generates a structured, Nigeria-aware clinical triage assessment using Gemini 2.5 Flash
 * with strict Zod validation, a 12-second timeout, and deterministic fallback.
 */
export async function generateTriageAssessment(
  intake: SymptomIntake,
  answers: FollowupAnswer[],
): Promise<TriageResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return buildFallbackAssessment(intake, answers);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      `Perform a clinical triage assessment for this Nigerian patient.`,
      `Patient language for patient-facing fields: ${LANGUAGE_NAMES[intake.language]} (${intake.language}).`,
      `Write doctorSummary fields strictly in clinical English.`,
      `Patient intake: ${JSON.stringify(intake)}`,
      `Follow-up answers: ${JSON.stringify(answers)}`,
      `Return JSON matching exactly:`,
      JSON.stringify({
        urgency: "emergency | clinic | home",
        headline: "string (in patient language)",
        summary: "string (in patient language)",
        audioScript: "string (warm spoken summary in patient language, 2-3 sentences)",
        redFlagsToWatch: ["string (in patient language)"],
        possibleCauses: [
          {
            name: "string (in patient language)",
            likelihood: "common | possible | less-likely",
            note: "string (in patient language, non-diagnostic)",
          },
        ],
        immediateActions: ["string (in patient language, no prescription dosing)"],
        selfCareTips: ["string (in patient language, safe supportive care)"],
        doctorSummary: {
          chiefComplaint: "string (clinical English)",
          onsetAndDuration: "string (clinical English)",
          reportedSymptoms: ["string (clinical English)"],
          redFlagsScreened: ["string (clinical English)"],
        },
      }),
    ].join("\n");

    const rawText = await generateJsonWithCascade(ai, {
      contents: prompt,
      systemInstruction: buildSystemInstruction(intake.language),
      temperature: 0.2,
    });

    const parsedJson = JSON.parse(stripJsonFences(rawText));
    const parsed = GeminiAssessmentOutputSchema.parse(parsedJson);

    return {
      id: createResultId(),
      urgency: parsed.urgency,
      language: intake.language,
      headline: parsed.headline,
      summary: parsed.summary,
      audioScript: parsed.audioScript,
      redFlagsToWatch: parsed.redFlagsToWatch,
      possibleCauses: parsed.possibleCauses,
      immediateActions: parsed.immediateActions,
      selfCareTips: parsed.selfCareTips,
      doctorSummary: {
        chiefComplaint: parsed.doctorSummary.chiefComplaint,
        onsetAndDuration: parsed.doctorSummary.onsetAndDuration,
        ageGroup: intake.ageGroup,
        ...(intake.sex ? { sex: intake.sex } : {}),
        severityScore: intake.severity,
        reportedSymptoms: parsed.doctorSummary.reportedSymptoms,
        followupAnswers: answers,
        triageLevel: parsed.urgency,
        redFlagsScreened: parsed.doctorSummary.redFlagsScreened,
        generatedAt: new Date().toISOString(),
      },
      disclaimer: MEDICAL_DISCLAIMER,
      source: "gemini",
    };
  } catch (err) {
    if (process.env.NODE_ENV !== "test") {
      console.error(
        "[TriageNG Gemini assess fallback]",
        err instanceof Error ? err.message : "unknown error",
      );
    }
    return buildFallbackAssessment(intake, answers);
  }
}
