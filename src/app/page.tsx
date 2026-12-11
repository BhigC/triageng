"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ClinicFinder } from "@/components/ClinicFinder";
import { DemoPresetBar } from "@/components/DemoPresetBar";
import { DoctorSummaryCard } from "@/components/DoctorSummaryCard";
import { FollowupStep } from "@/components/FollowupStep";
import { Header } from "@/components/Header";
import { HistoryDrawer } from "@/components/HistoryDrawer";
import { SymptomIntakeForm } from "@/components/SymptomIntakeForm";
import { UrgencyBanner } from "@/components/UrgencyBanner";
import { DEMO_PRESETS } from "@/data/demo-presets";
import { buildEmergencyResult, detectRedFlags } from "@/lib/red-flags";
import {
  clearSessions,
  deleteSession,
  loadSessions,
  saveSession,
} from "@/lib/storage";
import {
  SymptomIntakeSchema,
  type FollowupAnswer,
  type FollowupQuestion,
  type LanguageCode,
  type SavedSession,
  type SymptomIntake,
  type TriageResult,
} from "@/types/triage";

type WizardStep = "intake" | "followups" | "result";

interface FollowupsApiResponse {
  emergencyResult?: TriageResult;
  questions?: FollowupQuestion[];
  source?: "gemini" | "fallback" | "red-flag-guard";
  error?: string;
}

function createInitialIntake(language: LanguageCode = "en"): SymptomIntake {
  return {
    language,
    ageGroup: "adult",
    duration: "Today",
    severity: 5,
    selectedChips: [],
    description: "",
  };
}

