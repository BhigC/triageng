"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Loader2,
  LocateFixed,
  MapPin,
  Phone,
  RefreshCw,
} from "lucide-react";
import { NIGERIA_CITIES, type NigeriaCity } from "@/data/nigeria-hospitals";
import type { ClinicLocation, UrgencyLevel } from "@/types/triage";

const DynamicClinicMap = dynamic(() => import("./ClinicMap"), {
  ssr: false,
  loading: () => (
    <div
      aria-label="Loading hospital map"
      className="flex h-[300px] w-full items-center justify-center rounded-xl border border-border-subtle bg-ground sm:h-[360px]"
    >
      <div className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin text-primary" strokeWidth={1.75} aria-hidden="true" />
        <span>Loading hospital map…</span>
      </div>
    </div>
  ),
});

export interface ClinicFinderProps {
  urgency: UrgencyLevel;
}

interface ClinicsApiResponse {
  clinics?: ClinicLocation[];
  source?: "overpass" | "curated";
  city?: string;
}

const FACILITY_TYPE_BADGES: Record<
  ClinicLocation["type"],
  { label: string; badgeClass: string }
> = {
  emergency: {
    label: "Emergency",
    badgeClass: "border-red-200 bg-emergency-bg text-[#991B1B]",
  },
  hospital: {
    label: "Hospital",
    badgeClass: "border-primary/25 bg-primary-tint text-primary",
  },
  clinic: {
    label: "Clinic",
    badgeClass: "border-emerald-200 bg-home-bg text-[#065F46]",
  },
};

function extractPrimaryDialNumber(phone: string): string {
  const firstPart = phone.split("/")[0]?.trim() ?? phone.trim();
  const cleaned = firstPart.replace(/[^+\d]/g, "");
  return /\d/.test(cleaned) ? cleaned : "";
}

function getHeaderCopy(urgency: UrgencyLevel): {
  title: string;
  subtitle: string;
} {
  switch (urgency) {
    case "emergency":
      return {
        title: "Nearest Emergency Hospitals",
        subtitle:
          "Locate emergency-ready Nigerian hospitals around you or pick a major city below.",
      };
    case "clinic":
      return {
        title: "Nearby Clinics & Hospitals",
        subtitle:
          "Find clinics for diagnostic testing (such as Malaria RDT) and in-person review.",
      };
    case "home":
    default:
      return {
        title: "Nearby Nigerian Clinics",
        subtitle:
          "Keep nearby facilities handy in case your symptoms change or do not improve.",
      };
  }
}

/**
 * Nearby clinics & hospitals finder with GPS geolocation, 5-city curated selector,
 * live OpenStreetMap Overpass integration, interactive Leaflet map, and 1-tap actions.
 */
