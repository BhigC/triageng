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
const MAX_RECORDING_MS = 25_000;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }

  const speechWin = window as SpeechWindow;
  return speechWin.SpeechRecognition ?? speechWin.webkitSpeechRecognition ?? null;
}

function hasMediaRecorderSupport(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === "undefined") {
    return "audio/webm";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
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
    case "network":
      return "Browser speech service is unavailable in this browser. Please type your symptoms or try Chrome/Safari.";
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
  isTranscribing: boolean;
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
 * Provides SSR-safe browser speech-to-text (MediaRecorder + Gemini multimodal audio
 * with Web Speech fallback) and text-to-speech controls for Nigerian languages.
 */
export function useSpeech(language: LanguageCode): UseSpeechResult {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const releaseMediaStream = useCallback(() => {
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    setSttSupported(
      hasMediaRecorderSupport() || getSpeechRecognitionConstructor() !== null,
    );
    setTtsSupported(getSpeechSynthesis() !== null);

    return () => {
      teardownRecognition(recognitionRef.current);
      recognitionRef.current = null;

      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.ondataavailable = null;
          recorderRef.current.onstop = null;
          recorderRef.current.onerror = null;
          recorderRef.current.stop();
        } catch {
          // Ignore cleanup errors.
        }
      }
      recorderRef.current = null;
      releaseMediaStream();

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
  }, [releaseMediaStream]);

  const startWebSpeechFallback = useCallback(
    (onTranscript: (text: string) => void, localeOverride?: string) => {
      const RecognitionCtor = getSpeechRecognitionConstructor();
      if (!RecognitionCtor) {
        setError("Voice input is not supported in this browser. Please type your symptoms.");
        return;
      }

      if (recognitionRef.current) {
        teardownRecognition(recognitionRef.current);
        recognitionRef.current = null;
      }

      try {
        const recognition = new RecognitionCtor();
        const targetLocale = localeOverride ?? LANGUAGE_TO_LOCALE[language];
        recognition.lang = targetLocale;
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
          if (
            event.error === "language-not-supported" &&
            targetLocale !== "en-NG"
          ) {
            teardownRecognition(recognition);
            recognitionRef.current = null;
            startWebSpeechFallback(onTranscript, "en-NG");
            return;
          }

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

  const stopListening = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        releaseMediaStream();
      }
    }

    const active = recognitionRef.current;
    if (active) {
      try {
        active.stop();
      } catch {
        // Ignore stop errors if recognition is already idle.
      }
    }
    setIsListening(false);
  }, [releaseMediaStream]);

  const startListening = useCallback(
    (onTranscript: (text: string) => void) => {
      setError(null);

      if (!hasMediaRecorderSupport()) {
        startWebSpeechFallback(onTranscript);
        return;
      }

      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
        return;
      }

      void (async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamRef.current = stream;
          chunksRef.current = [];

          const mimeType = pickRecorderMimeType();
          const recorder = mimeType
            ? new MediaRecorder(stream, { mimeType })
            : new MediaRecorder(stream);

          recorder.ondataavailable = (e: BlobEvent) => {
            if (e.data && e.data.size > 0) {
              chunksRef.current.push(e.data);
            }
          };

          recorder.onerror = () => {
            releaseMediaStream();
            recorderRef.current = null;
            setIsListening(false);
            setError("Recording stopped unexpectedly. Please try again or type your symptoms.");
          };

          recorder.onstop = async () => {
            const audioBlob = new Blob(chunksRef.current, {
              type: recorder.mimeType || mimeType || "audio/webm",
            });
            chunksRef.current = [];
            recorderRef.current = null;
            releaseMediaStream();
            setIsListening(false);

            if (audioBlob.size < 256) {
              setError("No speech detected. Hold or speak clearly, then tap Stop listening.");
              return;
            }

            setIsTranscribing(true);
            try {
              const formData = new FormData();
              formData.append("audio", audioBlob, "symptoms.webm");
              formData.append("language", language);

              const res = await fetch("/api/triage/transcribe", {
                method: "POST",
                body: formData,
              });
              const data = (await res.json()) as {
                transcript?: string;
                error?: string;
              };

              if (!res.ok) {
                throw new Error(
                  data.error ?? "Voice transcription failed. Please type your symptoms.",
                );
              }

              const transcript = data.transcript?.trim() ?? "";
              if (!transcript) {
                setError("No speech detected. Please speak clearly and try again.");
              } else {
                onTranscript(transcript);
              }
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : "Could not transcribe voice recording. Please type your symptoms.",
              );
            } finally {
              setIsTranscribing(false);
            }
          };

          recorderRef.current = recorder;
          recorder.start();
          setIsListening(true);

          maxTimerRef.current = setTimeout(() => {
            if (recorderRef.current && recorderRef.current.state !== "inactive") {
              recorderRef.current.stop();
            }
          }, MAX_RECORDING_MS);
        } catch (err) {
          releaseMediaStream();
          setIsListening(false);
          const errName = err instanceof Error ? err.name : "";
          if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
            setError(
              "Microphone permission was denied. Please allow mic access in your browser or type your symptoms.",
            );
          } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
            setError(
              "No microphone was detected. Check your device settings or type your symptoms.",
            );
          } else {
            startWebSpeechFallback(onTranscript);
          }
        }
      })();
    },
    [language, releaseMediaStream, startWebSpeechFallback],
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
    isTranscribing,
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
