import type { LanguageCode, SymptomIntake } from "@/types/triage";

/** Human-readable display labels for supported Nigerian languages. */
export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: "English",
  pcm: "Pidgin",
  yo: "Yorùbá",
  ig: "Igbo",
  ha: "Hausa",
};

export interface SymptomChip {
  id: string;
  canonical: string;
  labels: Record<LanguageCode, string>;
}

/** Twelve core clinical symptom chips localized across all five Nigerian languages. */
export const SYMPTOM_CHIPS: SymptomChip[] = [
  {
    id: "fever",
    canonical: "Fever",
    labels: {
      en: "Fever",
      pcm: "Hot body",
      yo: "Ibà",
      ig: "Ahụ ọkụ",
      ha: "Zazzaɓi",
    },
  },
  {
    id: "headache",
    canonical: "Headache",
    labels: {
      en: "Headache",
      pcm: "Headache",
      yo: "Orí fífọ́",
      ig: "Isi ọwụwa",
      ha: "Ciwon kai",
    },
  },
  {
    id: "chills",
    canonical: "Chills / Shivering",
    labels: {
      en: "Chills / Shivering",
      pcm: "Cold / Shivering",
      yo: "Òtútù / Ìgbọ̀nrìrì",
      ig: "Oyi / Ịma jijiji",
      ha: "Sanyi / Rawar jiki",
    },
  },
  {
    id: "body_weakness",
    canonical: "Body Weakness",
    labels: {
      en: "Body Weakness",
      pcm: "Body weak",
      yo: "Àárẹ̀ ara",
      ig: "Adịghị ike ahụ",
      ha: "Kasala / Rashin ƙarfi",
    },
  },
  {
    id: "cough",
    canonical: "Cough",
    labels: {
      en: "Cough",
      pcm: "Cough",
      yo: "Ikọ́",
      ig: "Ụkwara",
      ha: "Tari",
    },
  },
  {
    id: "chest_pain",
    canonical: "Chest Pain",
    labels: {
      en: "Chest Pain",
      pcm: "Chest pain",
      yo: "Àyà ríro",
      ig: "Obi mgbu",
      ha: "Ciwon ƙirji",
    },
  },
  {
    id: "stomach_pain",
    canonical: "Stomach Pain",
    labels: {
      en: "Stomach Pain",
      pcm: "Belle pain",
      yo: "Inú ríro",
      ig: "Afọ mgbu",
      ha: "Ciwon ciki",
    },
  },
  {
    id: "vomiting",
    canonical: "Vomiting",
    labels: {
      en: "Vomiting",
      pcm: "Dey vomit",
      yo: "Èébì",
      ig: "Ọgbụgbọ",
      ha: "Amai",
    },
  },
  {
    id: "diarrhea",
    canonical: "Diarrhea",
    labels: {
      en: "Diarrhea",
      pcm: "Running belle",
      yo: "Ìgbẹ́ gbuuru",
      ig: "Afọ ọsịsa",
      ha: "Gudawa",
    },
  },
  {
    id: "dizziness",
    canonical: "Dizziness",
    labels: {
      en: "Dizziness",
      pcm: "Eye dey turn me",
      yo: "Òòyì",
      ig: "Isi gbara gburugburu",
      ha: "Jiri",
    },
  },
  {
    id: "skin_rash",
    canonical: "Skin Rash",
    labels: {
      en: "Skin Rash",
      pcm: "Body rash",
      yo: "Ìgbóná ara / Èélá",
      ig: "Ọkọ akpụkpọ ahụ",
      ha: "Kuraje a fata",
    },
  },
  {
    id: "pregnancy_concern",
    canonical: "Pregnancy Concern",
    labels: {
      en: "Pregnancy Concern",
      pcm: "Belle / Pregnancy wahala",
      yo: "Ìṣòro oyún",
      ig: "Nsogbu afọ ime",
      ha: "Matsalar ciki / Juna biyu",
    },
  },
];

export interface LocalizedUiCopy {
  heroTitle: string;
  heroSubtitle: string;
  startButton: string;
  listeningLabel: string;
  voiceButton: string;
  durationLabel: string;
  severityLabel: string;
  symptomsLabel: string;
  descriptionPlaceholder: string;
}