function scrollToTopSmooth(): void {
  if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

export default function HomePage() {
  const [step, setStep] = useState<WizardStep>("intake");
  const [intake, setIntake] = useState<SymptomIntake>(() =>
    createInitialIntake("en"),
  );
  const [followups, setFollowups] = useState<FollowupQuestion[]>([]);
  const [followupSource, setFollowupSource] = useState<"gemini" | "fallback">(
    "gemini",
  );
  const [result, setResult] = useState<TriageResult | null>(null);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSessions(loadSessions());
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const persistResult = useCallback(
    (targetIntake: SymptomIntake, triageResult: TriageResult) => {
      const session: SavedSession = {
        id: triageResult.id,
        createdAt: triageResult.doctorSummary.generatedAt,
        intake: {
          ...targetIntake,
          selectedChips: [...targetIntake.selectedChips],
        },
        result: triageResult,
      };
      setSessions(saveSession(session));
    },
    [],
  );

  const runAssessment = useCallback(
    async (
      targetIntake: SymptomIntake,
      answers: FollowupAnswer[],
      seq: number,
      signal: AbortSignal,
    ) => {
      const response = await fetch("/api/triage/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intake: targetIntake, answers }),
        signal,
      });

      const payload = (await response.json().catch(() => ({}))) as
        | TriageResult
        | { error?: string };

      if (seq !== requestSeqRef.current || signal.aborted) {
        return;
      }

      if (!response.ok || !("urgency" in payload)) {
        const message =
          "error" in payload && payload.error
            ? payload.error
            : "Could not complete triage assessment. Please try again.";
        setError(message);
        return;
      }

      persistResult(targetIntake, payload);
      setResult(payload);
      setError(null);
      setStep("result");
      scrollToTopSmooth();
    },
    [persistResult],
  );

  const runFollowupsOrEmergency = useCallback(
    async (targetIntake: SymptomIntake) => {
      const validation = SymptomIntakeSchema.safeParse(targetIntake);
      if (!validation.success) {
        setError(
          validation.error.issues[0]?.message ??
            "Please select at least one symptom or describe how you feel.",
        );
        return;
      }

      const redFlagMatches = detectRedFlags(targetIntake);
      if (redFlagMatches.length > 0) {
        abortControllerRef.current?.abort();
        requestSeqRef.current += 1;
        const emergency = buildEmergencyResult(targetIntake, redFlagMatches);
        persistResult(targetIntake, emergency);
        setFollowups([]);
        setResult(emergency);
        setIsLoading(false);
        setError(null);
        setStep("result");
        scrollToTopSmooth();
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/triage/followups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(targetIntake),
          signal: controller.signal,
        });

        const data = (await response
          .json()
          .catch(() => ({}))) as FollowupsApiResponse;

        if (seq !== requestSeqRef.current || controller.signal.aborted) {
          return;
        }

        if (!response.ok) {
          setError(
            data.error ?? "Unable to process your symptoms right now. Please try again.",
          );
          return;
        }

        if (data.emergencyResult) {
          persistResult(targetIntake, data.emergencyResult);
          setFollowups([]);
          setResult(data.emergencyResult);
          setStep("result");
          scrollToTopSmooth();
          return;
        }

        const nextQuestions = Array.isArray(data.questions)
          ? data.questions
          : [];
        if (nextQuestions.length > 0) {
          setFollowups(nextQuestions);
          setFollowupSource(data.source === "gemini" ? "gemini" : "fallback");
          setStep("followups");
          scrollToTopSmooth();
          return;
        }

        await runAssessment(targetIntake, [], seq, controller.signal);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (seq === requestSeqRef.current) {
          setError(
            "Network error while checking symptoms. Please check your connection and try again.",
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [persistResult, runAssessment],
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const preset = DEMO_PRESETS.find((item) => item.id === presetId);
      if (!preset) {
        return;
      }

      const nextIntake: SymptomIntake = {
        ...preset.intake,
        selectedChips: [...preset.intake.selectedChips],
      };

      setIntake(nextIntake);
      setError(null);
      void runFollowupsOrEmergency(nextIntake);
    },
    [runFollowupsOrEmergency],
  );

  const handleCompleteFollowups = useCallback(
    async (answers: FollowupAnswer[]) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      setIsLoading(true);
      setError(null);

      try {
        await runAssessment(intake, answers, seq, controller.signal);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (seq === requestSeqRef.current) {
          setError(
            "Network error while preparing your triage guidance. Please try again.",
          );
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [intake, runAssessment],
  );

  const handleIntakeChange = useCallback((next: SymptomIntake) => {
    setIntake(next);
    setError((prev) => (prev ? null : prev));
  }, []);

  const handleLanguageChange = useCallback((lang: LanguageCode) => {
    setIntake((prev) => ({ ...prev, language: lang }));
  }, []);

  const handleReset = useCallback(() => {
    abortControllerRef.current?.abort();
    requestSeqRef.current += 1;
    setIsLoading(false);
    setError(null);
    setFollowups([]);
    setResult(null);
    setStep("intake");
    setIntake((prev) => createInitialIntake(prev.language));
    scrollToTopSmooth();
  }, []);

  const handleSelectHistorySession = useCallback((session: SavedSession) => {
    abortControllerRef.current?.abort();
    requestSeqRef.current += 1;
    setIsLoading(false);
    setError(null);
    setFollowups([]);
    setIntake({
      ...session.intake,
      selectedChips: [...session.intake.selectedChips],
    });
    setResult(session.result);
    setStep("result");
    setIsHistoryOpen(false);
    scrollToTopSmooth();
  }, []);

  const handleDeleteHistorySession = useCallback((id: string) => {
    setSessions(deleteSession(id));
  }, []);

  const handleClearAllHistory = useCallback(() => {
    clearSessions();
    setSessions([]);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-ground text-ink">
      <Header
        language={step === "result" && result ? result.language : intake.language}
        onLanguageChange={handleLanguageChange}
        languageLocked={step !== "intake"}
        historyCount={sessions.length}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onReset={handleReset}
      />

      <main
        className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 ${
          step === "result" ? "max-w-6xl" : "max-w-4xl"
        }`}
      >
        {step === "intake" && (
          <div className="space-y-5">
            <DemoPresetBar
              onSelectPreset={handleSelectPreset}
              disabled={isLoading}
            />
            <SymptomIntakeForm
              intake={intake}
              onChange={handleIntakeChange}
              onSubmit={() => void runFollowupsOrEmergency(intake)}
              isLoading={isLoading}
              error={error}
            />
          </div>
        )}

        {step === "followups" && (
          <FollowupStep
            language={intake.language}
            questions={followups}
            source={followupSource}
            onBack={() => {
              abortControllerRef.current?.abort();
              requestSeqRef.current += 1;
              setIsLoading(false);
              setError(null);
              setStep("intake");
            }}
            onComplete={(answers) => void handleCompleteFollowups(answers)}
            isLoading={isLoading}
            error={error}
          />
        )}

        {step === "result" && result && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 print:block">
              <div className="no-print lg:col-span-7">
                <UrgencyBanner result={result} onStartNew={handleReset} />
              </div>
              <div className="lg:sticky lg:top-24 lg:col-span-5 print:static">
                <DoctorSummaryCard result={result} />
              </div>
            </div>

            <ClinicFinder urgency={result.urgency} />
          </div>
        )}
      </main>

      <HistoryDrawer
        isOpen={isHistoryOpen}
        sessions={sessions}
        onClose={() => setIsHistoryOpen(false)}
        onSelect={handleSelectHistorySession}
        onDelete={handleDeleteHistorySession}
        onClearAll={handleClearAllHistory}
      />
    </div>
  );
}
