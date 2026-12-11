"use client";

import { ChevronRight, PlayCircle } from "lucide-react";
import { DEMO_PRESETS } from "@/data/demo-presets";

export interface DemoPresetBarProps {
  onSelectPreset: (presetId: string) => void;
  disabled?: boolean;
}

interface PresetUrgencyStyle {
  dotClass: string;
  pillClass: string;
  hoverClass: string;
}

const PRESET_URGENCY_STYLES: Record<string, PresetUrgencyStyle> = {
  "pidgin-fever-chills": {
    dotClass: "bg-amber-600",
    pillClass: "border-amber-200 bg-clinic-bg text-amber-800",
    hoverClass: "hover:bg-clinic-bg/50",
  },
  "english-chest-emergency": {
    dotClass: "bg-red-600",
    pillClass: "border-red-200 bg-emergency-bg text-red-700",
    hoverClass: "hover:bg-emergency-bg/50",
  },
  "yoruba-mild-cold": {
    dotClass: "bg-emerald-700",
    pillClass: "border-emerald-200 bg-home-bg text-emerald-800",
    hoverClass: "hover:bg-home-bg/50",
  },
};

const DEFAULT_PRESET_STYLE: PresetUrgencyStyle = {
  dotClass: "bg-primary",
  pillClass: "border-primary/25 bg-primary-tint text-primary",
  hoverClass: "hover:bg-primary-tint/50",
};

/**
 * Compact one-click Judge Demo bar sitting cleanly above the symptom intake sheet.
 */
export function DemoPresetBar({
  onSelectPreset,
  disabled = false,
}: DemoPresetBarProps) {
  return (
    <section
      aria-label="One-click sample triage scenarios"
      className="no-print overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-ground/70 px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-medium text-ink">
          <PlayCircle
            className="h-4 w-4 shrink-0 text-primary"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Quick demo scenarios</span>
        </div>
        <span className="hidden text-xs text-muted sm:inline">
          Launch a sample patient case in one click
        </span>
      </div>

      <div className="grid grid-cols-1 divide-y divide-border-subtle md:grid-cols-3 md:divide-x md:divide-y-0">
        {DEMO_PRESETS.map((preset) => {
          const style =
            PRESET_URGENCY_STYLES[preset.id] ?? DEFAULT_PRESET_STYLE;

          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              title={preset.subtitle}
              aria-label={`${preset.badge}: ${preset.title} — ${preset.subtitle}`}
              onClick={() => onSelectPreset(preset.id)}
              className={`group flex min-h-[44px] w-full items-start justify-between gap-2.5 px-4 py-3 text-left transition-colors active:bg-ground disabled:cursor-not-allowed disabled:opacity-55 ${style.hoverClass}`}
            >
              <div className="min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.pillClass}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${style.dotClass}`}
                    aria-hidden="true"
                  />
                  <span>{preset.badge}</span>
                </span>
                <p className="mt-1.5 text-sm font-semibold leading-snug text-ink">
                  {preset.title}
                </p>
              </div>

              <ChevronRight
                className="mt-1 h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}
