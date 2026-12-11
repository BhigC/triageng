"use client";

import { useEffect } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  HeartPulse,
  Info,
  ListChecks,
  Phone,
  RotateCcw,
  ShieldAlert,
  Square,
  Stethoscope,
  Volume2,
  VolumeX,
} from "lucide-react";
import { LANGUAGE_LABELS } from "@/data/demo-presets";
import { useSpeech } from "@/hooks/useSpeech";
import type { PossibleCause, TriageResult, UrgencyLevel } from "@/types/triage";

export interface UrgencyBannerProps {
  result: TriageResult;
  onStartNew: () => void;
}

interface UrgencyTheme {
  label: string;
  outerBorder: string;
  heroBg: string;
  heroDivider: string;
  badgeClass: string;
  headingClass: string;
  bodyTextClass: string;
  mutedTextClass: string;
  iconBgClass: string;
  listenBtnClass: string;
  resetBtnClass: string;
  Icon: typeof ShieldAlert;
}

const URGENCY_THEMES: Record<UrgencyLevel, UrgencyTheme> = {
  emergency: {
    label: "Emergency — Seek Care Now",
    outerBorder: "border-red-300",
    heroBg: "bg-emergency-bg",
    heroDivider: "border-red-200",
    badgeClass: "border-red-300 bg-white text-[#991B1B]",
    headingClass: "text-[#991B1B]",
    bodyTextClass: "text-red-900",
    mutedTextClass: "text-red-800",
    iconBgClass: "bg-[#DC2626] text-white",
    listenBtnClass:
      "border-red-300 bg-white text-[#991B1B] hover:bg-red-100/70",
    resetBtnClass:
      "border-red-300/80 bg-white/85 text-red-900 hover:bg-white",
    Icon: ShieldAlert,
  },
  clinic: {
    label: "Visit Clinic (24–48h)",
    outerBorder: "border-amber-300",
    heroBg: "bg-clinic-bg",
    heroDivider: "border-amber-200",
    badgeClass: "border-amber-300 bg-white text-[#92400E]",
    headingClass: "text-[#92400E]",
    bodyTextClass: "text-amber-900",
    mutedTextClass: "text-amber-800",
    iconBgClass: "bg-[#B45309] text-white",
    listenBtnClass:
      "border-amber-300 bg-white text-[#92400E] hover:bg-amber-100/60",
    resetBtnClass:
      "border-amber-300/80 bg-white/85 text-amber-900 hover:bg-white",
    Icon: Stethoscope,
  },
  home: {
    label: "Safe Home Care",
    outerBorder: "border-emerald-300",
    heroBg: "bg-home-bg",
    heroDivider: "border-emerald-200",
    badgeClass: "border-emerald-300 bg-white text-[#065F46]",
    headingClass: "text-[#065F46]",
    bodyTextClass: "text-emerald-900",
    mutedTextClass: "text-emerald-800",
    iconBgClass: "bg-[#047857] text-white",
    listenBtnClass:
      "border-emerald-300 bg-white text-[#065F46] hover:bg-emerald-100/60",
    resetBtnClass:
      "border-emerald-300/80 bg-white/85 text-emerald-900 hover:bg-white",
    Icon: CheckCircle2,
  },
};

const LIKELIHOOD_META: Record<
  PossibleCause["likelihood"],
  { label: string; badgeClass: string }
> = {
  common: {
    label: "Common",
    badgeClass: "border-primary/25 bg-primary-tint text-primary",
  },
  possible: {
    label: "Possible",
    badgeClass: "border-amber-200 bg-clinic-bg text-[#92400E]",
  },
  "less-likely": {
    label: "Less likely",
    badgeClass: "border-border-subtle bg-ground text-muted",
  },
};

/**
 * Displays the traffic-light clinical urgency verdict, localized Web Speech audio
 * playback, emergency 112/767 actions, structured guidance sections, and disclaimer.
 */
