import {
  CURATED_HOSPITALS,
  NIGERIA_CITIES,
  haversineKm,
  type NigeriaCity,
} from "@/data/nigeria-hospitals";
import type { ClinicLocation } from "@/types/triage";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const OVERPASS_RADIUS_METERS = 10_000;
const OVERPASS_TIMEOUT_MS = 6_000;
const MAX_CLINICS = 8;

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat?: number;
    lon?: number;
  };
  tags?: Record<string, string | undefined>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

function resolveCity(cityParam: string | null): NigeriaCity {
  if (!cityParam) {
    return "Lagos";
  }
  const normalized = cityParam.trim().toLowerCase();
  const matched = NIGERIA_CITIES.find(
    (city) => city.toLowerCase() === normalized,
  );
  return matched ?? "Lagos";
}

function parseCoordinate(
  value: string | null,
  min: number,
  max: number,
): number | null {
  if (value === null || value.trim() === "") {
    return null;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    return null;
  }
  return num;
}

function roundKm(km: number): number {
  return Math.round(km * 100) / 100;
}

function buildCuratedFallback(
  city: NigeriaCity,
  lat: number | null,
  lng: number | null,
): ClinicLocation[] {
  const base = CURATED_HOSPITALS[city];
  if (lat === null || lng === null) {
    return base;
  }

  return base
    .map((clinic) => ({
      ...clinic,
      distanceKm: roundKm(haversineKm(lat, lng, clinic.lat, clinic.lng)),
    }))
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
}

function formatOsmAddress(
  tags: Record<string, string | undefined> | undefined,
  fallbackCity: NigeriaCity,
): string {
  if (tags?.["addr:full"]?.trim()) {
    return tags["addr:full"].trim();
  }

  const streetParts = [
    tags?.["addr:housenumber"]?.trim(),
    tags?.["addr:street"]?.trim(),
  ].filter(Boolean);
  const locality =
    tags?.["addr:suburb"]?.trim() || tags?.["addr:district"]?.trim();
  const city = tags?.["addr:city"]?.trim() || fallbackCity;

  const parts = [streetParts.join(" "), locality, city].filter(
    (part): part is string => Boolean(part && part.length > 0),
  );
  return parts.length > 0 ? parts.join(", ") : fallbackCity;
}

function resolveFacilityType(
  tags: Record<string, string | undefined> | undefined,
): ClinicLocation["type"] {
  if (tags?.emergency?.toLowerCase() === "yes") {
    return "emergency";
  }
  if (tags?.amenity?.toLowerCase() === "clinic") {
    return "clinic";
  }
  return "hospital";
}

function mapOverpassElements(
  elements: OverpassElement[],
  userLat: number,
  userLng: number,
  resolvedCity: NigeriaCity,
): ClinicLocation[] {
  const withCoords = elements
    .map((el) => {
      const elLat = el.lat ?? el.center?.lat;
      const elLng = el.lon ?? el.center?.lon;
      if (
        typeof elLat !== "number" ||
        typeof elLng !== "number" ||
        !Number.isFinite(elLat) ||
        !Number.isFinite(elLng)
      ) {
        return null;
      }
      const rawName = el.tags?.name?.trim() || el.tags?.["name:en"]?.trim() || "";
      return {
        el,
        elLat,
        elLng,
        rawName,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const hasNamedFacilities = withCoords.some((item) => item.rawName.length > 0);
  const candidates = hasNamedFacilities
    ? withCoords.filter((item) => item.rawName.length > 0)
    : withCoords;

  const sorted = candidates
    .map(({ el, elLat, elLng, rawName }) => {
      const phone =
        el.tags?.phone?.trim() || el.tags?.["contact:phone"]?.trim();
      return {
        id: `osm-${el.type}-${el.id}`,
        name: rawName || "Local Medical Clinic",
        address: formatOsmAddress(el.tags, resolvedCity),
        city: el.tags?.["addr:city"]?.trim() || resolvedCity,
        lat: elLat,
        lng: elLng,
        ...(phone ? { phone } : {}),
        distanceKm: roundKm(haversineKm(userLat, userLng, elLat, elLng)),
        type: resolveFacilityType(el.tags),
      } satisfies ClinicLocation;
    })
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

  const deduplicated: ClinicLocation[] = [];
  const seenNames = new Set<string>();

  for (const clinic of sorted) {
    const normalizedName = clinic.name.toLowerCase().replace(/\s+/g, " ").trim();
    if (normalizedName !== "local medical clinic") {
      if (seenNames.has(normalizedName)) {
        continue;
      }
      seenNames.add(normalizedName);
    }

    const tooCloseSameName = deduplicated.some(
      (existing) =>
        existing.name.toLowerCase().trim() === normalizedName &&
        haversineKm(existing.lat, existing.lng, clinic.lat, clinic.lng) < 0.1,
    );
    if (tooCloseSameName) {
      continue;
    }

    deduplicated.push(clinic);
    if (deduplicated.length >= MAX_CLINICS) {
      break;
    }
  }

  return deduplicated;
}

/**
 * GET /api/clinics?lat=&lng=&city=
 * Queries OpenStreetMap Overpass API within 10km when valid coordinates are provided,
 * and gracefully falls back to curated Nigerian hospitals on missing coords or errors.
 */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const resolvedCity = resolveCity(searchParams.get("city"));
  const lat = parseCoordinate(searchParams.get("lat"), -90, 90);
  const lng = parseCoordinate(searchParams.get("lng"), -180, 180);

  if (lat === null || lng === null) {
    return Response.json(
      {
        clinics: buildCuratedFallback(resolvedCity, null, null),
        source: "curated",
        city: resolvedCity,
      },
      { status: 200 },
    );
  }

  const overpassQuery = [
    "[out:json][timeout:6];",
    "(",
    `  node["amenity"~"hospital|clinic"](around:${OVERPASS_RADIUS_METERS},${lat},${lng});`,
    `  way["amenity"~"hospital|clinic"](around:${OVERPASS_RADIUS_METERS},${lat},${lng});`,
    ");",
    "out center 30;",
  ].join("\n");

  try {
    const response = await fetch(OVERPASS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: new URLSearchParams({ data: overpassQuery }).toString(),
      signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Overpass responded with status ${response.status}`);
    }

    const payload = (await response.json()) as OverpassResponse;
    const elements = Array.isArray(payload.elements) ? payload.elements : [];
    const clinics = mapOverpassElements(elements, lat, lng, resolvedCity);

    if (clinics.length === 0) {
      return Response.json(
        {
          clinics: buildCuratedFallback(resolvedCity, lat, lng),
          source: "curated",
          city: resolvedCity,
        },
        { status: 200 },
      );
    }

    return Response.json(
      {
        clinics,
        source: "overpass",
        city: resolvedCity,
      },
      { status: 200 },
    );
  } catch {
    return Response.json(
      {
        clinics: buildCuratedFallback(resolvedCity, lat, lng),
        source: "curated",
        city: resolvedCity,
      },
      { status: 200 },
    );
  }
}
