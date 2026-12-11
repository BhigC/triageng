"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardCheck,
  Copy,
  FileText,
  MessageCircle,
  Printer,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  buildWhatsAppShareUrl,
  formatDoctorSummaryText,
} from "@/lib/doctor-card";
import type {
  AgeGroup,
  SexOption,
  TriageResult,
  UrgencyLevel,
} from "@/types/triage";

export interface DoctorSummaryCardProps {
  result: TriageResult;
}

const URGENCY_PILL_META: Record<
  UrgencyLevel,
  { label: string; pillClass: string; dotClass: string }
> = {
  emergency: {
    label: "EMERGENCY — SEEK CARE NOW",
    pillClass: "border-red-300 bg-emergency-bg text-[#991B1B]",
    dotClass: "bg-[#DC2626]",
  },
  clinic: {
    label: "VISIT CLINIC (24–48H)",
    pillClass: "border-amber-300 bg-clinic-bg text-[#92400E]",
    dotClass: "bg-[#B45309]",
  },
  home: {
    label: "SAFE HOME CARE",
    pillClass: "border-emerald-300 bg-home-bg text-[#065F46]",
    dotClass: "bg-[#047857]",
  },
};

const AGE_GROUP_LABELS: Record<AgeGroup, string> = {
  infant: "Infant (< 1 year)",
  child: "Child (1–17 years)",
  adult: "Adult (18–64 years)",
  older_adult: "Older Adult (65+ years)",
};

const SEX_LABELS: Record<SexOption, string> = {
  female: "Female",
  male: "Male",
  prefer_not_to_say: "Prefer not to say",
};

function getSeverityDescriptor(score: number): string {
  if (score <= 3) return "Mild";
  if (score <= 6) return "Moderate";
  return "Severe";
}

function formatClinicalTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy selection copy.
    }
  }

  if (typeof document === "undefined") {
    return false;
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Always-English clinical handoff intake sheet designed for sharing via WhatsApp,
 * copying to clipboard, or printing/saving as a clean hospital PDF.
 */
export function DoctorSummaryCard({ result }: DoctorSummaryCardProps) {
  const { doctorSummary } = result;
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setCopied(false);
    setCopyError(false);
  }, [result.id]);

  const urgencyMeta = URGENCY_PILL_META[doctorSummary.triageLevel] ?? URGENCY_PILL_META[result.urgency];
  const ageLabel = AGE_GROUP_LABELS[doctorSummary.ageGroup] ?? doctorSummary.ageGroup;
  const sexLabel = doctorSummary.sex ? (SEX_LABELS[doctorSummary.sex] ?? doctorSummary.sex) : "Not specified";
  const formattedTimestamp = formatClinicalTimestamp(doctorSummary.generatedAt);
  const whatsappUrl = buildWhatsAppShareUrl(result);

  const isRedFlagTriggered =
    doctorSummary.triageLevel === "emergency" &&
    result.source === "red-flag-guard";

  const handleCopy = async () => {
    const ok = await copyTextSafely(formatDoctorSummaryText(result));
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }

    if (ok) {
      setCopyError(false);
      setCopied(true);
      timerRef.current = setTimeout(() => {
        setCopied(false);
      }, 2400);
    } else {
      setCopied(false);
      setCopyError(true);
    }
  };

  const handlePrint = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  return (
    <aside
      aria-label="Doctor-ready clinical summary"
      className="print-card overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-[0_8px_28px_rgba(15,23,42,0.05)]"
    >
      {/* Clinical sheet header */}
      <div className="border-b border-border-subtle bg-ground/60 px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary-tint text-primary">
              <FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold leading-snug tracking-[-0.015em] text-ink">
                Doctor-Ready Summary
              </h2>
              <p className="text-xs text-muted">
                Clinical English intake summary for your doctor
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${urgencyMeta.pillClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${urgencyMeta.dotClass}`} aria-hidden="true" />
            <span>{urgencyMeta.label}</span>
          </span>
        </div>
      </div>

      {/* Action bar — hidden when printing */}
      <div className="no-print border-b border-border-subtle bg-surface px-5 py-3.5 sm:px-6">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            <MessageCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Share on WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              copied
                ? "border-emerald-300 bg-home-bg text-[#065F46]"
                : "border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-ground"
            }`}
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                <span>Copy Summary</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-border-strong hover:bg-ground"
          >
            <Printer className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
            <span>Print / Save PDF</span>
          </button>
        </div>

        {copyError && (
          <p role="status" className="mt-2 text-xs text-red-700">
            Clipboard access was blocked. Please use Print / Save PDF or WhatsApp share.
          </p>
        )}
      </div>

      {/* Structured hospital intake fields */}
      <div className="divide-y divide-border-subtle px-5 sm:px-6">
        <dl className="py-4">
          <dt className="text-xs font-semibold text-muted">Chief Complaint</dt>
          <dd className="mt-1 text-sm font-medium leading-relaxed text-ink">
            {doctorSummary.chiefComplaint}
          </dd>
        </dl>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 py-4">
          <div>
            <dt className="text-xs font-semibold text-muted">Onset &amp; Duration</dt>
            <dd className="mt-0.5 text-sm font-medium text-ink">
              {doctorSummary.onsetAndDuration}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Severity</dt>
            <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
              {doctorSummary.severityScore}/10{" "}
              <span className="font-sans text-xs font-normal text-muted">
                ({getSeverityDescriptor(doctorSummary.severityScore)})
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Age Group</dt>
            <dd className="mt-0.5 text-sm font-medium text-ink">{ageLabel}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">Sex</dt>
            <dd className="mt-0.5 text-sm font-medium text-ink">{sexLabel}</dd>
          </div>
        </dl>

        <div className="py-4">
          <h3 className="text-xs font-semibold text-muted">Reported Symptoms</h3>
          {doctorSummary.reportedSymptoms.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {doctorSummary.reportedSymptoms.map((symptom, index) => (
                <li
                  key={`${index}-${symptom}`}
                  className="rounded-lg border border-border-subtle bg-ground px-2.5 py-1 text-xs font-medium text-ink"
                >
                  {symptom}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted">None specified</p>
          )}
        </div>

        <div className="py-4">
          <h3 className="text-xs font-semibold text-muted">Follow-Up Q&amp;A</h3>
          {doctorSummary.followupAnswers.length > 0 ? (
            <dl className="mt-2 divide-y divide-border-subtle/70">
              {doctorSummary.followupAnswers.map((item, index) => (
                <div key={`${index}-${item.question}`} className="py-2 first:pt-0 last:pb-0">
                  <dt className="text-xs font-medium text-muted">{item.question}</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-ink">{item.answer}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-1 text-sm text-muted">
              {isRedFlagTriggered
                ? "Bypassed — immediate red-flag emergency override."
                : "None recorded"}
            </p>
          )}
        </div>

        <div className="py-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            {isRedFlagTriggered ? (
              <ShieldAlert className="h-3.5 w-3.5 text-[#DC2626]" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Red-Flag Screening Status</span>
          </h3>
          {doctorSummary.redFlagsScreened.length > 0 ? (
            <ul className="mt-1.5 space-y-1">
              {doctorSummary.redFlagsScreened.map((flag, index) => (
                <li
                  key={`${index}-${flag}`}
                  className={`text-sm font-medium ${
                    isRedFlagTriggered ? "text-[#991B1B]" : "text-ink"
                  }`}
                >
                  {flag}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted">None reported</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 py-3.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <ClipboardCheck className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>TriageNG Intake Sheet</span>
          </span>
          <time
            dateTime={doctorSummary.generatedAt}
            className="font-mono tabular-nums text-ink"
          >
            {formattedTimestamp}
          </time>
        </div>
      </div>

      {/* Print-safe footer disclaimer */}
      <div className="border-t border-border-subtle bg-ground/60 px-5 py-3 text-[11px] leading-relaxed text-muted sm:px-6">
        {result.disclaimer}
      </div>
    </aside>
  );
}
