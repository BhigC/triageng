"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import type {
  FollowupAnswer,
  FollowupQuestion,
  LanguageCode,
} from "@/types/triage";

export interface FollowupStepProps {
  language: LanguageCode;
  questions: FollowupQuestion[];
  source?: "gemini" | "fallback";
  onBack: () => void;
  onComplete: (answers: FollowupAnswer[]) => void;
  isLoading: boolean;
  error?: string | null;
}

interface QuestionDraft {
  selectedOption: string;
  customText: string;
}

const FOLLOWUP_COPY: Record<
  LanguageCode,
  {
    title: string;
    subtitle: string;
    customPlaceholder: string;
  }
> = {
  en: {
    title: "A few quick clarifying questions",
    subtitle:
      "Select the closest answer for each question, or type a short detail in your own words.",
    customPlaceholder: "Or type your own short answer…",
  },
  pcm: {
    title: "Small follow-up questions",
    subtitle:
      "Pick the answer wey close pass for each question, or write small note.",
    customPlaceholder: "Or write your own short answer…",
  },
  yo: {
    title: "Àwọn ìbéèrè ìtọ́sọ́nà díẹ̀",
    subtitle:
      "Yan ìdáhùn tó sún mọ́ jù fún ìbéèrè kọ̀ọ̀kan, tàbí kí o kọ ìdáhùn kúkúrú.",
    customPlaceholder: "Tàbí kọ ìdáhùn kúkúrú tìrẹ…",
  },
  ig: {
    title: "Ajụjụ nkọwa ole na ole",
    subtitle:
      "Họrọ azịza kacha dabara maka ajụjụ nke ọ bụla, maọbụ dee obere azịza gị.",
    customPlaceholder: "Maọbụ dee obere azịza gị…",
  },
  ha: {
    title: "Ƙananan tambayoyin ƙarin bayani",
    subtitle:
      "Zaɓi amsar da ta fi dacewa ga kowace tambaya, ko ka rubuta taka gajeriyar amsa.",
    customPlaceholder: "Ko ka rubuta gajeriyar amsarka…",
  },
};

function getEffectiveAnswer(draft?: QuestionDraft): string {
  if (!draft) {
    return "";
  }
  const custom = draft.customText.trim();
  if (custom.length > 0) {
    return custom;
  }
  return draft.selectedOption.trim();
}

/**
 * Step 2 structured clinical follow-up sheet rendering 2–3 clarifying questions
 * with quick-answer option pills and optional short-answer inputs.
 */
