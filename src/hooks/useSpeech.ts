"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LanguageCode } from "@/types/triage";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

const LANGUAGE_TO_LOCALE: Record<LanguageCode, string> = {
  en: "en-NG",
  pcm: "en-NG",
  yo: "yo-NG",
  ig: "ig-NG",
  ha: "ha-NG",
};

const TTS_RATE = 0.96;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }

  const speechWin = window as SpeechWindow;
  return speechWin.SpeechRecognition ?? speechWin.webkitSpeechRecognition ?? null;
}

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    return null;
  }

  return window.speechSynthesis ?? null;
}

function selectVoice(
  voices: SpeechSynthesisVoice[],
  targetLocale: string,
): SpeechSynthesisVoice | null {
  if (voices.length === 0) {
    return null;
  }

  const normalizedTarget = targetLocale.toLowerCase();
  const targetPrefix = normalizedTarget.split("-")[0];

  const exactMatch = voices.find(
    (voice) => voice.lang.toLowerCase() === normalizedTarget,
  );
  if (exactMatch) {
    return exactMatch;
  }

  const prefixMatch = voices.find((voice) => {
    const lang = voice.lang.toLowerCase();
    return lang === targetPrefix || lang.startsWith(`${targetPrefix}-`);
  });
  if (prefixMatch) {
    return prefixMatch;
  }

  const enNgMatch = voices.find(
    (voice) => voice.lang.toLowerCase() === "en-ng",
  );
  if (enNgMatch) {
    return enNgMatch;
  }

  const enMatch = voices.find((voice) =>
    voice.lang.toLowerCase().startsWith("en"),
  );
  if (enMatch) {
    return enMatch;
  }

  return voices.find((voice) => voice.default) ?? voices[0] ?? null;
}

function mapRecognitionError(errorCode: string): string | null {
  switch (errorCode) {
    case "aborted":
      return null;
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was denied. Please allow mic access or type your symptoms.";
    case "audio-capture":
      return "No microphone was detected. Check your device settings or type your symptoms.";
    case "no-speech":
      return "No speech detected. Please try speaking again.";
    default:
      return "Voice input could not complete. Please try again or type your symptoms.";
  }
}

function teardownRecognition(instance: SpeechRecognitionInstance | null): void {
  if (!instance) {
    return;
  }

  instance.onstart = null;
  instance.onresult = null;
  instance.onerror = null;
  instance.onend = null;
  try {
    instance.abort();
  } catch {
    // Ignore cleanup failures.
  }
}

function teardownUtterance(utterance: SpeechSynthesisUtterance | null): void {
  if (!utterance) {
    return;
  }

  utterance.onstart = null;
  utterance.onend = null;
  utterance.onerror = null;
}

export interface UseSpeechResult {
  isListening: boolean;
  isSpeaking: boolean;
  sttSupported: boolean;
  ttsSupported: boolean;
  error: string | null;
  startListening: (onTranscript: (text: string) => void) => void;
  stopListening: () => void;
  speak: (text: string) => void;
  stopSpeaking: () => void;
}

/**
 * Provides SSR-safe browser speech-to-text and text-to-speech controls
 * tailored to Nigerian English, Pidgin, Yoruba, Igbo, and Hausa locales.
 */
export function useSpeech(language: LanguageCode): UseSpeechResult {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    setSttSupported(getSpeechRecognitionConstructor() !== null);
    setTtsSupported(getSpeechSynthesis() !== null);

    return () => {
      teardownRecognition(recognitionRef.current);
      recognitionRef.current = null;

      teardownUtterance(utteranceRef.current);
      utteranceRef.current = null;

      const synthesis = getSpeechSynthesis();
      if (synthesis) {
        try {
          synthesis.cancel();
        } catch {
          // Ignore cleanup failures.
        }
      }
    };
  }, []);

  const stopListening = useCallback(() => {
    const active = recognitionRef.current;
    if (active) {
      try {
        active.stop();
      } catch {
        // Ignore stop errors if recognition is already idle.
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (onTranscript: (text: string) => void) => {
      const RecognitionCtor = getSpeechRecognitionConstructor();
      if (!RecognitionCtor) {
        setError("Voice input is not supported in this browser.");
        return;
      }

      if (recognitionRef.current) {
        teardownRecognition(recognitionRef.current);
        recognitionRef.current = null;
      }

      setError(null);

      try {
        const recognition = new RecognitionCtor();
        recognition.lang = LANGUAGE_TO_LOCALE[language];
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => {
          setIsListening(true);
        };

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          const chunks: string[] = [];
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            if (result && result.isFinal) {
              const transcript = result[0]?.transcript?.trim();
              if (transcript) {
                chunks.push(transcript);
              }
            }
          }

          if (chunks.length > 0) {
            onTranscript(chunks.join(" "));
          }
        };

        recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
          const message = mapRecognitionError(event.error);
          if (message) {
            setError(message);
          }
          setIsListening(false);
        };

        recognition.onend = () => {
          if (recognitionRef.current === recognition) {
            recognitionRef.current = null;
          }
          setIsListening(false);
        };

        recognitionRef.current = recognition;
        recognition.start();
        setIsListening(true);
      } catch {
        recognitionRef.current = null;
        setIsListening(false);
        setError(
          "Could not start microphone listening. Please check permissions or type your symptoms.",
        );
      }
    },
    [language],
  );

  const stopSpeaking = useCallback(() => {
    teardownUtterance(utteranceRef.current);
    utteranceRef.current = null;

    const synthesis = getSpeechSynthesis();
    if (synthesis) {
      try {
        synthesis.cancel();
      } catch {
        // Ignore cancel errors.
      }
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) {
        return;
      }

      const synthesis = getSpeechSynthesis();
      if (!synthesis) {
        setError("Audio playback is not supported in this browser.");
        return;
      }

      setError(null);

      try {
        teardownUtterance(utteranceRef.current);
        utteranceRef.current = null;
        synthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(trimmed);
        const targetLocale = LANGUAGE_TO_LOCALE[language];
        const voice = selectVoice(synthesis.getVoices(), targetLocale);

        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        } else {
          utterance.lang = targetLocale;
        }
        utterance.rate = TTS_RATE;

        utterance.onstart = () => {
          if (utteranceRef.current !== utterance) {
            return;
          }
          setIsSpeaking(true);
        };

        utterance.onend = () => {
          if (utteranceRef.current !== utterance) {
            return;
          }
          utteranceRef.current = null;
          setIsSpeaking(false);
        };

        utterance.onerror = (event) => {
          if (utteranceRef.current !== utterance) {
            return;
          }
          utteranceRef.current = null;
          setIsSpeaking(false);
          if (event.error !== "canceled" && event.error !== "interrupted") {
            setError("Audio playback could not complete in this browser.");
          }
        };

        utteranceRef.current = utterance;
        synthesis.speak(utterance);
      } catch {
        utteranceRef.current = null;
        setIsSpeaking(false);
        setError("Audio playback could not start in this browser.");
      }
    },
    [language],
  );

  return {
    isListening,
    isSpeaking,
    sttSupported,
    ttsSupported,
    error,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
