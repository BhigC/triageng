"use client";

import { History } from "lucide-react";
import { LANGUAGE_LABELS } from "@/data/demo-presets";
import type { LanguageCode } from "@/types/triage";

const LANGUAGE_ORDER: LanguageCode[] = ["en", "pcm", "yo", "ig", "ha"];

export interface HeaderProps {
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  languageLocked?: boolean;
  historyCount: number;
  onOpenHistory: () => void;
  onReset?: () => void;
}

function BrandMark() {
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-[0_2px_6px_rgba(15,118,110,0.25)]"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 3h6v4h4v6h-4v4H9v-4H5V7h4V3z" opacity="0.28" />
        <path d="M3 12h4.2l2.1-4.5 3.4 9 2.3-4.5H21" />
      </svg>
    </span>
  );
}

/**
 * Sticky light-first top bar with TriageNG emblem, 5-language switcher,
 * and saved triage history trigger.
 */
export function Header({
  language,
  onLanguageChange,
  languageLocked = false,
  historyCount,
  onOpenHistory,
  onReset,
}: HeaderProps) {
  const brandContent = (
    <>
      <BrandMark />
      <span className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
        TriageNG
      </span>
    </>
  );

  return (
    <header className="no-print sticky top-0 z-30 border-b border-border-subtle bg-surface">
      <div className="mx-auto flex max-w-4xl flex-col gap-2.5 px-4 py-3 sm:px-6 md:flex-row md:items-center md:justify-between md:gap-4">
        <div className="flex items-center justify-between gap-3 md:contents">
          {onReset ? (
            <button
              type="button"
              onClick={onReset}
              aria-label="TriageNG home — start a new symptom check"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl pr-2 text-left transition-opacity hover:opacity-85 md:order-1"
            >
              {brandContent}
            </button>
          ) : (
            <div className="inline-flex min-h-[44px] items-center gap-2.5 md:order-1">
              {brandContent}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenHistory}
            aria-label={`Open triage history (${historyCount} saved)`}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-border-subtle bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:border-border-strong hover:bg-ground md:order-3"
          >
            <History
              className="h-4 w-4 text-muted"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>History</span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                historyCount > 0
                  ? "bg-primary-tint text-primary"
                  : "bg-ground text-muted"
              }`}
            >
              {historyCount}
            </span>
          </button>
        </div>

        <nav
          aria-label="Triage language"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-full border border-border-subtle bg-ground p-1 md:order-2"
        >
          {LANGUAGE_ORDER.map((code) => {
            const isActive = language === code;
            const isLockedDisabled = languageLocked && !isActive;
            return (
              <button
                key={code}
                type="button"
                disabled={isLockedDisabled}
                aria-pressed={isActive}
                title={
                  isLockedDisabled
                    ? "Start a new check to switch language"
                    : undefined
                }
                onClick={() => onLanguageChange(code)}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition-all md:min-h-[36px] ${
                  isActive
                    ? "border border-border-subtle bg-surface font-semibold text-primary shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
                    : isLockedDisabled
                      ? "cursor-not-allowed border border-transparent font-medium text-muted/50"
                      : "border border-transparent font-medium text-muted hover:text-ink"
                }`}
              >
                {LANGUAGE_LABELS[code]}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
