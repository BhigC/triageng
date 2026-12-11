import type { ClinicLocation } from "@/types/triage";

/** Major Nigerian cities supported in the curated hospital directory. */
export const NIGERIA_CITIES = [
  "Lagos",
  "Abuja",
  "Port Harcourt",
  "Ibadan",
  "Kano",
] as const;

export type NigeriaCity = (typeof NIGERIA_CITIES)[number];

/**
 * Curated directory of major teaching, general, and emergency hospitals across
 * Nigeria's five primary demo cities. Coordinates are approximate facility centroids.
 */
export const CURATED_HOSPITALS: Record<NigeriaCity, ClinicLocation[]> = {
  Lagos: [
    {
      id: "ng-lag-luth",
      name: "Lagos University Teaching Hospital (LUTH)",
      address: "Ishaga Road, Idi-Araba, Surulere, Lagos",
      city: "Lagos",
      lat: 6.5177,
      lng: 3.3547,
      phone: "112 / +234 800 2255 5884",
      type: "hospital",
    },
    {
      id: "ng-lag-lasuth",
      name: "Lagos State University Teaching Hospital (LASUTH)",
      address: "1-5 Oba Akinjobi Way, Ikeja GRA, Lagos",
      city: "Lagos",
      lat: 6.5889,
      lng: 3.3418,
      phone: "767 / 112",
      type: "emergency",
    },
    {
      id: "ng-lag-reddington",
      name: "Reddington Hospital Victoria Island",
      address: "12 Idowu Martins Street, Victoria Island, Lagos",
      city: "Lagos",
      lat: 6.4307,
      lng: 3.4146,
      phone: "+234 1 271 5341 / 767",
      type: "hospital",
    },
    {
      id: "ng-lag-odan",
      name: "General Hospital Lagos (Odan)",
      address: "1-3 Broad Street, Lagos Island, Lagos",
      city: "Lagos",
      lat: 6.4531,
      lng: 3.3944,
      phone: "767 / 112",
      type: "hospital",
    },
  ],
  Abuja: [
    {
      id: "ng-abj-national",
      name: "National Hospital Abuja",
      address: "Plot 132 Central Business District, Phase II, Garki, Abuja",
      city: "Abuja",
      lat: 9.0397,
      lng: 7.4628,
      phone: "112 / +234 9 290 5082",
      type: "emergency",
    },
    {
      id: "ng-abj-garki",
      name: "Garki Hospital Abuja",
      address: "Tafawa Balewa Way, Area 8, Garki, Abuja",
      city: "Abuja",
      lat: 9.0315,
      lng: 7.4848,
      phone: "112 / +234 809 020 8282",
      type: "hospital",
    },
    {
      id: "ng-abj-maitama",
      name: "Maitama District Hospital",
      address: "61 Aguyi Ironsi Street, Maitama, Abuja",
      city: "Abuja",
      lat: 9.0853,
      lng: 7.4956,
      phone: "112",
      type: "hospital",
    },
    {
      id: "ng-abj-wuse",
      name: "Wuse District Hospital",
      address: "Conakry Street, Wuse Zone 3, Abuja",
      city: "Abuja",
      lat: 9.0598,
      lng: 7.4596,
      phone: "112",
      type: "clinic",
    },
  ],
  "Port Harcourt": [
    {
      id: "ng-phc-upth",
      name: "University of Port Harcourt Teaching Hospital (UPTH)",
      address: "East-West Road, Choba, Port Harcourt",
      city: "Port Harcourt",
      lat: 4.9001,
      lng: 6.9293,
      phone: "112",
      type: "emergency",
    },
    {
      id: "ng-phc-rsuth",
      name: "Rivers State University Teaching Hospital (RSUTH)",
      address: "5-8 Harley Street, Old GRA, Port Harcourt",
      city: "Port Harcourt",
      lat: 4.7777,
      lng: 7.0127,
      phone: "112",
      type: "hospital",
    },
    {
      id: "ng-phc-kelsey",
      name: "Kelsey Harrison Hospital",
      address: "Emenike Street, Mile 1 Diobu, Port Harcourt",
      city: "Port Harcourt",
      lat: 4.7897,
      lng: 6.9964,
      phone: "112",
      type: "hospital",
    },
  ],
  Ibadan: [
    {
      id: "ng-iba-uch",
      name: "University College Hospital (UCH) Ibadan",
      address: "Queen Elizabeth II Road, Agodi, Ibadan",
      city: "Ibadan",
      lat: 7.4021,
      lng: 3.9021,
      phone: "112",
      type: "emergency",
    },
    {
      id: "ng-iba-adeoyo",
      name: "Adeoyo Maternity Teaching Hospital",
      address: "Yemetu, Ibadan North, Ibadan",
      city: "Ibadan",
      lat: 7.3924,
      lng: 3.8962,
      phone: "112",
      type: "hospital",
    },
    {
      id: "ng-iba-ringroad",
      name: "Ring Road State Hospital",
      address: "Ring Road, Challenge, Ibadan",
      city: "Ibadan",
      lat: 7.3596,
      lng: 3.8676,
      phone: "112",
      type: "hospital",
    },
  ],
  Kano: [
    {
      id: "ng-kan-akth",
      name: "Aminu Kano Teaching Hospital (AKTH)",
      address: "Zaria Road, Tarauni, Kano",
      city: "Kano",
      lat: 11.9633,
      lng: 8.5508,
      phone: "112",
      type: "emergency",
    },
    {
      id: "ng-kan-murtala",
      name: "Murtala Muhammad Specialist Hospital",
      address: "Kofar Mata Road, Kano Municipal, Kano",
      city: "Kano",
      lat: 11.9977,
      lng: 8.5284,
      phone: "112",
      type: "hospital",
    },
    {
      id: "ng-kan-wase",
      name: "Muhammad Abdullahi Wase Teaching Hospital",
      address: "Hospital Road, Nassarawa GRA, Kano",
      city: "Kano",
      lat: 11.9972,
      lng: 8.5469,
      phone: "112",
      type: "hospital",
    },
  ],
};

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes great-circle distance in kilometers between two WGS84 coordinates
 * using the Haversine formula.
 */
export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  if (lat1 === lat2 && lon1 === lon2) {
    return 0;
  }

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const rLat1 = toRadians(lat1);
  const rLat2 = toRadians(lat2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) *
      Math.cos(rLat2) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}