/** Authentic Nigerian-language UI strings for the symptom intake flow. */
export const UI_COPY: Record<LanguageCode, LocalizedUiCopy> = {
  en: {
    heroTitle: "Understand your symptoms in seconds",
    heroSubtitle:
      "Fast, safe health guidance in English, Pidgin, Yorùbá, Igbo, and Hausa — with nearby Nigerian hospitals and a doctor-ready summary.",
    startButton: "Check Symptoms",
    listeningLabel: "Listening… speak clearly",
    voiceButton: "Speak Symptoms",
    durationLabel: "How long has this been happening?",
    severityLabel: "How severe does it feel? (1–10)",
    symptomsLabel: "Select your symptoms",
    descriptionPlaceholder:
      "Describe how you feel in your own words (for example: fever since yesterday, headache, or chest tightness)...",
  },
  pcm: {
    heroTitle: "Check how your body dey do you sharp-sharp",
    heroSubtitle:
      "Quick, safe health advice for Pidgin, English, Yorùbá, Igbo, and Hausa — plus hospital wey near you and summary wey doctor fit read.",
    startButton: "Check My Body",
    listeningLabel: "I dey hear you… talk well",
    voiceButton: "Talk Your Sickness",
    durationLabel: "How long e don start?",
    severityLabel: "How e strong reach? (1–10)",
    symptomsLabel: "Pick wetin dey worry you",
    descriptionPlaceholder:
      "Explain how your body dey do you for your own words (like: hot body since two days, cold, or chest pain)...",
  },
  yo: {
    heroTitle: "Ṣàyẹ̀wò àìsàn rẹ ní kíákíá",
    heroSubtitle:
      "Ìtọ́sọ́nà ìlera tó péye ní Yorùbá, Èdè Gẹ̀ẹ́sì, Pidgin, Igbo, àti Hausa — pẹ̀lú ilé-ìwòsàn tó sún mọ́ ọ àti àkópọ̀ fún dókítà.",
    startButton: "Ṣàyẹ̀wò Àìsàn",
    listeningLabel: "Ó ń gbọ́… sọ̀rọ̀ kedere",
    voiceButton: "Sọ Àìsàn Rẹ",
    durationLabel: "Ó ti tó ìgbà wo tí ó ti bẹ̀rẹ̀?",
    severityLabel: "Báwo ni ó ṣe le tó? (1–10)",
    symptomsLabel: "Yan àwọn àmì àìsàn rẹ",
    descriptionPlaceholder:
      "Ṣàlàyé bí ara rẹ ṣe ń ṣe ọ́ ní èdè tìrẹ (bí àpẹẹrẹ: ibà láti àná, orí fífọ́, tàbí ikọ́)...",
  },
  ig: {
    heroTitle: "Lelee mgbaàmà ahụ gị ozugbo",
    heroSubtitle:
      "Ndụmọdụ ahụike dị nchebe n'asụsụ Igbo, Bekee, Pidgin, Yorùbá, na Hausa — tinyere ụlọọgwụ dị nso na nchịkọta maka dọkịta.",
    startButton: "Lelee Mgbaàmà",
    listeningLabel: "Ọ na-ege ntị… kwuo nke ọma",
    voiceButton: "Kwuo Otú Ọ Dị Gị",
    durationLabel: "Ogologo oge ole ka ọ malitere?",
    severityLabel: "Olee otú o siri sie ike? (1–10)",
    symptomsLabel: "Họrọ mgbaàmà gị",
    descriptionPlaceholder:
      "Kọwaa otú ahụ dị gị n'okwu gị (dịka ọmụmaatụ: ahụ ọkụ kemgbe ụnyaahụ, isi ọwụwa, maọbụ ụkwara)...",
  },
  ha: {
    heroTitle: "Duba alamomin rashin lafiya cikin sauri",
    heroSubtitle:
      "Shawarar lafiya mai inganci cikin Hausa, Turanci, Pidgin, Yorùbá, da Igbo — tare da asibitoci mafi kusa da taƙaitaccen bayani ga likita.",
    startButton: "Duba Alamomi",
    listeningLabel: "Ana saurare… yi magana a fili",
    voiceButton: "Faɗi Yadda Kake Ji",
    durationLabel: "Tun yaushe hakan ya fara?",
    severityLabel: "Yaya tsananin abin yake? (1–10)",
    symptomsLabel: "Zaɓi alamomin da kake ji",
    descriptionPlaceholder:
      "Bayyana yadda jikinka yake yi da kalamanka (misali: zazzaɓi tun jiya, ciwon kai, ko tari)...",
  },
};

export interface DemoPreset {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  intake: SymptomIntake;
}

/** Three curated Judge Demo presets covering Clinic, Emergency, and Safe Home Care paths. */
export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "pidgin-fever-chills",
    badge: "Pidgin · Clinic",
    title: "Fever & Chills (Malaria Check)",
    subtitle: "2–3 days hot body & night shivering → Clinic (24–48h)",
    intake: {
      language: "pcm",
      ageGroup: "adult",
      sex: "male",
      duration: "2–3 days",
      severity: 7,
      selectedChips: ["Fever", "Chills / Shivering", "Headache"],
      description:
        "Since two days now my body just dey hot, cold dey catch me for night and my head dey bang.",
    },
  },
  {
    id: "english-chest-emergency",
    badge: "English · Emergency",
    title: "Crushing Chest Pain & Shortness of Breath",
    subtitle: "Red-flag override → Emergency Care & 112/767",
    intake: {
      language: "en",
      ageGroup: "older_adult",
      sex: "male",
      duration: "Just started (< 1 hour)",
      severity: 9,
      selectedChips: ["Chest Pain", "Dizziness"],
      description:
        "Sudden crushing chest pain spreading to my left arm with difficulty breathing and sweating.",
    },
  },
  {
    id: "yoruba-mild-cold",
    badge: "Yorùbá · Home Care",
    title: "Mild Cold & Headache",
    subtitle: "Low severity upper-respiratory symptoms → Safe Home Care",
    intake: {
      language: "yo",
      ageGroup: "adult",
      sex: "female",
      duration: "1–2 days",
      severity: 3,
      selectedChips: ["Cough", "Headache"],
      description:
        "Imú mi dí díẹ̀, ikọ́ fẹ́ẹ́rẹ́fẹ́ àti orí fífọ́ díẹ̀ láti àná.",
    },
  },
];
