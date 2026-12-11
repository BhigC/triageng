import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as followupsPost } from "@/app/api/triage/followups/route";
import { POST as assessPost } from "@/app/api/triage/assess/route";
import { GET as clinicsGet } from "@/app/api/clinics/route";

describe("API routes", () => {
  const originalApiKey = process.env.GEMINI_API_KEY;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe("POST /api/triage/followups", () => {
    it("short-circuits red-flag emergencies before calling AI", async () => {
      const req = new Request("http://localhost/api/triage/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "en",
          ageGroup: "adult",
          duration: "today",
          severity: 9,
          selectedChips: ["Chest Pain"],
          description: "Crushing chest pain and I cannot breathe",
        }),
      });
      const res = await followupsPost(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.source).toBe("red-flag-guard");
      expect(data.questions).toEqual([]);
      expect(data.emergencyResult).toBeDefined();
      expect(data.emergencyResult.urgency).toBe("emergency");
      expect(data.emergencyResult.source).toBe("red-flag-guard");
    });

    it("returns localized fallback follow-up questions for non-emergency intake", async () => {
      const req = new Request("http://localhost/api/triage/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "pcm",
          ageGroup: "adult",
          duration: "2 days",
          severity: 5,
          selectedChips: ["Fever", "Headache"],
          description: "Body dey hot small since yesterday night",
        }),
      });
      const res = await followupsPost(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.source).toBe("fallback");
      expect(data.emergencyResult).toBeUndefined();
      expect(Array.isArray(data.questions)).toBe(true);
      expect(data.questions.length).toBeGreaterThanOrEqual(2);
      expect(data.questions[0].question).toBeTruthy();
      expect(data.questions[0].options.length).toBeGreaterThanOrEqual(2);
    });

    it("returns 400 with error on malformed JSON", async () => {
      const req = new Request("http://localhost/api/triage/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad json",
      });
      const res = await followupsPost(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(typeof data.error).toBe("string");
      expect(data.error.length).toBeGreaterThan(0);
    });

    it("returns 400 with error on Zod validation failure", async () => {
      const req = new Request("http://localhost/api/triage/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "en",
          ageGroup: "adult",
          duration: "today",
          severity: 4,
          selectedChips: [],
          description: "   ",
        }),
      });
      const res = await followupsPost(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(typeof data.error).toBe("string");
      expect(data.error.length).toBeGreaterThan(0);
    });
  });

  describe("POST /api/triage/assess", () => {
    it("enforces red-flag defense-in-depth on direct assess calls", async () => {
      const req = new Request("http://localhost/api/triage/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intake: {
            language: "yo",
            ageGroup: "infant",
            duration: "today",
            severity: 6,
            selectedChips: ["Fever"],
            description: "Ara omo n gbona",
          },
          answers: [],
        }),
      });
      const res = await assessPost(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.urgency).toBe("emergency");
      expect(data.source).toBe("red-flag-guard");
      expect(data.language).toBe("yo");
    });

    it("escalates to red-flag-guard emergency when a Step 2 follow-up answer contains emergency red flags", async () => {
      const req = new Request("http://localhost/api/triage/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intake: {
            language: "en",
            ageGroup: "adult",
            duration: "2 days",
            severity: 5,
            selectedChips: ["Fever"],
            description: "Mild fever and fatigue since yesterday",
          },
          answers: [
            {
              question: "Are you noticing any new or worsening symptoms?",
              answer: "crushing chest pain and I cannot breathe",
            },
          ],
        }),
      });
      const res = await assessPost(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.urgency).toBe("emergency");
      expect(data.source).toBe("red-flag-guard");
      expect(data.doctorSummary.followupAnswers).toEqual([
        {
          question: "Are you noticing any new or worsening symptoms?",
          answer: "crushing chest pain and I cannot breathe",
        },
      ]);
    });

    it("returns valid non-emergency assessment from fallback when API key missing", async () => {
      const req = new Request("http://localhost/api/triage/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intake: {
            language: "en",
            ageGroup: "adult",
            duration: "2 days",
            severity: 5,
            selectedChips: ["Fever", "Headache"],
            description: "Mild fever and body ache since yesterday",
          },
          answers: [
            {
              question: "Are you able to drink water and keep fluids down?",
              answer: "Yes, keeping fluids down",
            },
          ],
        }),
      });
      const res = await assessPost(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.source).toBe("fallback");
      expect(data.urgency).toBe("clinic");
      expect(data.doctorSummary.followupAnswers).toHaveLength(1);
    });

    it("returns 400 on invalid payload or malformed JSON", async () => {
      const invalidPayloadReq = new Request("http://localhost/api/triage/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const invalidPayloadRes = await assessPost(invalidPayloadReq);
      const invalidPayloadData = await invalidPayloadRes.json();

      expect(invalidPayloadRes.status).toBe(400);
      expect(typeof invalidPayloadData.error).toBe("string");

      const badJsonReq = new Request("http://localhost/api/triage/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "not-json",
      });
      const badJsonRes = await assessPost(badJsonReq);
      const badJsonData = await badJsonRes.json();

      expect(badJsonRes.status).toBe(400);
      expect(typeof badJsonData.error).toBe("string");
    });
  });

  describe("GET /api/clinics", () => {
    it("falls back to curated Nigerian hospitals without calling Overpass when coords are missing or invalid", async () => {
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy as unknown as typeof fetch;

      const missingRes = await clinicsGet(
        new Request("http://localhost/api/clinics?city=abuja"),
      );
      const missingData = await missingRes.json();

      expect(missingRes.status).toBe(200);
      expect(missingData.source).toBe("curated");
      expect(missingData.city).toBe("Abuja");
      expect(missingData.clinics.length).toBeGreaterThan(0);

      const invalidCoordsRes = await clinicsGet(
        new Request("http://localhost/api/clinics?lat=not-a-number&lng=3.3&city=UnknownCity"),
      );
      const invalidCoordsData = await invalidCoordsRes.json();

      expect(invalidCoordsRes.status).toBe(200);
      expect(invalidCoordsData.source).toBe("curated");
      expect(invalidCoordsData.city).toBe("Lagos");
      expect(invalidCoordsData.clinics.length).toBeGreaterThan(0);

      const outOfRangeRes = await clinicsGet(
        new Request("http://localhost/api/clinics?lat=95&lng=3.3&city=Kano"),
      );
      const outOfRangeData = await outOfRangeRes.json();

      expect(outOfRangeRes.status).toBe(200);
      expect(outOfRangeData.source).toBe("curated");
      expect(outOfRangeData.city).toBe("Kano");

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("falls back to distance-sorted curated hospitals when Overpass fetch throws or times out", async () => {
      const fetchMock = vi.fn().mockRejectedValue(new Error("Network timeout"));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      // Coordinates close to Reddington Hospital VI (6.4307, 3.4146)
      const req = new Request(
        "http://localhost/api/clinics?lat=6.431&lng=3.415&city=Lagos",
      );
      const res = await clinicsGet(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(data.source).toBe("curated");
      expect(data.city).toBe("Lagos");
      expect(data.clinics.length).toBeGreaterThan(0);
      expect(data.clinics[0].name).toContain("Reddington");
      expect(typeof data.clinics[0].distanceKm).toBe("number");
      for (let i = 1; i < data.clinics.length; i += 1) {
        expect(data.clinics[i].distanceKm).toBeGreaterThanOrEqual(
          data.clinics[i - 1].distanceKm,
        );
      }
    });

    it("returns deduplicated, distance-sorted top 8 Overpass clinics on success", async () => {
      const elements = [
        // Unnamed node (should be filtered out since named ones exist)
        {
          type: "node",
          id: 1,
          lat: 6.518,
          lon: 3.355,
          tags: { amenity: "clinic" },
        },
        // Way with center
        {
          type: "way",
          id: 2,
          center: { lat: 6.5177, lon: 3.3547 },
          tags: {
            name: "LUTH Emergency Center",
            amenity: "hospital",
            "addr:street": "Ishaga Road",
            "addr:city": "Lagos",
            phone: "+2348000000000",
          },
        },
        // Duplicate name nearby (should be deduplicated)
        {
          type: "node",
          id: 3,
          lat: 6.5178,
          lon: 3.3548,
          tags: {
            name: "LUTH Emergency Center",
            amenity: "hospital",
          },
        },
        // 8 more distinct clinics at varying distances
        ...Array.from({ length: 8 }, (_, idx) => ({
          type: "node",
          id: 10 + idx,
          lat: 6.52 + (idx + 1) * 0.005,
          lon: 3.355 + (idx + 1) * 0.005,
          tags: {
            name: `Clinic ${idx + 1}`,
            amenity: idx % 2 === 0 ? "clinic" : "hospital",
          },
        })),
      ];

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ elements }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const req = new Request(
        "http://localhost/api/clinics?lat=6.5177&lng=3.3547&city=Lagos",
      );
      const res = await clinicsGet(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(data.source).toBe("overpass");
      expect(data.city).toBe("Lagos");
      expect(data.clinics).toHaveLength(8);
      expect(data.clinics[0].name).toBe("LUTH Emergency Center");
      expect(data.clinics[0].distanceKm).toBe(0);
      expect(data.clinics[0].phone).toBe("+2348000000000");

      const names = data.clinics.map((c: { name: string }) => c.name);
      expect(names.filter((n: string) => n === "LUTH Emergency Center")).toHaveLength(1);
      expect(names).not.toContain("Local Medical Clinic");

      for (let i = 1; i < data.clinics.length; i += 1) {
        expect(data.clinics[i].distanceKm).toBeGreaterThanOrEqual(
          data.clinics[i - 1].distanceKm,
        );
      }
    });

    it("falls back to curated hospitals when Overpass returns non-200 or empty elements", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response("Service Unavailable", { status: 503 }),
      ) as unknown as typeof fetch;

      const non200Res = await clinicsGet(
        new Request("http://localhost/api/clinics?lat=6.5177&lng=3.3547&city=Lagos"),
      );
      const non200Data = await non200Res.json();

      expect(non200Res.status).toBe(200);
      expect(non200Data.source).toBe("curated");
      expect(non200Data.clinics[0].name).toContain("LUTH");

      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ elements: [] }), { status: 200 }),
      ) as unknown as typeof fetch;

      const emptyRes = await clinicsGet(
        new Request("http://localhost/api/clinics?lat=6.5177&lng=3.3547&city=Lagos"),
      );
      const emptyData = await emptyRes.json();

      expect(emptyRes.status).toBe(200);
      expect(emptyData.source).toBe("curated");
      expect(emptyData.clinics.length).toBeGreaterThan(0);
    });

    it("uses Local Medical Clinic fallback label when Overpass only returns unnamed facilities", async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            elements: [
              {
                type: "node",
                id: 99,
                lat: 6.52,
                lon: 3.36,
                tags: { amenity: "clinic" },
              },
            ],
          }),
          { status: 200 },
        ),
      ) as unknown as typeof fetch;

      const res = await clinicsGet(
        new Request("http://localhost/api/clinics?lat=6.5177&lng=3.3547&city=Lagos"),
      );
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.source).toBe("overpass");
      expect(data.clinics).toHaveLength(1);
      expect(data.clinics[0].name).toBe("Local Medical Clinic");
      expect(data.clinics[0].type).toBe("clinic");
    });
  });
});
