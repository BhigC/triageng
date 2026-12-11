import type {
  LanguageCode,
  PossibleCause,
  SymptomIntake,
  TriageResult,
} from "@/types/triage";

export const MEDICAL_DISCLAIMER =
  "TriageNG provides health guidance only and is not a medical diagnosis. In an emergency, call 112 or 767 immediately.";

export interface RedFlagMatch {
  id: string;
  label: string;
  matchedPhrase: string;
}

type RedFlagId =
  | "cardiac_respiratory"
  | "severe_bleeding"
  | "neurological_stroke"
  | "pregnancy_emergency"
  | "infant_fever"
  | "self_harm";

interface LocalizedEmergencyCopy {
  headline: string;
  summaryPrefix: string;
  summarySuffix: string;
  audioScript: string;
  immediateActions: string[];
  redFlagsToWatch: string[];
  selfCareTips: string[];
  categoryLabels: Record<RedFlagId, string>;
  possibleCauses: Record<RedFlagId, PossibleCause[]>;
  selfHarmHeadline: string;
  selfHarmSummary: string;
  selfHarmAudioScript: string;
  selfHarmActions: string[];
  selfHarmRedFlagsToWatch: string[];
  selfHarmSelfCareTips: string[];
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/ɓ/g, "b")
    .replace(/ɗ/g, "d")
    .replace(/ƙ/g, "k")
    .replace(/ƴ/g, "y")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`ʼ]/g, "'")
    .replace(/'y/g, "y")
    .replace(/\s+/g, " ")
    .trim();
}

function findFirstPattern(
  text: string,
  patterns: RegExp[],
): string | null {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[0]) {
      return match[0].trim();
    }
  }
  return null;
}

const CHEST_PAIN_PATTERNS: RegExp[] = [
  /\bchest\s+pain\b/,
  /\bchest\s+dey\s+pain\b/,
  /\bmy\s+chest\s+pain\b/,
  /\baya\s+(?:mi\s+)?n\s+dun\b/,
  /\baya\s+dun\b/,
  /\bobi\s+mgbu\b/,
  /\bobi\s+na[- ]egbu\b/,
  /\bciwon\s+kirji\b/,
  /\bkirji(?:\s+na)?\s+yana\s+ciwo\b/,
];

const SEVERE_CHEST_PAIN_PATTERNS: RegExp[] = [
  /\b(?:crushing|squeezing|tight|heavy|severe|sharp|stabbing|radiating)\s+chest\s+(?:pain|pressure|tightness|ache|squeezing)\b/,
  /\b(?:crushing|squeezing|severe)\s+chest\b(?!\s+(?:congestion|cold|cough|mucus|phlegm)\b)/,
  /\bchest\s+(?:tightness|crushing|pressure)\b/,
  /\bchest\s+(?:dey\s+)?pain\s+(?:me\s+)?(?:bad|plenty|well well|seriously)\b/,
  /\baya\s+(?:mi\s+)?n\s+dun\s+(?:mi\s+)?(?:gan|pupo)\b/,
  /\bobi\s+mgbu\s+siri\s+ike\b/,
  /\bkirji(?:\s+na)?\s+yana\s+ciwo\s+sosai\b/,
];

const BREATHING_DISTRESS_PATTERNS: RegExp[] = [
  /\b(?:can't|cannot|can not|unable to|struggling to|hard to|no fit)\s+breathe\b/,
  /\bdifficulty\s+breathing\b/,
  /\btrouble\s+breathing\b/,
  /\bshort(?:ness)?\s+of\s+breath\b/,
  /\bgasping\s+for\s+air\b/,
  /\bblue\s+lips\b/,
  /\bchoking\b/,
  /\bmi\s+o\s+le\s+mi\b/,
  /\beemi\b/,
  /\biku\s+ume\b/,
  /\bnumfashi\b/,
];

const SEVERE_BREATHING_STANDALONE: RegExp[] = [
  /\b(?:can't|cannot|can not|unable to|struggling to|no fit)\s+breathe\b/,
  /\bdifficulty\s+breathing\b/,
  /\bsevere\s+shortness\s+of\s+breath\b/,
  /\bgasping\s+for\s+air\b/,
  /\bblue\s+lips\b/,
  /\bchoking\b/,
  /\bmi\s+o\s+le\s+mi\b/,
  /\beemi\s+(?:n\s+le|ti\s+lo|ko\s+to|n\s+ro)\b/,
  /\biku\s+ume\s+na[- ]esiri\b/,
  /\bba\s+zan\s+iya\s+numfashi\s+ba\b/,
  /\bkasa\s+numfashi\b/,
  /\bwahalar\s+numfashi\b/,
];

const SEVERE_BLEEDING_PATTERNS: RegExp[] = [
  /\b(?:heavy|severe|uncontrolled|massive|excessive|nonstop|non-stop)\s+bleeding\b/,
  /\bbleeding\s+(?:won't|will not|no wan|cannot|can't)\s+stop\b/,
  /\b(?:coughing|vomiting|throwing)\s+up\s+blood\b/,
  /\bvomit(?:ing)?\s+blood\b/,
  /\bcough(?:ing)?\s+blood\b/,
  /\bblood\s+in\s+(?:vomit|stool|urine)\b/,
  /\bblack\s+tarry\s+stool\b/,
  /\bblood\s+dey\s+comot\s+plenty\b/,
  /\bplenty\s+blood\b/,
  /\bblood\s+no\s+(?:wan\s+)?stop\b/,
  /\beje\s+(?:n\s+da\s+pupo|pupo|ko\s+dawo\s+duro|ti\s+n\s+san)\b/,
  /\bbi\s+eje\b/,
  /\biko\s+eje\b/,
  /\bobara\s+na[- ]agba(?:\s+nke\s+ukwuu)?\b/,
  /\bagbo\s+obara\b/,
  /\bukwara\s+obara\b/,
  /\bjini\s+yana\s+zuba(?:\s+da\s+yawa)?\b/,
  /\bjini\s+ya\s+ki\s+tsayawa\b/,
  /\bamai\s+jini\b/,
  /\btari\s+jini\b/,
];

const NEUROLOGICAL_STROKE_PATTERNS: RegExp[] = [
  /\bslurred\s+speech\b/,
  /\bfac(?:e|ial)\s+droop(?:ing)?\b/,
  /\barm\s+weakness\b/,
  /\bweakness\s+on\s+one\s+side\b/,
  /\bnumbness\s+on\s+one\s+side\b/,
  /\bsudden\s+confusion\b/,
  /\b(?:unconscious|unresponsive|fainted|fainting)\b/,
  /\b(?:seizure|seizures|convulsion|convulsions|convulsing)\b/,
  /\bworst\s+headache\b/,
  /\bmouth\s+(?:don\s+)?bend\b/,
  /\bface\s+(?:don\s+)?bend\b/,
  /\bdey\s+convulse\b/,
  /\bpass(?:ed)?\s+out\b(?!\s+(?:watery\s+)?(?:stool|urine|gas|wind|faeces|feces|poop|poo)\b)/,
  /\bno\s+fit\s+talk\b/,
  /\b(?:o\s+)?daku\b/,
  /\bgiri\b/,
  /\bwarapa\b/,
  /\bko\s+le\s+soro\b/,
  /\benu\s+wo\b/,
  /\bapa\s+kan\s+ro\b/,
  /\bdara\s+mba\b/,
  /\bihu\s+ya\s+gbagoro\b/,
  /\bonu\s+ya\s+gbagoro\b/,
  /\bama\s+jijiji\b/,
  /\bakuku\s+ahu\s+nwuru\b/,
  /\bya\s+suma\b/,
  /\bsuma\b/,
  /\bbakinsa\s+ya\s+karkace\b/,
  /\bfuska\s+ta\s+karkace\b/,
  /\bfarfadiya\b/,
  /\bjijjiga\b/,
];

const PREGNANCY_MARKERS: RegExp[] = [
  /\bpregnant\b/,
  /\bpregnancy\b/,
  /\bexpecting\s+a\s+baby\b/,
  /\bget\s+belle\b/,
  /\bcarry\s+belle\b/,
  /\boloyun\b/,
  /\boyun\b/,
  /\bloyun\b/,
  /\badi\s+m\s+ime\b/,
  /\bnwere\s+ime\b/,
  /\bdi\s+ime\b/,
  /\bina\s+da\s+ciki\b/,
  /\bmai\s+ciki\b/,
  /\bjuna\s+biyu\b/,
];

const PREGNANCY_DANGER_MARKERS: RegExp[] = [
  /\bbleeding\b/,
  /\b(?:spotting|passing\s+blood|blood\s+(?:coming|flowing|from|in\s+urine|in\s+stool|clots?|everywhere|no\s+(?:wan\s+)?stop|dey\s+comot)|plenty\s+blood)\b/,
  /\beje\b/,
  /\bobara\b/,
  /\bjini\b/,
  /\bsevere\s+(?:abdominal|stomach|belly|pelvic)\s+pain\b/,
  /\bbelle\s+dey\s+pain\b/,
  /\binu\s+n\s+dun\b/,
  /\bafo\s+na[- ]egbu\b/,
  /\bciki\s*(?:na)?\s+yana\s+ciwo\b/,
  /\bblurred\s+vision\b/,
  /\bseeing\s+spots\b/,
  /\bsevere\s+headache\b/,
  /\bconvuls/,
  /\bseizure\b/,
  /\bwater\s+broke\b/,
  /\bbaby\s+(?:not|stopped)\s+moving\b/,
];

const STANDALONE_PREGNANCY_EMERGENCY: RegExp[] = [
  /\beclampsia\b/,
  /\bectopic\s+pregnancy\b/,
];

const INFANT_FEVER_PATTERNS: RegExp[] = [
  /\bfever\b/,
  /\bhigh\s+temp(?:erature)?\b/,
  /\bbody\s+(?:is\s+|dey\s+)?hot\b/,
  /\bhot\s+body\b/,
  /\bburning\s+up\b/,
  /\biba\b/,
  /\bara\s+(?:omo\s+|re\s+)?(?:n\s+)?gbona\b/,
  /\bahu\s+(?:nwa\s+)?(?:na[- ]ekpo\s+)?oku\b/,
  /\bna[- ]ekpo\s+oku\b/,
  /\bzazzabi\b/,
  /\bzafin\s+jiki\b/,
];

const SELF_HARM_PATTERNS: RegExp[] = [
  /\bkill\s+myself\b/,
  /\bend\s+my\s+life\b/,
  /\bwant\s+to\s+die\b/,
  /\bwan\s+die\b/,
  /\bsuicidal\b/,
  /\bsuicide\b/,
  /\bhurt\s+myself\b/,
  /\bharm\s+myself\b/,
  /\btake\s+my\s+own\s+life\b/,
  /\bdon't\s+want\s+to\s+live\b/,
  /\bdo\s+not\s+want\s+to\s+live\b/,
  /\bpa\s+ara\s+mi\b/,
  /\bigbu\s+onwe\s+m\b/,
  /\bgbuo\s+onwe\s+m\b/,
  /\bkashe\s+kaina\b/,
];

/**
 * Synchronously screens structured intake + free-text symptoms for life-threatening red flags
 * across English, Nigerian Pidgin, Yoruba, Igbo, and Hausa.
 */
export function detectRedFlags(intake: SymptomIntake): RedFlagMatch[] {
  const combinedRaw = [intake.selectedChips.join(" "), intake.description]
    .filter((part) => part.trim().length > 0)
    .join(" ");

  const text = normalizeText(combinedRaw);
  const normalizedChips = intake.selectedChips.map((chip) =>
    normalizeText(chip),
  );

  const matches: RedFlagMatch[] = [];

  // 1. Cardiac / respiratory emergency
  const severeChest = findFirstPattern(text, SEVERE_CHEST_PAIN_PATTERNS);
  const severeBreathing = findFirstPattern(text, SEVERE_BREATHING_STANDALONE);
  const chestPain = findFirstPattern(text, CHEST_PAIN_PATTERNS);
  const breathingDistress = findFirstPattern(text, BREATHING_DISTRESS_PATTERNS);

  if (severeChest) {
    matches.push({
      id: "cardiac_respiratory",
      label: "Severe chest pain or breathing difficulty",
      matchedPhrase: severeChest,
    });
  } else if (severeBreathing) {
    matches.push({
      id: "cardiac_respiratory",
      label: "Severe chest pain or breathing difficulty",
      matchedPhrase: severeBreathing,
    });
  } else if (chestPain && breathingDistress) {
    matches.push({
      id: "cardiac_respiratory",
      label: "Severe chest pain or breathing difficulty",
      matchedPhrase: `${chestPain} + ${breathingDistress}`,
    });
  }

  // 2. Severe or uncontrolled bleeding
  const bleedingMatch = findFirstPattern(text, SEVERE_BLEEDING_PATTERNS);
  if (bleedingMatch) {
    matches.push({
      id: "severe_bleeding",
      label: "Severe or uncontrolled bleeding",
      matchedPhrase: bleedingMatch,
    });
  }

  // 3. Neurological / stroke / seizure / loss of consciousness
  const neuroMatch = findFirstPattern(text, NEUROLOGICAL_STROKE_PATTERNS);
  if (neuroMatch) {
    matches.push({
      id: "neurological_stroke",
      label: "Sudden neurological or stroke warning sign",
      matchedPhrase: neuroMatch,
    });
  }

  // 4. Pregnancy emergency
  const standalonePreg = findFirstPattern(text, STANDALONE_PREGNANCY_EMERGENCY);
  const pregMarker = findFirstPattern(text, PREGNANCY_MARKERS);
  const pregDanger = findFirstPattern(text, PREGNANCY_DANGER_MARKERS);

  if (standalonePreg) {
    matches.push({
      id: "pregnancy_emergency",
      label: "Pregnancy emergency warning sign",
      matchedPhrase: standalonePreg,
    });
  } else if (pregMarker && pregDanger) {
    matches.push({
      id: "pregnancy_emergency",
      label: "Pregnancy emergency warning sign",
      matchedPhrase: `${pregMarker} + ${pregDanger}`,
    });
  }

  // 5. Infant (<3m / infant ageGroup) with fever
  if (intake.ageGroup === "infant") {
    const feverChip = normalizedChips.find((chip) =>
      /\b(fever|hot body|high temp)\b/.test(chip),
    );
    const feverText = findFirstPattern(text, INFANT_FEVER_PATTERNS);
    if (feverChip || feverText) {
      matches.push({
        id: "infant_fever",
        label: "Fever in an infant",
        matchedPhrase: feverChip ?? feverText ?? "infant fever",
      });
    }
  }

  // 6. Self-harm / suicidal crisis
  const selfHarmMatch = findFirstPattern(text, SELF_HARM_PATTERNS);
  if (selfHarmMatch) {
    matches.push({
      id: "self_harm",
      label: "Self-harm or suicidal crisis",
      matchedPhrase: selfHarmMatch,
    });
  }

  return matches;
}

const EMERGENCY_COPY: Record<LanguageCode, LocalizedEmergencyCopy> = {
  en: {
    headline: "Seek Emergency Medical Care Immediately",
    summaryPrefix:
      "Your symptoms include urgent warning signs that need immediate emergency evaluation:",
    summarySuffix:
      "Go to the nearest hospital emergency unit right away or call 112 or 767.",
    audioScript:
      "This may be a medical emergency. Please go to the nearest hospital emergency unit right away, or call 112 or 767 immediately. Do not wait to see if the symptoms pass, and ask someone nearby to stay with you or take you to care.",
    immediateActions: [
      "Call 112 or 767 immediately, or go to the nearest hospital emergency department now.",
      "Do not drive yourself — ask a family member, neighbour, or emergency responder to take you.",
      "Stay seated or lie down safely while waiting for transport, and loosen tight clothing.",
      "Keep any current medications, antenatal card, or medical records ready to show the doctor.",
    ],
    redFlagsToWatch: [
      "Worsening trouble breathing or inability to speak full sentences",
      "Fainting, extreme drowsiness, confusion, or unresponsiveness",
      "Heavier bleeding, repeated vomiting, or new seizures",
    ],
    selfCareTips: [
      "Rest quietly in a comfortable position while waiting for emergency transport.",
      "Do not take unprescribed painkillers or herbal mixtures before a clinician examines you.",
      "Avoid eating or drinking if the person is dizzy, drowsy, or having trouble swallowing.",
    ],
    categoryLabels: {
      cardiac_respiratory: "severe chest pain or breathing difficulty",
      severe_bleeding: "severe or uncontrolled bleeding",
      neurological_stroke: "sudden neurological, fainting, or seizure signs",
      pregnancy_emergency: "urgent pregnancy warning signs",
      infant_fever: "fever in a young infant",
      self_harm: "self-harm or emotional crisis",
    },
    possibleCauses: {
      cardiac_respiratory: [
        {
          name: "Acute heart or lung emergency",
          likelihood: "possible",
          note: "Chest pain or severe breathing trouble requires urgent hospital assessment to rule out cardiac or respiratory emergencies.",
        },
        {
          name: "Severe asthma or airway flare",
          likelihood: "possible",
          note: "Airway narrowing or severe chest infection can rapidly reduce oxygen levels.",
        },
      ],
      severe_bleeding: [
        {
          name: "Acute hemorrhage or internal bleeding",
          likelihood: "possible",
          note: "Heavy or persistent bleeding can quickly cause dangerous blood loss and shock.",
        },
        {
          name: "Severe gastrointestinal or airway bleeding",
          likelihood: "possible",
          note: "Vomiting or coughing blood requires immediate hospital stabilization.",
        },
      ],
      neurological_stroke: [
        {
          name: "Acute stroke or transient brain event",
          likelihood: "possible",
          note: "Sudden face droop, slurred speech, or one-sided weakness is time-critical.",
        },
        {
          name: "Seizure or acute syncope",
          likelihood: "possible",
          note: "Fainting or convulsions need urgent evaluation for neurological or metabolic causes.",
        },
      ],
      pregnancy_emergency: [
        {
          name: "Obstetric emergency (bleeding or preeclampsia)",
          likelihood: "possible",
          note: "Bleeding, severe abdominal pain, or blurred vision in pregnancy requires immediate maternity emergency care.",
        },
        {
          name: "Placental or early pregnancy complication",
          likelihood: "possible",
          note: "Urgent ultrasound and obstetric examination are needed to protect mother and baby.",
        },
      ],
      infant_fever: [
        {
          name: "Serious neonatal or infant infection",
          likelihood: "possible",
          note: "Fever in a very young baby can progress rapidly and must be assessed in hospital immediately.",
        },
        {
          name: "Severe malaria or bacterial sepsis",
          likelihood: "possible",
          note: "Infants require prompt clinical testing and supervised hospital care.",
        },
      ],
      self_harm: [
        {
          name: "Acute mental health crisis",
          likelihood: "common",
          note: "Immediate human support and emergency psychiatric care can keep you safe right now.",
        },
      ],
    },
    selfHarmHeadline: "Please Get Immediate Crisis Support Right Now",
    selfHarmSummary:
      "You do not have to carry this alone. Call 112 or 767 immediately, reach out to a trusted person near you, or go to the nearest hospital emergency unit for urgent support.",
    selfHarmAudioScript:
      "You are not alone, and urgent help is available right now. Please call 112 or 767 immediately, or go to the nearest hospital emergency unit. Stay with someone you trust and keep yourself away from anything that could hurt you.",
    selfHarmActions: [
      "Call 112 or 767 right now, or go to the nearest hospital emergency department.",
      "Move away from anything you could use to hurt yourself and stay with a trusted friend or family member.",
      "Tell the person beside you or the responder directly that you need urgent safety support.",
    ],
    selfHarmRedFlagsToWatch: [
      "Stronger urges to harm yourself or feeling unable to stay safe alone",
      "Making a specific plan or gathering items to hurt yourself",
      "Feeling completely overwhelmed, hopeless, or disconnected from people around you",
    ],
    selfHarmSelfCareTips: [
      "Stay in a safe space with a trusted friend, relative, or caregiver — do not stay isolated.",
      "Put distance between yourself and any sharp objects, medications, or anything harmful.",
      "Take slow breaths and reach out to emergency support (112 or 767) immediately.",
    ],
  },
  pcm: {
    headline: "Go Emergency Hospital Sharp-Sharp Now",
    summaryPrefix:
      "Di symptom wey you talk get serious danger sign wey need urgent doctor attention:",
    summarySuffix:
      "Abeg go di nearest hospital emergency unit right now or call 112 or 767.",
    audioScript:
      "Dis fit be serious medical emergency. Abeg go di nearest hospital emergency room right now, or call 112 or 767 sharp-sharp. No wait make e worse, and make somebody follow you stay or carry you go hospital.",
    immediateActions: [
      "Call 112 or 767 right now, or carry di person go nearest hospital emergency unit immediately.",
      "No drive yourself — make family member or neighbour carry you go hospital.",
      "Sit down or lie down gently while una dey wait for transport, loose tight cloth.",
      "Carry any medicine pack, antenatal card, or hospital paper follow body.",
    ],
    redFlagsToWatch: [
      "Breathing dey hard more-more or person no fit talk full sentence",
      "Person faint, eye dey turn, or person no dey respond well",
      "Blood dey comot plenty pass before, non-stop vomit, or body dey jerk",
    ],
    selfCareTips: [
      "Stay calm and rest well-well while una dey arrange fast transport go hospital.",
      "No swallow any strong medicine or agbo before doctor check you.",
      "No give food or water if person dey dizzy, weak well-well, or dey faint.",
    ],
    categoryLabels: {
      cardiac_respiratory: "serious chest pain or breathing problem",
      severe_bleeding: "plenty blood wey no wan stop",
      neurological_stroke: "fainting, mouth bend, or convulsion sign",
      pregnancy_emergency: "belle danger sign",
      infant_fever: "small baby hot body / fever",
      self_harm: "mind wahala wey fit make person hurt himself",
    },
    possibleCauses: {
      cardiac_respiratory: [
        {
          name: "Serious heart or breathing emergency",
          likelihood: "possible",
          note: "Chest pain or hard breathing need quick hospital check to protect heart and lungs.",
        },
        {
          name: "Serious asthma or chest infection flare",
          likelihood: "possible",
          note: "Airway fit tight quick-quick and reduce oxygen for body.",
        },
      ],
      severe_bleeding: [
        {
          name: "Serious blood loss",
          likelihood: "possible",
          note: "Plenty blood wey no stop fit make person weak fast-fast.",
        },
        {
          name: "Inside-body bleeding",
          likelihood: "possible",
          note: "Vomit or cough with blood need urgent hospital care.",
        },
      ],
      neurological_stroke: [
        {
          name: "Stroke or brain emergency",
          likelihood: "possible",
          note: "Face bend, slurred talk, or one-side weakness need hospital within minutes.",
        },
        {
          name: "Convulsion or sudden fainting",
          likelihood: "possible",
          note: "Doctor need check wetin cause di fainting or body jerking.",
        },
      ],
      pregnancy_emergency: [
        {
          name: "Pregnancy emergency (bleeding or high BP)",
          likelihood: "possible",
          note: "Blood, strong belle pain, or eye blur during belle need maternity emergency sharp-sharp.",
        },
      ],
      infant_fever: [
        {
          name: "Serious baby infection",
          likelihood: "possible",
          note: "Small baby hot body fit turn serious very fast, doctor must check am today.",
        },
      ],
      self_harm: [
        {
          name: "Serious emotional crisis",
          likelihood: "common",
          note: "Quick help from trusted person and hospital emergency care fit keep you safe now.",
        },
      ],
    },
    selfHarmHeadline: "Abeg Find Urgent Help Right Now — You No Dey Alone",
    selfHarmSummary:
      "Make person stay with you right now. Call 112 or 767 immediately or go di nearest hospital emergency unit for urgent support.",
    selfHarmAudioScript:
      "You no dey alone, help dey for you right now. Abeg call 112 or 767 immediately, or go di nearest hospital emergency room. Make trusted person stay with you and stay far from anything wey fit hurt you.",
    selfHarmActions: [
      "Call 112 or 767 right now, or go nearest hospital emergency unit.",
      "Move far from anything wey fit hurt you and stay with person wey you trust.",
      "Tell di person near you say you need urgent help now.",
    ],
    selfHarmRedFlagsToWatch: [
      "Mind dey push you stronger to hurt yourself or you feel say you no fit stay safe alone",
      "You dey plan or gather anything to hurt yourself",
      "You dey feel completely hopeless or you wan lock yourself away from people",
    ],
    selfHarmSelfCareTips: [
      "Stay for open, safe place with person wey you trust — no stay alone inside room.",
      "Keep anything sharp or harmful far away from where you dey.",
      "Breathe slow-slow and call 112 or 767 or go nearest hospital emergency unit sharp-sharp.",
    ],
  },
  yo: {
    headline: "Wá Ìtọ́jú Pàjáwìrì Lọ́gán Bayìí",
    summaryPrefix:
      "Àmì àìsàn rẹ ní àmì ewu tó nílò ìtọ́jú ilé-ìwòsàn lẹ́sẹ̀kẹsẹ̀:",
    summarySuffix:
      "Lọ sí ilé-ìwòsàn pàjáwìrì tó sún mọ́ ọ lẹ́sẹ̀kẹsẹ̀ tàbí pe 112 tàbí 767.",
    audioScript:
      "Èyí lè jẹ́ ọ̀ràn pàjáwìrì. Jọ̀wọ́ lọ sí ilé-ìwòsàn pàjáwìrì tó sún mọ́ ọ lẹ́sẹ̀kẹsẹ̀, tàbí pe 112 tàbí 767 báyìí. Má ṣe dúró, kí o sì jẹ́ kí ẹnì kan bá ọ lọ.",
    immediateActions: [
      "Pe 112 tàbí 767 lẹ́sẹ̀kẹsẹ̀, tàbí lọ sí ẹ̀ka pàjáwìrì ilé-ìwòsàn tó sún mọ́ ọ báyìí.",
      "Má ṣe wa ọkọ̀ fúnra rẹ — jẹ́ kí mọ̀lẹ́bí tàbí aládùúgbò gbé ọ lọ.",
      "Jókòó tàbí dùbúlẹ̀ pẹ̀lú ìṣọ́ra nígbà tí ẹ ń dúró de ọkọ̀.",
      "Mú ìwé ìtọ́jú rẹ, káàdì oyun, tàbí oògùn tí ò ń lò lọ́wọ́ dání.",
    ],
    redFlagsToWatch: [
      "Ìṣòro mímí tó ń pọ̀ sí i tàbí àìlè sọ̀rọ̀",
      "Dídákú, oorun àṣejù, tàbí àìdáhùn sí ìpè",
      "Èjè dídà tó pọ̀ sí i, èébì leralera, tàbí gìrì",
    ],
    selfCareTips: [
      "Simi jẹ́ẹ́jẹ́ẹ́ ní ipò tó rọrùn nígbà tí ẹ ń lọ sí ilé-ìwòsàn.",
      "Má ṣe lo oògùn tí dókítà kò kọ tàbí àgbo kí dókítà tó yẹ̀ ọ́ wò.",
      "Má ṣe jẹun tàbí mu omi bí orí bá ń kọ́ni tàbí bí ènìyàn bá fẹ́ dákú.",
    ],
    categoryLabels: {
      cardiac_respiratory: "ìrora àyà líle tàbí ìṣòro èémí",
      severe_bleeding: "èjè dídà púpọ̀ tí kò dáwọ́ dúró",
      neurological_stroke: "àmì dídákú, gìrì, tàbí àrùn rọpárọsẹ̀",
      pregnancy_emergency: "àmì ewu nínú oyún",
      infant_fever: "ibà tàbí ara gbígbóná nínú ọmọ ọwọ́",
      self_harm: "ìṣòro ọkàn tó lè fa ìpalára ara ẹni",
    },
    possibleCauses: {
      cardiac_respiratory: [
        {
          name: "Ìṣòro ọkàn tàbí èémí pàjáwìrì",
          likelihood: "possible",
          note: "Ìrora àyà tàbí ìṣòro mímí nílò àyẹ̀wò kíákíá ní ilé-ìwòsàn.",
        },
      ],
      severe_bleeding: [
        {
          name: "Ìpàdánù èjè tó pọ̀",
          likelihood: "possible",
          note: "Èjè dídà púpọ̀ lè fa ìrẹ̀wẹ̀sì kíákíá, ó nílò ìtọ́jú lẹ́sẹ̀kẹsẹ̀.",
        },
      ],
      neurological_stroke: [
        {
          name: "Àrùn rọpárọsẹ̀ tàbí gìrì",
          likelihood: "possible",
          note: "Àyípadà ojú, àìlè sọ̀rọ̀, tàbí dídákú nílò ìtọ́jú kíákíá.",
        },
      ],
      pregnancy_emergency: [
        {
          name: "Pàjáwìrì aláboyún",
          likelihood: "possible",
          note: "Èjè dídà tàbí ìrora inú líle nígbà oyún nílò dókítà abiyamọ lẹ́sẹ̀kẹsẹ̀.",
        },
      ],
      infant_fever: [
        {
          name: "Àkóràn tó le nínú ọmọ ọwọ́",
          likelihood: "possible",
          note: "Ara gbígbóná lọ́dọ̀ ọmọ ọwọ́ nílò àyẹ̀wò ilé-ìwòsàn lẹ́sẹ̀kẹsẹ̀.",
        },
      ],
      self_harm: [
        {
          name: "Ìṣòro ìlera ọpọlọ pàjáwìrì",
          likelihood: "common",
          note: "Ìrànlọ́wọ́ kíákíá lè dáàbò bò ọ́ lọ́wọ́lọ́wọ́.",
        },
      ],
    },
    selfHarmHeadline: "Jọ̀wọ́ Wá Ìrànlọ́wọ́ Pàjáwìrì Lẹ́sẹ̀kẹsẹ̀",
    selfHarmSummary:
      "O kò nìkan wà. Pe 112 tàbí 767 báyìí, sọ fún ẹnì kan tó sún mọ́ ọ, tàbí lọ sí ilé-ìwòsàn pàjáwìrì tó sún mọ́ ọ lẹ́sẹ̀kẹsẹ̀.",
    selfHarmAudioScript:
      "O kò nìkan wà, ìrànlọ́wọ́ wà fún ọ báyìí. Jọ̀wọ́ pe 112 tàbí 767 lẹ́sẹ̀kẹsẹ̀ tàbí lọ sí ilé-ìwòsàn pàjáwìrì tó sún mọ́ ọ. Dúró pẹ̀lú ẹnì kan tí o fọkàn tán.",
    selfHarmActions: [
      "Pe 112 tàbí 767 lẹ́sẹ̀kẹsẹ̀, tàbí lọ sí ilé-ìwòsàn pàjáwìrì tó sún mọ́ ọ.",
      "Yẹra fún ohunkóhun tó lè ṣe ọ́ léṣe kí o sì dúró pẹ̀lú ẹnì kan tí o fọkàn tán.",
      "Sọ fún ẹni tó wà lẹ́gbẹ̀ẹ́ rẹ pé o nílò ìrànlọ́wọ́ kíákíá.",
    ],
    selfHarmRedFlagsToWatch: [
      "Ìtara líle láti ṣe ara rẹ léṣe tàbí àìlè wà láìléwu nìkan",
      "Ṣíṣe ètò pàtó tàbí kíkó ohun ìpalára jọ",
      "Ìrẹ̀wẹ̀sì ọkàn tó le gan-an tàbí yíyẹra fún gbogbo ènìyàn",
    ],
    selfHarmSelfCareTips: [
      "Dúró ní ibi tó láàbò pẹ̀lú ọ̀rẹ́, mọ̀lẹ́bí, tàbí alábòójútó — má ṣe dá wà.",
      "Fi ààyè sílẹ̀ láàárín ara rẹ àti ohunkóhun tó lè ṣe ọ́ léṣe.",
      "Mí sílẹ̀ jẹ́ẹ́jẹ́ẹ́ kí o sì pe 112 tàbí 767 lẹ́sẹ̀kẹsẹ̀ fún ìrànlọ́wọ́.",
    ],
  },
  ig: {
    headline: "Chọọ Nlekọta Ahụike Mberede Ugbu A",
    summaryPrefix:
      "Mgbaàmà gị nwere ihe ịdọ aka ná ntị siri ike chọrọ nyocha ụlọ ọgwụ ozugbo:",
    summarySuffix:
      "Gaa ngalaba mberede ụlọ ọgwụ kacha nso ugbu a ma ọ bụ kpọọ 112 ma ọ bụ 767.",
    audioScript:
      "Nke a nwere ike ịbụ ihe mberede ahụike. Biko gaa ngalaba mberede ụlọ ọgwụ kacha nso ozugbo, ma ọ bụ kpọọ 112 ma ọ bụ 767 ugbu a. Echerela ka ọ gafee, ma mee ka mmadụ nọnyere gị.",
    immediateActions: [
      "Kpọọ 112 ma ọ bụ 767 ozugbo, ma ọ bụ gaa ngalaba mberede ụlọ ọgwụ kacha nso ugbu a.",
      "Anyala ụgbọala n'onwe gị — rịọ onye ezinụlọ ma ọ bụ agbata obi ka ọ kpọrọ gị gaa.",
      "Nọdụ ala ma ọ bụ dina ala nke ọma ka ị na-eche njem, tọpụ uwe siri ike.",
      "Were akwụkwọ ọgwụ gị ma ọ bụ kaadị afọ ime gị gaa ụlọ ọgwụ.",
    ],
    redFlagsToWatch: [
      "Nsogbu iku ume na-aka njọ ma ọ bụ enweghị ike ikwu okwu",
      "Ịda mba, oke ụra, ma ọ bụ enweghị nzaghachi",
      "Ọbara ọgbụgba na-abawanye, agbọ ugboro ugboro, ma ọ bụ jijiji",
    ],
    selfCareTips: [
      "Zuo ike nwayọọ n'ọnọdụ dị mfe mgbe ị na-aga ụlọ ọgwụ.",
      "Aṅụla ọgwụ ọ bụla dọkịta edeghị tupu e nyochaa gị.",
      "Erila nri ma ọ bụ ṅụọ mmiri ma ọ bụrụ na anya na-agba gị gburugburu ma ọ bụ na ị na-ada mba.",
    ],
    categoryLabels: {
      cardiac_respiratory: "oke mgbu obi ma ọ bụ nsogbu iku ume",
      severe_bleeding: "ọbara ọgbụgba siri ike nke na-akwụsịghị",
      neurological_stroke: "ịda mba, ihu mgbagọ, ma ọ bụ jijiji",
      pregnancy_emergency: "ihe ịdọ aka ná ntị dị egwu n'ime afọ ime",
      infant_fever: "ahụ ọkụ n'ime nwa ọhụrụ",
      self_harm: "nsogbu uche nke imerụ onwe gị ahụ",
    },
    possibleCauses: {
      cardiac_respiratory: [
        {
          name: "Ihe mberede obi ma ọ bụ iku ume",
          likelihood: "possible",
          note: "Mgbu obi ma ọ bụ ike iku ume chọrọ nyocha ngwa ngwa n'ụlọ ọgwụ.",
        },
      ],
      severe_bleeding: [
        {
          name: "Ọbara ọgbụgba dị egwu",
          likelihood: "possible",
          note: "Ọbara ịgba nke ukwuu nwere ike ime ka ahụ daa mbà ngwa ngwa.",
        },
      ],
      neurological_stroke: [
        {
          name: "Ọrịa strok ma ọ bụ jijiji mberede",
          likelihood: "possible",
          note: "Okwu mgbagwoju anya, ihu mgbagọ, ma ọ bụ ịda mba chọrọ nlekọta ozugbo.",
        },
      ],
      pregnancy_emergency: [
        {
          name: "Ihe mberede afọ ime",
          likelihood: "possible",
          note: "Ọbara ọgbụgba ma ọ bụ oke mgbu afọ n'ime afọ ime chọrọ dọkịta ozugbo.",
        },
      ],
      infant_fever: [
        {
          name: "Ọrịa siri ike n'ime nwa ọhụrụ",
          likelihood: "possible",
          note: "Ahụ ọkụ n'ime nwa ọhụrụ chọrọ nyocha ụlọ ọgwụ ozugbo.",
        },
      ],
      self_harm: [
        {
          name: "Nsogbu ahụike uche dị ngwa",
          likelihood: "common",
          note: "Enyemaka ozugbo sitere n'aka ndị ọkachamara nwere ike ichebe gị.",
        },
      ],
    },
    selfHarmHeadline: "Biko Chọọ Enyemaka Mberede Ugbu A",
    selfHarmSummary:
      "Ị nọghị naanị gị. Kpọọ 112 ma ọ bụ 767 ozugbo, gwa onye ị tụkwasịrị obi nọ gị nso, ma ọ bụ gaa ngalaba mberede ụlọ ọgwụ kacha nso ugbu a.",
    selfHarmAudioScript:
      "Ị nọghị naanị gị, enyemaka dị ugbu a. Biko kpọọ 112 ma ọ bụ 767 ozugbo ma ọ bụ gaa ngalaba mberede ụlọ ọgwụ kacha nso. Nọnyere onye ị tụkwasịrị obi.",
    selfHarmActions: [
      "Kpọọ 112 ma ọ bụ 767 ugbu a, ma ọ bụ gaa ngalaba mberede ụlọ ọgwụ kacha nso.",
      "Wepụ onwe gị n'ihe ọ bụla nwere ike imerụ gị ahụ ma nọnyere onye ị tụkwasịrị obi.",
      "Gwa onye nọ gị nso na ị chọrọ enyemaka ozugbo.",
    ],
    selfHarmRedFlagsToWatch: [
      "Ọchịchọ siri ike imerụ onwe gị ahụ ma ọ bụ enweghị ike ịnọ na nchebe naanị gị",
      "Ịkpa atụmatụ ma ọ bụ ịchịkọta ihe nwere ike imerụ gị ahụ",
      "Mmetụta enweghị olileanya siri ike ma ọ bụ izere ndị mmadụ niile",
    ],
    selfHarmSelfCareTips: [
      "Nọrọ n'ebe dị nchebe na enyi ma ọ bụ onye ezinụlọ — anọla naanị gị.",
      "Wepụ ihe ọ bụla dị nkọ ma ọ bụ nke nwere ike imerụ gị ahụ nso gị.",
      "Kuo ume nwayọọ ma kpọọ 112 ma ọ bụ 767 ozugbo maka enyemaka.",
    ],
  },
  ha: {
    headline: "Nemi Taimakon Gaggawa na Asibiti Yanzu",
    summaryPrefix:
      "Alamun da kuka bayyana suna da alamar haɗari da ke buƙatar ganin likita nan take:",
    summarySuffix:
      "Ku garzaya sashin gaggawa na asibiti mafi kusa yanzu ko ku kira 112 ko 767.",
    audioScript:
      "Wannan na iya zama gaggawar lafiya. Don Allah ku garzaya sashin gaggawa na asibiti mafi kusa nan take, ko ku kira 112 ko 767 yanzu. Kada ku jira, kuma wani ya kasance tare da ku.",
    immediateActions: [
      "Ku kira 112 ko 767 nan take, ko ku je sashin gaggawa na asibiti mafi kusa yanzu.",
      "Kada ku tuƙa mota da kanku — ku nemi ɗan uwa ko maƙwabci ya kai ku.",
      "Ku zauna ko ku kwanta a hankali yayin jiran mota, ku sassauta tufafi masu matsewa.",
      "Ku ɗauki katin asibiti, katin awo, ko magungunan da kuke sha.",
    ],
    redFlagsToWatch: [
      "Ƙaruwar wahalar numfashi ko kasa yin magana",
      "Suma, tsananin kasala, ko rashin amsawa",
      "Ƙaruwar zubar jini, amai akai-akai, ko jijjiga",
    ],
    selfCareTips: [
      "Ku huta a hankali a wurin da ya dace yayin hanyar zuwa asibiti.",
      "Kada ku sha wani magani ba tare da umarnin likita ba kafin a duba ku.",
      "Kada ku ci abinci ko ku sha ruwa idan akwai jiri ko alamar suma.",
    ],
    categoryLabels: {
      cardiac_respiratory: "tsananin ciwon ƙirji ko wahalar numfashi",
      severe_bleeding: "zubar jini mai yawa da ya ƙi tsayawa",
      neurological_stroke: "alamun suma, karkacewar baki, ko jijjiga",
      pregnancy_emergency: "alamun haɗari a lokacin ciki",
      infant_fever: "zazzaɓi ga jariri ƙarami",
      self_harm: "matsalar tunani ta cutar da kai",
    },
    possibleCauses: {
      cardiac_respiratory: [
        {
          name: "Gaggawar zuciya ko huhu",
          likelihood: "possible",
          note: "Ciwon ƙirji ko wahalar numfashi na buƙatar dubawa cikin gaggawa a asibiti.",
        },
      ],
      severe_bleeding: [
        {
          name: "Zubar jini mai tsanani",
          likelihood: "possible",
          note: "Zubar jini mai yawa na iya jawo rauni cikin gaggawa kuma yana buƙatar kulawar asibiti.",
        },
      ],
      neurological_stroke: [
        {
          name: "Shanyewar jiki ko farfaɗiya",
          likelihood: "possible",
          note: "Karkacewar fuska, kasa magana, ko suma suna buƙatar taimakon likita nan take.",
        },
      ],
      pregnancy_emergency: [
        {
          name: "Gaggawar ciki",
          likelihood: "possible",
          note: "Zubar jini ko tsananin ciwon ciki ga mai ciki na buƙatar likita nan take.",
        },
      ],
      infant_fever: [
        {
          name: "Mummunar cuta ga jariri",
          likelihood: "possible",
          note: "Zazzaɓi ga jariri yana buƙatar dubawar asibiti ba tare da bata lokaci ba.",
        },
      ],
      self_harm: [
        {
          name: "Matsalar lafiyar kwakwalwa ta gaggawa",
          likelihood: "common",
          note: "Taimakon gaggawa daga likitoci da amintattu zai kare ku yanzu.",
        },
      ],
    },
    selfHarmHeadline: "Don Allah Nemi Taimakon Gaggawa Yanzu",
    selfHarmSummary:
      "Ba ku kaɗai kuke ba. Ku kira 112 ko 767 nan take, ku yi magana da wanda kuka amince da shi, ko ku je sashin gaggawa na asibiti mafi kusa.",
    selfHarmAudioScript:
      "Ba ku kaɗai kuke ba, akwai taimako yanzu. Don Allah ku kira 112 ko 767 nan take ko ku je sashin gaggawa na asibiti mafi kusa. Ku kasance tare da wanda kuka amince da shi.",
    selfHarmActions: [
      "Ku kira 112 ko 767 yanzu, ko ku je sashin gaggawa na asibiti mafi kusa.",
      "Ku nisanta kanku da duk abin da zai iya cutar da ku kuma ku zauna tare da amintaccen mutum.",
      "Ku sanar da na kusa da ku cewa kuna buƙatar taimakon gaggawa.",
    ],
    selfHarmRedFlagsToWatch: [
      "Ƙaruwar sha'awar cutar da kai ko kasa kasancewa cikin aminci kai kaɗai",
      "Shirya wani shiri ko tattara abubuwan da za su iya cutar da kai",
      "Tsananin yanke ƙauna ko nisanta kanka daga kowa",
    ],
    selfHarmSelfCareTips: [
      "Ku zauna a wuri mai aminci tare da aboki ko ɗan uwa — kada ku zauna ku kaɗai.",
      "Ku nisanta kanku da duk wani abu mai kaifi ko mai haɗari.",
      "Ku ja numfashi a hankali kuma ku kira 112 ko 767 nan take domin samun taimako.",
    ],
  },
};

function createResultId(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `triage-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Builds a complete, localized emergency TriageResult with a clinical-English DoctorSummary
 * when deterministic red-flag rules trigger.
 */
