import { ImageResponse } from "next/og";

export const alt =
  "TriageNG — Multilingual AI Symptom Triage for Nigeria (English, Pidgin, Yorùbá, Igbo & Hausa)";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FAFAF9",
          padding: "52px 60px",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
          color: "#0F172A",
        }}
      >
        {/* Main clinical card surface */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            height: "100%",
            backgroundColor: "#FFFFFF",
            borderRadius: "28px",
            border: "2px solid #E7E5E4",
            padding: "48px 54px",
            boxShadow: "0 20px 50px rgba(15, 23, 42, 0.06)",
          }}
        >
          {/* Top row: brand mark + 5-language pills */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "16px",
                  backgroundColor: "#0F766E",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg
                  width="34"
                  height="34"
                  viewBox="0 0 32 32"
                  fill="none"
                >
                  <path
                    d="M5 16.5H10.5L13 11L16.5 22L19.5 14L21.5 16.5H27"
                    stroke="#FFFFFF"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <span
                style={{
                  fontSize: "34px",
                  fontWeight: 800,
                  letterSpacing: "-0.03em",
                  color: "#0F172A",
                }}
              >
                TriageNG
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                backgroundColor: "#FAFAF9",
                border: "1.5px solid #E7E5E4",
                borderRadius: "999px",
                padding: "8px 14px",
                fontSize: "18px",
                fontWeight: 600,
                color: "#475569",
              }}
            >
              <span
                style={{
                  backgroundColor: "#F0FDFA",
                  color: "#0F766E",
                  border: "1px solid #99F6E4",
                  borderRadius: "999px",
                  padding: "4px 12px",
                }}
              >
                English
              </span>
              <span style={{ padding: "4px 8px" }}>Pidgin</span>
              <span style={{ padding: "4px 8px" }}>Yorùbá</span>
              <span style={{ padding: "4px 8px" }}>Igbo</span>
              <span style={{ padding: "4px 8px" }}>Hausa</span>
            </div>
          </div>

          {/* Center headline & subhead */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "18px",
              marginTop: "12px",
            }}
          >
            <div
              style={{
                fontSize: "60px",
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: "-0.035em",
                color: "#0F172A",
              }}
            >
              Understand your symptoms in seconds.
            </div>
            <div
              style={{
                fontSize: "26px",
                lineHeight: 1.4,
                color: "#475569",
                maxWidth: "940px",
              }}
            >
              Multilingual AI symptom triage for Nigeria with instant 112 / 767
              red-flag guards, spoken audio guidance, Doctor-Ready Summary Cards,
              and a nearby clinics map.
            </div>
          </div>

          {/* Bottom row: semantic urgency pills + domain */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              paddingTop: "24px",
              borderTop: "1.5px solid #E7E5E4",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  backgroundColor: "#FEF2F2",
                  border: "1.5px solid #FECACA",
                  color: "#991B1B",
                  borderRadius: "999px",
                  padding: "8px 16px",
                  fontSize: "17px",
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "999px",
                    backgroundColor: "#DC2626",
                  }}
                />
                Emergency · 112 / 767
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  backgroundColor: "#FFFBEB",
                  border: "1.5px solid #FDE68A",
                  color: "#92400E",
                  borderRadius: "999px",
                  padding: "8px 16px",
                  fontSize: "17px",
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "999px",
                    backgroundColor: "#D97706",
                  }}
                />
                Visit Clinic (24–48h)
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  backgroundColor: "#ECFDF5",
                  border: "1.5px solid #A7F3D0",
                  color: "#065F46",
                  borderRadius: "999px",
                  padding: "8px 16px",
                  fontSize: "17px",
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "999px",
                    backgroundColor: "#059669",
                  }}
                />
                Safe Home Care
              </div>
            </div>

            <div
              style={{
                fontSize: "20px",
                fontWeight: 700,
                color: "#0F766E",
                letterSpacing: "-0.01em",
              }}
            >
              triageng.vercel.app
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
