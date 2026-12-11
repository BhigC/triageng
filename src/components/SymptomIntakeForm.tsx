"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Loader2,
  Mic,
  MicOff,
  ShieldCheck,
  Square,
} from "lucide-react";
import { LANGUAGE_LABELS, SYMPTOM_CHIPS, UI_COPY } from "@/data/demo-presets";
import { useSpeech } from "@/hooks/useSpeech";
import type { AgeGroup, SexOption, SymptomIntake } from "@/types/triage";

export interface SymptomIntakeFormProps {
  intake: SymptomIntake;
  onChange: (next: SymptomIntake) => void;
  onSubmit: () => void;
  isLoading: boolean;
  error?: string | null;
}

const AGE_GROUP_OPTIONS: { value: AgeGroup; label: string }[] = [
  { value: "infant", label: "Infant <1y" },
  { value: "child", label: "Child 1–17" },
  { value: "adult", label: "Adult 18–64" },
  { value: "older_adult", label: "Older Adult 65+" },
];

const SEX_OPTIONS: { value: SexOption; label: string }[] = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

const STANDARD_DURATION_OPTIONS = [
  "Today",
  "2–3 days",
  "4–7 days",
  "Over a week",
];

function getSeverityMeta(severity: number): {
  label: "Mild" | "Moderate" | "Severe";
  accent: string;
  badgeClass: string;
} {
  if (severity <= 3) {
    return {
      label: "Mild",
      accent: "#047857",
      badgeClass: "border-emerald-200 bg-home-bg text-emerald-800",
    };
  }
  if (severity <= 6) {
    return {
      label: "Moderate",
      accent: "#B45309",
      badgeClass: "border-amber-200 bg-clinic-bg text-amber-800",
    };
  }
  return {
    label: "Severe",
    accent: "#DC2626",
    badgeClass: "border-red-200 bg-emergency-bg text-red-700",
  };
}

/**
 * Step 1 structured clinical symptom intake sheet with localized chips,
 * patient demographics, severity scale, and integrated voice dictation.
 */