export function FollowupStep({
  language,
  questions,
  source = "gemini",
  onBack,
  onComplete,
  isLoading,
  error,
}: FollowupStepProps) {
  const copy = FOLLOWUP_COPY[language];
  const baseId = useId();
  const [drafts, setDrafts] = useState<Record<string, QuestionDraft>>({});

  const questionsKey = useMemo(
    () => questions.map((q) => `${q.id}:${q.question}`).join("|"),
    [questions],
  );

  useEffect(() => {
    setDrafts({});
  }, [questionsKey]);

  const answeredCount = questions.filter(
    (question) => getEffectiveAnswer(drafts[question.id]).length > 0,
  ).length;
  const allAnswered =
    questions.length === 0 || answeredCount === questions.length;

  const handleSelectOption = (questionId: string, option: string) => {
    setDrafts((prev) => {
      const current = prev[questionId];
      const nextOption = current?.selectedOption === option ? "" : option;
      return {
        ...prev,
        [questionId]: {
          selectedOption: nextOption,
          customText: "",
        },
      };
    });
  };

  const handleCustomTextChange = (questionId: string, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [questionId]: {
        selectedOption: "",
        customText: value,
      },
    }));
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!allAnswered || isLoading) {
      return;
    }

    const answers: FollowupAnswer[] = questions
      .map((question) => ({
        question: question.question,
        answer: getEffectiveAnswer(drafts[question.id]),
      }))
      .filter((item) => item.answer.length > 0);

    onComplete(answers);
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl border border-border-subtle bg-surface shadow-[0_8px_28px_rgba(15,23,42,0.05)]"
    >
      {/* Inline Back button + Step 2 of 2 progress */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4 sm:px-7">
        <button
          type="button"
          onClick={onBack}
          disabled={isLoading}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3.5 py-2 text-sm font-medium text-ink transition-colors hover:border-border-strong hover:bg-ground disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ArrowLeft
            className="h-4 w-4 text-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="hidden text-xs text-muted sm:inline">
            {source === "fallback"
              ? "Standard clinical guide"
              : "Tailored follow-up"}
          </span>
          <span className="rounded-full border border-primary/20 bg-primary-tint px-3 py-1 font-sans text-xs font-semibold tabular-nums text-primary">
            Step 2 of 2
          </span>
        </div>
      </div>

      {/* Heading */}
      <div className="border-b border-border-subtle px-5 py-5 sm:px-7">
        <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-ink text-balance">
          {copy.title}
        </h1>
        <p className="mt-1.5 max-w-[65ch] text-base leading-relaxed text-muted">
          {copy.subtitle}
        </p>
      </div>

      {/* Clarifying questions */}
      <div className="divide-y divide-border-subtle">
        {questions.map((question, index) => {
          const draft = drafts[question.id] ?? {
            selectedOption: "",
            customText: "",
          };
          const effectiveAnswer = getEffectiveAnswer(draft);
          const isAnswered = effectiveAnswer.length > 0;
          const questionGroupId = `${baseId}-q-${question.id}`;
          const customInputId = `${baseId}-input-${question.id}`;

          return (
            <div key={question.id} className="px-5 py-5 sm:px-7 sm:py-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums transition-colors ${
                      isAnswered
                        ? "bg-primary text-white"
                        : "border border-border-strong bg-ground text-muted"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <h2
                    id={questionGroupId}
                    className="font-display text-base font-semibold leading-snug text-ink sm:text-lg"
                  >
                    {question.question}
                  </h2>
                </div>

                {isAnswered && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-home-bg px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle2
                      className="h-3.5 w-3.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>Answered</span>
                  </span>
                )}
              </div>

              <div
                role="group"
                aria-labelledby={questionGroupId}
                className="mt-3.5 flex flex-wrap gap-2 sm:pl-9"
              >
                {question.options.map((option) => {
                  const isSelected = draft.selectedOption === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={isLoading}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectOption(question.id, option)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-left text-sm transition-all disabled:cursor-not-allowed disabled:opacity-55 ${
                        isSelected
                          ? "border-primary bg-primary-tint font-semibold text-primary"
                          : "border-border-subtle bg-surface font-medium text-ink hover:border-border-strong hover:bg-ground"
                      }`}
                    >
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={2.25}
                          aria-hidden="true"
                        />
                      )}
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 sm:pl-9">
                <label htmlFor={customInputId} className="sr-only">
                  Custom answer for {question.question}
                </label>
                <input
                  id={customInputId}
                  type="text"
                  value={draft.customText}
                  disabled={isLoading}
                  placeholder={copy.customPlaceholder}
                  onChange={(event) =>
                    handleCustomTextChange(question.id, event.target.value)
                  }
                  className="min-h-[44px] w-full rounded-xl border border-border-subtle bg-ground/60 px-3.5 py-2 text-sm text-ink placeholder:text-[#5B687A] transition-colors focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Completion footer */}
      <div className="space-y-3.5 rounded-b-2xl border-t border-border-subtle bg-ground/40 px-5 py-5 sm:px-7">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-emergency-bg px-4 py-3 text-sm font-medium text-red-700"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}

        {questions.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs text-muted sm:text-sm">
            <span>
              {allAnswered
                ? "All follow-up questions answered"
                : "Select or enter an answer for each question to continue"}
            </span>
            <span className="font-mono font-semibold tabular-nums text-ink">
              {answeredCount}/{questions.length}
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={!allAnswered || isLoading}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-base font-semibold text-white shadow-[0_2px_8px_rgba(15,118,110,0.22)] transition-all hover:bg-primary-hover active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
        >
          {isLoading ? (
            <>
              <Loader2
                className="h-5 w-5 animate-spin"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Preparing triage result…</span>
            </>
          ) : (
            <>
              <span>Get Triage Result</span>
              <ArrowRight
                className="h-4 w-4"
                strokeWidth={2}
                aria-hidden="true"
              />
            </>
          )}
        </button>

        <p className="flex items-start justify-center gap-2 text-xs leading-relaxed text-muted sm:items-center">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-primary sm:mt-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>
            Your answers refine our non-diagnostic guidance and clinician
            handoff summary.
          </span>
        </p>
      </div>
    </form>
  );
}
