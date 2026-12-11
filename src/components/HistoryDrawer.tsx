"use client";

import { useEffect, useRef } from "react";
import {
  ChevronRight,
  Clock,
  History,
  Trash2,
  X,
} from "lucide-react";
import { LANGUAGE_LABELS } from "@/data/demo-presets";
import type { SavedSession, UrgencyLevel } from "@/types/triage";

export interface HistoryDrawerProps {
  isOpen: boolean;
  sessions: SavedSession[];
  onClose: () => void;
  onSelect: (session: SavedSession) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

const URGENCY_BADGES: Record<
  UrgencyLevel,
  { label: string; badgeClass: string; dotClass: string }
> = {
  emergency: {
    label: "Emergency",
    badgeClass: "border-red-200 bg-emergency-bg text-[#991B1B]",
    dotClass: "bg-[#DC2626]",
  },
  clinic: {
    label: "Clinic",
    badgeClass: "border-amber-200 bg-clinic-bg text-[#92400E]",
    dotClass: "bg-[#B45309]",
  },
  home: {
    label: "Home Care",
    badgeClass: "border-emerald-200 bg-home-bg text-[#065F46]",
    dotClass: "bg-[#047857]",
  },
};

function formatSessionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);

  const formattedDate = new Intl.DateTimeFormat("en-NG", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);

  if (diffMins >= 0 && diffMins < 1) {
    return `Just now · ${formattedDate}`;
  }
  if (diffMins >= 1 && diffMins < 60) {
    return `${diffMins}m ago · ${formattedDate}`;
  }
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours >= 1 && diffHours < 24) {
    return `${diffHours}h ago · ${formattedDate}`;
  }

  return formattedDate;
}

/**
 * Slide-over triage history drawer allowing patients or clinicians to reopen
 * or delete past assessments stored locally on this device.
 */
export function HistoryDrawer({
  isOpen,
  sessions,
  onClose,
  onSelect,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Saved triage history"
    >
      {/* Solid translucent backdrop — no decorative blur */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-ink/40 transition-opacity"
      />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border-subtle bg-surface shadow-[-12px_0_32px_rgba(15,23,42,0.12)]">
        {/* Drawer header */}
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-ground/60 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary-tint text-primary">
              <History className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold leading-snug text-ink">
                Saved Checks
              </h2>
              <p className="text-xs text-muted">
                Stored privately on this device (
                <span className="font-mono tabular-nums">{sessions.length}</span>)
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close triage history"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink transition-colors hover:border-border-strong hover:bg-ground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Saved sessions list or empty state */}
        <div className="flex-1 overflow-y-auto">
          {sessions.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border-subtle bg-ground text-muted">
                <Clock className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-display text-base font-bold text-ink">
                No saved triage checks yet
              </h3>
              <p className="mt-1.5 max-w-[32ch] text-sm leading-relaxed text-muted">
                Completed symptom checks are saved privately on this device so
                you can reopen guidance or share your doctor summary anytime.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {sessions.map((session) => {
                const badge =
                  URGENCY_BADGES[session.result?.urgency] ?? URGENCY_BADGES.clinic;
                const complaint =
                  session.result?.doctorSummary?.chiefComplaint ||
                  session.result?.headline ||
                  "Saved assessment";
                const languageName =
                  LANGUAGE_LABELS[session.intake?.language] ??
                  session.intake?.language ??
                  "English";

                return (
                  <li
                    key={session.id}
                    className="flex items-start gap-2 px-5 py-4 transition-colors hover:bg-ground/65"
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(session)}
                      className="group min-w-0 flex-1 text-left focus-visible:outline-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`}
                            aria-hidden="true"
                          />
                          <span>{badge.label}</span>
                        </span>
                        <span className="rounded-full border border-border-subtle bg-ground px-2 py-0.5 text-xs font-medium text-muted">
                          {languageName}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:text-primary">
                        {complaint}
                      </p>

                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
                        <time
                          dateTime={session.createdAt}
                          className="font-mono tabular-nums"
                        >
                          {formatSessionTime(session.createdAt)}
                        </time>
                        <ChevronRight
                          className="h-3.5 w-3.5 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(session.id)}
                      aria-label={`Delete saved check: ${complaint}`}
                      className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-emergency-bg hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer clear action */}
        {sessions.length > 0 && (
          <div className="border-t border-border-subtle bg-ground/60 px-5 py-3.5">
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-surface px-4 py-2 text-sm font-semibold text-[#991B1B] transition-colors hover:bg-emergency-bg"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Clear All History</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