export function SymptomIntakeForm({
  intake,
  onChange,
  onSubmit,
  isLoading,
  error,
}: SymptomIntakeFormProps) {
  const copy = UI_COPY[intake.language];
  const speech = useSpeech(intake.language);

  const ageLabelId = useId();
  const sexLabelId = useId();
  const durationLabelId = useId();
  const severityInputId = useId();
  const chipsLabelId = useId();
  const descriptionId = useId();

  const latestIntakeRef = useRef(intake);
  const latestOnChangeRef = useRef(onChange);
  latestIntakeRef.current = intake;
  latestOnChangeRef.current = onChange;

  const prevLanguageRef = useRef(intake.language);
  const { isListening, stopListening } = speech;

  useEffect(() => {
    if (prevLanguageRef.current !== intake.language) {
      prevLanguageRef.current = intake.language;
      if (isListening) {
        stopListening();
      }
    }
  }, [intake.language, isListening, stopListening]);

  const clampedSeverity = Math.min(10, Math.max(1, intake.severity));
  const severityMeta = getSeverityMeta(clampedSeverity);
  const sliderPct = ((clampedSeverity - 1) / 9) * 100;

  const trackStyle: CSSProperties = {
    background: `linear-gradient(to right, ${severityMeta.accent} 0%, ${severityMeta.accent} ${sliderPct}%, #E7E5E4 ${sliderPct}%, #E7E5E4 100%)`,
  };

  const sliderStyle = {
    "--slider-accent": severityMeta.accent,
  } as CSSProperties;

  const durationOptions =
    intake.duration.trim().length > 0 &&
    !STANDARD_DURATION_OPTIONS.includes(intake.duration)
      ? [intake.duration, ...STANDARD_DURATION_OPTIONS]
      : STANDARD_DURATION_OPTIONS;

  const hasSymptomInput =
    intake.selectedChips.length > 0 || intake.description.trim().length > 0;
  const canSubmit = !isLoading && hasSymptomInput;

  const toggleChip = (canonical: string) => {
    const exists = intake.selectedChips.includes(canonical);
    const nextChips = exists
      ? intake.selectedChips.filter((item) => item !== canonical)
      : [...intake.selectedChips, canonical];
    onChange({ ...intake, selectedChips: nextChips });
  };

  const handleVoiceToggle = () => {
    if (speech.isListening) {
      speech.stopListening();
      return;
    }

    speech.startListening((transcript) => {
      const cleanTranscript = transcript.trim();
      if (!cleanTranscript) {
        return;
      }

      const current = latestIntakeRef.current;
      const existing = current.description.trimEnd();
      const nextDescription =
        existing.length > 0 ? `${existing} ${cleanTranscript}` : cleanTranscript;

      latestOnChangeRef.current({
        ...current,
        description: nextDescription,
      });
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }
    if (speech.isListening) {
      speech.stopListening();
    }
    onSubmit();
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl border border-border-subtle bg-surface shadow-[0_8px_28px_rgba(15,23,42,0.05)]"
    >
      {/* Hero heading */}
      <div className="border-b border-border-subtle px-5 pt-6 pb-5 sm:px-7 sm:pt-7 sm:pb-6">
        <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-ink text-balance sm:text-[1.875rem]">
          {copy.heroTitle}
        </h1>
        <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-muted">
          {copy.heroSubtitle}
        </p>
      </div>

      {/* Patient context: age, optional sex, duration, severity */}
      <div className="space-y-5 border-b border-border-subtle px-5 py-5 sm:px-7">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span
              id={ageLabelId}
              className="mb-2 block text-sm font-semibold text-ink"
            >
              Age group
            </span>
            <div
              role="group"
              aria-labelledby={ageLabelId}
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-border-subtle bg-ground p-1 sm:grid-cols-4"
            >
              {AGE_GROUP_OPTIONS.map((option) => {
                const isSelected = intake.ageGroup === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={isLoading}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onChange({ ...intake, ageGroup: option.value })
                    }
                    className={`min-h-[44px] rounded-lg px-2.5 py-2 text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm ${
                      isSelected
                        ? "border border-border-subtle bg-surface font-semibold text-primary shadow-[0_1px_2px_rgba(15,23,42,0.07)]"
                        : "border border-transparent text-muted hover:text-ink"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <span
              id={sexLabelId}
              className="mb-2 block text-sm font-semibold text-ink"
            >
              Sex{" "}
              <span className="font-normal text-muted">(optional)</span>
            </span>
            <div
              role="group"
              aria-labelledby={sexLabelId}
              className="flex flex-wrap gap-1.5"
            >
              {SEX_OPTIONS.map((option) => {
                const isSelected = intake.sex === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={isLoading}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onChange({
                        ...intake,
                        sex: isSelected ? undefined : option.value,
                      })
                    }
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm ${
                      isSelected
                        ? "border-primary bg-primary-tint font-semibold text-primary"
                        : "border-border-subtle bg-surface text-muted hover:border-border-strong hover:text-ink"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-start">
          <div className="md:col-span-7">
            <span
              id={durationLabelId}
              className="mb-2 block text-sm font-semibold text-ink"
            >
              {copy.durationLabel}
            </span>
            <div
              role="group"
              aria-labelledby={durationLabelId}
              className="flex flex-wrap gap-2"
            >
              {durationOptions.map((duration) => {
                const isSelected = intake.duration === duration;
                return (
                  <button
                    key={duration}
                    type="button"
                    disabled={isLoading}
                    aria-pressed={isSelected}
                    onClick={() => onChange({ ...intake, duration })}
                    className={`min-h-[44px] rounded-full border px-3.5 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                      isSelected
                        ? "border-primary bg-primary-tint font-semibold text-primary"
                        : "border-border-subtle bg-surface font-medium text-ink hover:border-border-strong hover:bg-ground"
                    }`}
                  >
                    {duration}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor={severityInputId}
                className="text-sm font-semibold text-ink"
              >
                {copy.severityLabel}
              </label>
              <div className="inline-flex shrink-0 items-center gap-2">
                <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                  {clampedSeverity}/10
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${severityMeta.badgeClass}`}
                >
                  {severityMeta.label}
                </span>
              </div>
            </div>

            <div className="relative flex h-11 items-center">
              <div
                aria-hidden="true"
                style={trackStyle}
                className={`pointer-events-none absolute inset-x-0 h-2 rounded-full ${
                  isLoading ? "opacity-55" : ""
                }`}
              />
              <input
                id={severityInputId}
                type="range"
                min={1}
                max={10}
                step={1}
                value={clampedSeverity}
                disabled={isLoading}
                aria-valuetext={`${clampedSeverity} out of 10 (${severityMeta.label})`}
                onChange={(event) =>
                  onChange({
                    ...intake,
                    severity: Number(event.target.value),
                  })
                }
                style={sliderStyle}
                className="triage-slider relative z-10 h-11 w-full"
              />
            </div>

            <div className="flex items-center justify-between font-sans text-xs tabular-nums text-muted">
              <span>1 · Mild</span>
              <span>5</span>
              <span>10 · Severe</span>
            </div>
          </div>
        </div>
      </div>

      {/* Symptom selection & free-text + voice */}
      <div className="space-y-5 border-b border-border-subtle px-5 py-5 sm:px-7">
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span
              id={chipsLabelId}
              className="text-sm font-semibold text-ink"
            >
              {copy.symptomsLabel}
            </span>
            {intake.selectedChips.length > 0 && (
              <span className="font-sans text-xs font-semibold tabular-nums text-primary">
                {intake.selectedChips.length} selected
              </span>
            )}
          </div>

          <div
            role="group"
            aria-labelledby={chipsLabelId}
            className="flex flex-wrap gap-2"
          >
            {SYMPTOM_CHIPS.map((chip) => {
              const isSelected = intake.selectedChips.includes(chip.canonical);
              return (
                <button
                  key={chip.id}
                  type="button"
                  disabled={isLoading}
                  aria-pressed={isSelected}
                  onClick={() => toggleChip(chip.canonical)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-all disabled:cursor-not-allowed disabled:opacity-55 ${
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
                  <span>{chip.labels[intake.language]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor={descriptionId}
            className="mb-2 block text-sm font-semibold text-ink"
          >
            Describe how you feel
          </label>

          <div className="rounded-xl border border-border-subtle bg-surface transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
            <textarea
              id={descriptionId}
              rows={4}
              value={intake.description}
              disabled={isLoading}
              placeholder={copy.descriptionPlaceholder}
              onChange={(event) =>
                onChange({ ...intake, description: event.target.value })
              }
              className="w-full resize-y rounded-t-xl bg-transparent px-4 pt-3.5 pb-2 text-base leading-relaxed text-ink placeholder:text-[#5B687A] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-border-subtle/80 bg-ground/70 px-3 py-2">
              {speech.isTranscribing ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-2 text-sm font-medium text-primary"
                >
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Transcribing voice…</span>
                </div>
              ) : speech.isListening ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-2 text-sm font-medium text-red-700"
                >
                  <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
                  </span>
                  <span>{copy.listeningLabel}</span>
                </div>
              ) : !speech.sttSupported ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <MicOff
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Voice input is unavailable in this browser</span>
                </span>
              ) : (
                <span className="text-xs text-muted">
                  Speak in {LANGUAGE_LABELS[intake.language]} or type above
                </span>
              )}

              {speech.sttSupported ? (
                <button
                  type="button"
                  disabled={isLoading || speech.isTranscribing}
                  aria-pressed={speech.isListening}
                  onClick={handleVoiceToggle}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                    speech.isListening
                      ? "border-red-200 bg-emergency-bg text-red-700 hover:bg-red-100/80"
                      : "border-primary/25 bg-primary-tint text-primary hover:border-primary/40 hover:bg-teal-100/60"
                  }`}
                >
                  {speech.isTranscribing ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Transcribing…</span>
                    </>
                  ) : speech.isListening ? (
                    <>
                      <Square
                        className="h-3.5 w-3.5 fill-current"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Mic
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{copy.voiceButton}</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Voice input is not supported in this browser"
                  aria-label="Voice input not supported in this browser"
                  className="inline-flex min-h-[44px] cursor-not-allowed items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-sm font-medium text-muted opacity-65"
                >
                  <MicOff
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{copy.voiceButton}</span>
                </button>
              )}
            </div>
          </div>

          {speech.error && (
            <div
              role="alert"
              className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-clinic-bg px-3.5 py-2.5 text-sm text-amber-800"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{speech.error}</span>
            </div>
          )}
        </div>
      </div>

      {/* Submit CTA & clinical safety reassurance */}
      <div className="space-y-3.5 rounded-b-2xl bg-ground/40 px-5 py-5 sm:px-7">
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

        <button
          type="submit"
          disabled={!canSubmit}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-base font-semibold text-white shadow-[0_2px_8px_rgba(15,118,110,0.22)] transition-all hover:bg-primary-hover active:scale-[0.995] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
        >
          {isLoading ? (
            <>
              <Loader2
                className="h-5 w-5 animate-spin"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Checking symptoms…</span>
            </>
          ) : (
            <>
              <span>{copy.startButton}</span>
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
            Emergency symptoms like chest pain or trouble breathing are detected
            instantly — call{" "}
            <span className="font-sans font-semibold tabular-nums text-ink">
              112
            </span>{" "}
            /{" "}
            <span className="font-sans font-semibold tabular-nums text-ink">
              767
            </span>
          </span>
        </p>
      </div>
    </form>
  );
}