export function buildEmergencyResult(
  intake: SymptomIntake,
  matches: RedFlagMatch[],
): TriageResult {
  const copy = EMERGENCY_COPY[intake.language] ?? EMERGENCY_COPY.en;
  const isSelfHarmOnly =
    matches.length > 0 && matches.every((m) => m.id === "self_harm");

  const localizedReasonList = matches
    .map((m) => copy.categoryLabels[m.id as RedFlagId] ?? m.label)
    .filter((value, index, arr) => arr.indexOf(value) === index);

  const headline = isSelfHarmOnly ? copy.selfHarmHeadline : copy.headline;
  const summary = isSelfHarmOnly
    ? copy.selfHarmSummary
    : `${copy.summaryPrefix} ${localizedReasonList.join(", ")}. ${copy.summarySuffix}`;
  const audioScript = isSelfHarmOnly
    ? copy.selfHarmAudioScript
    : copy.audioScript;
  const immediateActions = isSelfHarmOnly
    ? copy.selfHarmActions
    : copy.immediateActions;
  const redFlagsToWatch = isSelfHarmOnly
    ? copy.selfHarmRedFlagsToWatch
    : copy.redFlagsToWatch;
  const selfCareTips = isSelfHarmOnly
    ? copy.selfHarmSelfCareTips
    : copy.selfCareTips;

  const possibleCauses: PossibleCause[] = [];
  const seenCauseNames = new Set<string>();
  for (const match of matches) {
    const causesForCategory =
      copy.possibleCauses[match.id as RedFlagId] ?? [];
    for (const cause of causesForCategory) {
      if (!seenCauseNames.has(cause.name)) {
        seenCauseNames.add(cause.name);
        possibleCauses.push(cause);
      }
    }
  }
  if (possibleCauses.length === 0) {
    possibleCauses.push(...copy.possibleCauses.cardiac_respiratory);
  }

  // Clinical-English doctorSummary regardless of patient interaction language
  const clinicalFlagLabels = matches.map((m) => m.label);
  const reportedSymptoms = [
    ...intake.selectedChips,
    ...(intake.description.trim()
      ? [`Patient report (${intake.language}): "${intake.description.trim()}"`]
      : []),
  ];

  const chiefComplaint =
    clinicalFlagLabels.length > 0
      ? `Emergency red flag(s) detected: ${clinicalFlagLabels.join("; ")}${
          intake.description.trim()
            ? `. Patient report: "${intake.description.trim()}"`
            : ""
        }`
      : intake.description.trim() || intake.selectedChips.join(", ");

  return {
    id: createResultId(),
    urgency: "emergency",
    language: intake.language,
    headline,
    summary,
    audioScript,
    redFlagsToWatch,
    possibleCauses,
    immediateActions,
    selfCareTips,
    doctorSummary: {
      chiefComplaint,
      onsetAndDuration: intake.duration,
      ageGroup: intake.ageGroup,
      ...(intake.sex ? { sex: intake.sex } : {}),
      severityScore: intake.severity,
      reportedSymptoms:
        reportedSymptoms.length > 0
          ? reportedSymptoms
          : clinicalFlagLabels,
      followupAnswers: [],
      triageLevel: "emergency",
      redFlagsScreened:
        matches.length > 0
          ? matches.map((m) => `${m.label} [${m.matchedPhrase}]`)
          : ["Emergency red-flag override triggered"],
      generatedAt: new Date().toISOString(),
    },
    disclaimer: MEDICAL_DISCLAIMER,
    source: "red-flag-guard",
  };
}