export function ClinicFinder({ urgency }: ClinicFinderProps) {
  const [isExpanded, setIsExpanded] = useState(urgency !== "home");
  const [selectedCity, setSelectedCity] = useState<NigeriaCity>("Lagos");
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [clinics, setClinics] = useState<ClinicLocation[]>([]);
  const [source, setSource] = useState<"overpass" | "curated">("curated");
  const [selectedClinicId, setSelectedClinicId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLocating, setIsLocating] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setIsExpanded(urgency !== "home");
  }, [urgency]);

  const fetchClinics = useCallback(
    async (
      city: NigeriaCity,
      coords: { lat: number; lng: number } | null,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoading(true);
      setFetchError(null);

      const params = new URLSearchParams({ city });
      if (coords) {
        params.set("lat", String(coords.lat));
        params.set("lng", String(coords.lng));
      }

      try {
        const response = await fetch(`/api/clinics?${params.toString()}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const data = (await response.json()) as ClinicsApiResponse;
        if (controller.signal.aborted) {
          return;
        }

        const nextClinics = Array.isArray(data.clinics) ? data.clinics : [];
        setClinics(nextClinics);
        setSource(data.source === "overpass" ? "overpass" : "curated");
        setSelectedClinicId(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setFetchError(
          "Could not load clinic directory right now. Please try again.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    void fetchClinics(selectedCity, userCoords);
    return () => {
      abortRef.current?.abort();
    };
  }, [selectedCity, userCoords, fetchClinics]);

  const handleCitySelect = (city: NigeriaCity) => {
    setGeoMessage(null);
    setSelectedCity(city);
    setUserCoords(null);
  };

  const handleUseMyLocation = () => {
    if (
      typeof navigator === "undefined" ||
      !("geolocation" in navigator) ||
      typeof navigator.geolocation?.getCurrentPosition !== "function"
    ) {
      setGeoMessage(
        `GPS location is unavailable in this browser. Showing curated hospitals in ${selectedCity}.`,
      );
      return;
    }

    setIsLocating(true);
    setGeoMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        setUserCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (error) => {
        setIsLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGeoMessage(
            `Location access was declined. Showing hospitals in ${selectedCity} — you can switch cities below.`,
          );
        } else if (error.code === error.TIMEOUT) {
          setGeoMessage(
            `Location check timed out. Showing curated hospitals in ${selectedCity}.`,
          );
        } else {
          setGeoMessage(
            `Could not determine your GPS position. Showing hospitals in ${selectedCity}.`,
          );
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 60_000,
      },
    );
  };

  const headerCopy = getHeaderCopy(urgency);

  return (
    <section
      aria-label="Nearby Nigerian clinics and hospitals"
      className="no-print overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-[0_8px_28px_rgba(15,23,42,0.05)]"
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-ground/60 px-5 py-4 sm:px-7">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary-tint text-primary">
            <MapPin className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold leading-snug tracking-[-0.015em] text-ink">
              {headerCopy.title}
            </h2>
            <p className="mt-0.5 text-sm text-muted">{headerCopy.subtitle}</p>
          </div>
        </div>

        {urgency === "home" && (
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:border-border-strong hover:bg-ground"
          >
            <span>
              {isExpanded ? "Hide Clinic Map" : "Show Clinic Map & Directory"}
            </span>
            {isExpanded ? (
              <ChevronUp className="h-4 w-4 text-muted" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {isExpanded && (
        <div>
          {/* Controls bar: GPS + 5 Nigerian city pills + source badge */}
          <div className="space-y-3 border-b border-border-subtle px-5 py-4 sm:px-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={isLocating}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-primary/30 bg-primary-tint px-3.5 py-2 text-sm font-semibold text-primary transition-colors hover:border-primary/50 hover:bg-teal-100/60 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLocating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      <span>Locating…</span>
                    </>
                  ) : (
                    <>
                      <LocateFixed className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>Use My Location</span>
                    </>
                  )}
                </button>

                <div
                  role="group"
                  aria-label="Select Nigerian city"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {NIGERIA_CITIES.map((city) => {
                    const isActive = !userCoords && selectedCity === city;
                    return (
                      <button
                        key={city}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleCitySelect(city)}
                        className={`min-h-[44px] rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                          isActive
                            ? "border-primary bg-primary text-white"
                            : "border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-ground"
                        }`}
                      >
                        {city}
                      </button>
                    );
                  })}
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  source === "overpass"
                    ? "border-emerald-200 bg-home-bg text-[#065F46]"
                    : "border-border-subtle bg-ground text-muted"
                }`}
              >
                {source === "overpass" ? (
                  <Globe className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>
                  {source === "overpass"
                    ? "Live OpenStreetMap"
                    : "Curated Nigerian Hospital Directory"}
                </span>
              </span>
            </div>

            {userCoords && (
              <p className="text-xs font-medium text-primary">
                Showing facilities sorted by distance from your GPS location (
                <span className="font-mono tabular-nums">
                  {userCoords.lat.toFixed(3)}, {userCoords.lng.toFixed(3)}
                </span>
                ). Select a city pill above to switch back.
              </p>
            )}

            {geoMessage && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-clinic-bg px-3.5 py-2.5 text-sm text-[#92400E]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{geoMessage}</span>
              </div>
            )}
          </div>

          {/* Map + distance-sorted directory */}
          <div className="grid grid-cols-1 divide-y divide-border-subtle lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            <div className="p-4 sm:p-6 lg:col-span-7">
              <DynamicClinicMap
                clinics={clinics}
                userCoords={userCoords}
                selectedClinicId={selectedClinicId}
                onSelectClinic={setSelectedClinicId}
              />
            </div>

            <div className="lg:col-span-5">
              {isLoading ? (
                <div className="divide-y divide-border-subtle px-5 py-2">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="animate-pulse space-y-2 py-4">
                      <div className="h-4 w-24 rounded bg-ground" />
                      <div className="h-4 w-3/4 rounded bg-ground" />
                      <div className="h-3 w-full rounded bg-ground" />
                    </div>
                  ))}
                </div>
              ) : fetchError ? (
                <div className="flex flex-col items-start gap-3 p-6">
                  <p className="text-sm font-medium text-red-700">{fetchError}</p>
                  <button
                    type="button"
                    onClick={() => void fetchClinics(selectedCity, userCoords)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3.5 py-2 text-sm font-semibold text-ink hover:bg-ground"
                  >
                    <RefreshCw className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                    <span>Retry loading clinics</span>
                  </button>
                </div>
              ) : clinics.length === 0 ? (
                <div className="p-6 text-sm text-muted">
                  No facilities were found in this area. Try choosing one of the major Nigerian cities above.
                </div>
              ) : (
                <ul className="max-h-[420px] divide-y divide-border-subtle overflow-y-auto">
                  {clinics.map((clinic) => {
                    const typeMeta =
                      FACILITY_TYPE_BADGES[clinic.type] ??
                      FACILITY_TYPE_BADGES.hospital;
                    const isSelected = selectedClinicId === clinic.id;
                    const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${clinic.lat},${clinic.lng}`)}`;
                    const dialNumber = clinic.phone
                      ? extractPrimaryDialNumber(clinic.phone)
                      : "";

                    return (
                      <li
                        key={clinic.id}
                        className={`px-5 py-4 transition-colors ${
                          isSelected ? "bg-primary-tint/45" : "hover:bg-ground/60"
                        }`}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedClinicId(clinic.id)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedClinicId(clinic.id);
                            }
                          }}
                          className="cursor-pointer rounded-lg focus-visible:outline-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.label}
                            </span>

                            {typeof clinic.distanceKm === "number" && (
                              <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                                {clinic.distanceKm.toFixed(1)} km
                              </span>
                            )}
                          </div>

                          <h3 className="mt-2 font-display text-sm font-bold leading-snug text-ink sm:text-base">
                            {clinic.name}
                          </h3>
                          <p className="mt-0.5 text-xs leading-relaxed text-muted sm:text-sm">
                            {clinic.address}
                          </p>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <a
                            href={directionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-primary/25 bg-primary-tint px-3 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/45 hover:bg-teal-100/60"
                          >
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>Directions</span>
                          </a>

                          {clinic.phone && dialNumber.length > 0 && (
                            <a
                              href={`tel:${dialNumber}`}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-border-strong hover:bg-ground"
                            >
                              <Phone className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                              <span className="tabular-nums">
                                Call · {clinic.phone}
                              </span>
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