export function UrgencyBanner({ result, onStartNew }: UrgencyBannerProps) {
  const theme = URGENCY_THEMES[result.urgency];
  const UrgencyIcon = theme.Icon;
  const languageLabel = LANGUAGE_LABELS[result.language];

  const { isSpeaking, ttsSupported, error: speechError, speak, stopSpeaking } =
    useSpeech(result.language);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [result.id, stopSpeaking]);

  const handleToggleSpeech = () => {
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    speak(result.audioScript);
  };

  const handleStartNew = () => {
    stopSpeaking();
    onStartNew();
  };

  return (
    <section
      aria-label="Triage assessment guidance"
      className={`no-print overflow-hidden rounded-2xl border bg-surface shadow-[0_8px_28px_rgba(15,23,42,0.05)] ${theme.outerBorder}`}
    >
      {/* Traffic-light hero verdict band */}
      <div className={`border-b px-5 py-6 sm:px-7 ${theme.heroBg} ${theme.heroDivider}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${theme.iconBgClass}`}
              aria-hidden="true"
            >
              <UrgencyIcon className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${theme.badgeClass}`}
            >
              {theme.label}
            </span>
          </div>

          <button
            type="button"
            onClick={handleStartNew}
            className={`no-print inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${theme.resetBtnClass}`}
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Start New Check</span>
          </button>
        </div>

        <h1
          className={`mt-4 font-display text-2xl font-bold leading-tight tracking-[-0.025em] text-balance sm:text-[1.875rem] ${theme.headingClass}`}
        >
          {result.headline}
        </h1>

        <p
          className={`mt-2.5 max-w-[65ch] text-base leading-relaxed ${theme.bodyTextClass}`}
        >
          {result.summary}
        </p>

        {/* Emergency 1-tap calling & localized audio action row */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {result.urgency === "emergency" && (
            <>
              <a
                href="tel:112"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#DC2626] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(220,38,38,0.28)] transition-colors hover:bg-red-700"
              >
                <Phone className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">Call 112 — Nigeria Emergency</span>
              </a>
              <a
                href="tel:767"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#991B1B] transition-colors hover:bg-red-100/70"
              >
                <Phone className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="tabular-nums">Call 767 — Lagos Emergency</span>
              </a>
            </>
          )}

          {ttsSupported ? (
            <button
              type="button"
              aria-pressed={isSpeaking}
              onClick={handleToggleSpeech}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                isSpeaking
                  ? "border-ink bg-ink text-white hover:bg-slate-800"
                  : theme.listenBtnClass
              }`}
            >
              {isSpeaking ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} aria-hidden="true" />
                  <span>Stop Audio</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Listen in {languageLabel}</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled
              aria-label={`Audio playback unavailable in this browser for ${languageLabel}`}
              className={`inline-flex min-h-[44px] cursor-not-allowed items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium opacity-75 ${theme.listenBtnClass}`}
            >
              <VolumeX className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Audio unavailable in this browser</span>
            </button>
          )}
        </div>

        {speechError && (
          <div
            role="status"
            className={`mt-3 flex items-center gap-2 text-sm font-medium ${theme.mutedTextClass}`}
          >
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{speechError}</span>
          </div>
        )}
      </div>

      {/* Scannable clinical sections separated by crisp hairlines */}
      <div className="divide-y divide-border-subtle">
        {/* Immediate Next Steps */}
        {result.immediateActions.length > 0 && (
          <div className="px-5 py-6 sm:px-7">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-[-0.015em] text-ink">
              <ListChecks className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>Immediate Next Steps</span>
            </h2>
            <ol className="mt-3.5 space-y-2.5">
              {result.immediateActions.map((action, index) => (
                <li key={`${index}-${action}`} className="flex items-start gap-3 text-[15px] leading-relaxed text-ink">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary-tint font-mono text-xs font-semibold tabular-nums text-primary">
                    {index + 1}
                  </span>
                  <span className="max-w-[65ch]">{action}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Possible Causes to Discuss with a Doctor */}
        {result.possibleCauses.length > 0 && (
          <div className="px-5 py-6 sm:px-7">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-[-0.015em] text-ink">
              <Activity className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>Possible Causes to Discuss with a Doctor</span>
            </h2>
            <div className="mt-3.5 divide-y divide-border-subtle/80">
              {result.possibleCauses.map((cause, index) => {
                const likelihood =
                  LIKELIHOOD_META[cause.likelihood] ?? LIKELIHOOD_META.possible;
                return (
                  <div
                    key={`${index}-${cause.name}`}
                    className="py-3 first:pt-1 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[15px] font-semibold text-ink">
                        {cause.name}
                      </p>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${likelihood.badgeClass}`}
                      >
                        {likelihood.label}
                      </span>
                    </div>
                    <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-muted">
                      {cause.note}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Warning Signs to Watch For */}
        {result.redFlagsToWatch.length > 0 && (
          <div className="bg-emergency-bg/45 px-5 py-6 sm:px-7">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-[-0.015em] text-[#991B1B]">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#DC2626]" strokeWidth={1.75} aria-hidden="true" />
              <span>Warning Signs to Watch For</span>
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {result.redFlagsToWatch.map((flag, index) => (
                <li key={`${index}-${flag}`} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-red-900">
                  <AlertCircle
                    className="mt-1 h-4 w-4 shrink-0 text-[#DC2626]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="max-w-[65ch]">{flag}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Safe Home Comfort Tips */}
        {result.selfCareTips.length > 0 && (
          <div className="px-5 py-6 sm:px-7">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-[-0.015em] text-ink">
              <HeartPulse className="h-5 w-5 shrink-0 text-home" strokeWidth={1.75} aria-hidden="true" />
              <span>Safe Home Comfort Tips</span>
            </h2>
            <ul className="mt-3.5 space-y-2.5">
              {result.selfCareTips.map((tip, index) => (
                <li key={`${index}-${tip}`} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-ink">
                  <Check
                    className="mt-1 h-4 w-4 shrink-0 text-home"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <span className="max-w-[65ch]">{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Non-dismissible clinical disclaimer footer */}
      <footer className="flex items-start gap-2.5 border-t border-border-subtle bg-ground/75 px-5 py-4 text-xs leading-relaxed text-muted sm:px-7">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
        <p>{result.disclaimer}</p>
      </footer>
    </section>
  );
}
