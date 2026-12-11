"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { ClinicLocation } from "@/types/triage";

export interface ClinicMapProps {
  clinics: ClinicLocation[];
  userCoords: { lat: number; lng: number } | null;
  selectedClinicId?: string | null;
  onSelectClinic?: (clinicId: string) => void;
}

const DEFAULT_LAGOS_CENTER: [number, number] = [6.5244, 3.3792];
const DEFAULT_ZOOM = 12;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFacilityPinColor(type: ClinicLocation["type"]): string {
  switch (type) {
    case "emergency":
      return "#DC2626";
    case "clinic":
      return "#047857";
    case "hospital":
    default:
      return "#0F766E";
  }
}

function getFacilityLabel(type: ClinicLocation["type"]): string {
  switch (type) {
    case "emergency":
      return "Emergency Unit";
    case "clinic":
      return "Clinic";
    case "hospital":
    default:
      return "Hospital";
  }
}

function createClinicPinIcon(
  type: ClinicLocation["type"],
  isSelected: boolean,
): L.DivIcon {
  const color = getFacilityPinColor(type);
  const size = isSelected ? 36 : 30;
  const ring = isSelected
    ? "0 0 0 4px rgba(15, 118, 110, 0.24), 0 4px 10px rgba(15, 23, 42, 0.28)"
    : "0 2px 8px rgba(15, 23, 42, 0.24)";

  return L.divIcon({
    className: "triageng-map-pin",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 4)],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #FFFFFF;box-shadow:${ring};display:flex;align-items:center;justify-content:center;transition:transform 150ms ease;"><svg width="${isSelected ? 16 : 14}" height="${isSelected ? 16 : 14}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg></div>`,
  });
}

function createUserLocationIcon(): L.DivIcon {
  return L.divIcon({
    className: "triageng-user-pin",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -14],
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:rgba(2,132,199,0.22);display:flex;align-items:center;justify-content:center;"><div style="width:12px;height:12px;border-radius:9999px;background:#0284C7;border:2px solid #FFFFFF;box-shadow:0 1px 4px rgba(15,23,42,0.3);"></div></div>`,
  });
}

function buildPopupHtml(clinic: ClinicLocation): string {
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${clinic.lat},${clinic.lng}`)}`;
  const distancePart =
    typeof clinic.distanceKm === "number"
      ? `<div style="margin-top:4px;font-size:12px;font-weight:600;color:#0F766E;">${clinic.distanceKm.toFixed(1)} km away</div>`
      : "";

  return `<div style="min-width:190px;max-width:240px;font-family:inherit;line-height:1.45;">
    <div style="font-size:11px;font-weight:600;color:#475569;margin-bottom:2px;">${escapeHtml(getFacilityLabel(clinic.type))}</div>
    <div style="font-size:13px;font-weight:700;color:#0F172A;">${escapeHtml(clinic.name)}</div>
    <div style="margin-top:3px;font-size:12px;color:#475569;">${escapeHtml(clinic.address)}</div>
    ${distancePart}
    <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:8px;font-size:12px;font-weight:600;color:#0F766E;text-decoration:underline;text-underline-offset:2px;">Open in Google Maps</a>
  </div>`;
}

/**
 * Client-only interactive Leaflet map rendering Nigerian clinics and hospitals
 * with authored SVG divIcon pins and safe popups.
 */
export function ClinicMap({
  clinics,
  userCoords,
  selectedClinicId,
  onSelectClinic,
}: ClinicMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const onSelectRef = useRef(onSelectClinic);
  onSelectRef.current = onSelectClinic;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    const map = L.map(container, {
      center: DEFAULT_LAGOS_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      markersByIdRef.current.clear();
      layerGroup.clearLayers();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) {
      return;
    }

    layerGroup.clearLayers();
    markersByIdRef.current.clear();

    const boundsPoints: [number, number][] = [];

    if (userCoords) {
      const userMarker = L.marker([userCoords.lat, userCoords.lng], {
        icon: createUserLocationIcon(),
        zIndexOffset: 500,
      }).bindPopup(
        '<div style="font-size:12px;font-weight:600;color:#0F172A;">Your current location</div>',
      );
      userMarker.addTo(layerGroup);
      boundsPoints.push([userCoords.lat, userCoords.lng]);
    }

    for (const clinic of clinics) {
      const isSelected = clinic.id === selectedClinicId;
      const marker = L.marker([clinic.lat, clinic.lng], {
        icon: createClinicPinIcon(clinic.type, isSelected),
        zIndexOffset: isSelected ? 400 : 100,
      }).bindPopup(buildPopupHtml(clinic));

      marker.on("click", () => {
        onSelectRef.current?.(clinic.id);
      });

      marker.addTo(layerGroup);
      markersByIdRef.current.set(clinic.id, marker);
      boundsPoints.push([clinic.lat, clinic.lng]);
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13, { animate: true });
    } else if (boundsPoints.length > 1) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, {
        padding: [36, 36],
        maxZoom: 14,
        animate: true,
      });
    } else {
      map.setView(DEFAULT_LAGOS_CENTER, DEFAULT_ZOOM);
    }
  }, [clinics, userCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    for (const clinic of clinics) {
      const marker = markersByIdRef.current.get(clinic.id);
      if (!marker) {
        continue;
      }
      const isSelected = clinic.id === selectedClinicId;
      marker.setIcon(createClinicPinIcon(clinic.type, isSelected));
      marker.setZIndexOffset(isSelected ? 400 : 100);
      if (isSelected) {
        map.panTo([clinic.lat, clinic.lng], { animate: true });
        marker.openPopup();
      }
    }
  }, [selectedClinicId, clinics]);

  return (
    <div className="relative isolate overflow-hidden rounded-xl border border-border-subtle bg-ground">
      <div
        ref={containerRef}
        aria-label="Interactive map of nearby Nigerian clinics and hospitals"
        className="h-[300px] w-full sm:h-[360px]"
      />
    </div>
  );
}

export default ClinicMap;
