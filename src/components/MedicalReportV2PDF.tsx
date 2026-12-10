// Evidence review report (template v2), final and preview.
// Used only for reports packed with src/lib/report-sections.ts.
// In preview mode, locked content is never written into the document.

import React from "react";
import { Page, Text, View, Document, StyleSheet } from "@react-pdf/renderer";
import type { MedicalReportPDFProps } from "./MedicalReportPDF";
import { previewPoint, unpackReport } from "../lib/report-sections";

const BLUE = "#2E5481";
const RED = "#E31E24";
const GREY = "#64748b";

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingHorizontal: 40,
    paddingBottom: 84,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: "#111827",
  },
  // lineHeight goes on text only, always next to its fontSize (react-pdf assumes 18 otherwise).
  // Never on the Page: the footer's page-number text would disappear.
  body: { fontSize: 9.5, lineHeight: 1.45 },
  cardText: { fontSize: 8.5, lineHeight: 1.45 },
  referenceText: { fontSize: 8, lineHeight: 1.45 },
  smallText: { fontSize: 7.5, lineHeight: 1.45 },
  watermark: {
    position: "absolute",
    top: 380,
    left: 0,
    right: 0,
    alignItems: "center",
    transform: "rotate(-40deg)",
  },
  watermarkText: {
    fontSize: 100,
    fontWeight: "bold",
    color: "#efefef",
    lineHeight: 1,
  },
  banner: { backgroundColor: "#F57C1F", padding: 8, marginBottom: 10 },
  bannerTitle: {
    fontSize: 10,
    lineHeight: 1.45,
    fontWeight: "bold",
    color: "#ffffff",
    textAlign: "center",
  },
  bannerText: {
    lineHeight: 1.45,
    fontSize: 8,
    color: "#ffffff",
    textAlign: "center",
    marginTop: 4,
  },
  logoRow: { flexDirection: "row", alignItems: "flex-start" },
  logo: {
    fontSize: 19,
    fontWeight: "bold",
    fontStyle: "italic",
    color: BLUE,
    lineHeight: 1.1,
  },
  ai: {
    lineHeight: 1.45,
    fontSize: 10,
    fontWeight: "bold",
    fontStyle: "italic",
    color: RED,
    marginLeft: 3,
  },
  tagline: {
    lineHeight: 1.45,
    fontSize: 10,
    color: GREY,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: RED,
  },
  title: {
    lineHeight: 1.45,
    fontSize: 14,
    fontWeight: "bold",
    color: BLUE,
    marginTop: 8,
    marginBottom: 6,
  },
  infoRow: { flexDirection: "row", marginBottom: 8 },
  infoCell: { width: "25%" },
  infoLabel: { fontSize: 7.5, lineHeight: 1.45, fontWeight: "bold", color: GREY },
  infoValue: { fontSize: 9.5, lineHeight: 1.45, marginTop: 3 },
  important: {
    backgroundColor: "#FEF3E0",
    borderWidth: 1,
    borderColor: "#F0B45A",
    padding: 8,
    fontSize: 8.5,
    marginBottom: 10,
  },
  bold: { fontWeight: "bold" },
  sectionTitle: {
    lineHeight: 1.45,
    fontSize: 11,
    fontWeight: "bold",
    color: BLUE,
    marginBottom: 5,
  },
  section: { marginBottom: 10 },
  barred: { borderLeftWidth: 2, borderLeftColor: BLUE, paddingLeft: 10 },
  greyBar: { borderLeftColor: GREY },
  tinted: { backgroundColor: "#E4ECF7", padding: 10 },
  small: { fontSize: 7.5, color: GREY },
  locked: { fontSize: 9, lineHeight: 1.45, fontWeight: "bold", color: RED },
  gap: { height: 5 },
  footer: {
    position: "absolute",
    left: 40,
    right: 40,
    bottom: 28,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 6,
  },
  footerText: { fontSize: 7, lineHeight: 1.45, color: BLUE, textAlign: "center" },
  footerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
});

const formatDate = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "[DATE]"
    : date.toLocaleDateString("en-US", {
        timeZone: "UTC",
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
      });
};

type LineKind = "plain" | "evidence" | "scenario" | "bullet";

// One <Text> per typed line, so long boxes can break across pages.
function Lines({
  text,
  kind = "plain",
  textStyle = styles.body,
}: {
  text: string;
  kind?: LineKind;
  textStyle?: typeof styles.body;
}) {
  if (!text.trim()) return <Text style={textStyle}>N/A</Text>;
  return (
    <>
      {text.split("\n").map((raw, i) => {
        const line = raw.trim();
        if (!line) return <View key={i} style={styles.gap} />;
        if (kind === "evidence" && /^strength of evidence/i.test(line)) {
          return (
            <Text key={i} style={[styles.small, styles.smallText, { marginBottom: 4 }]}>
              {line}
            </Text>
          );
        }
        const scenario =
          kind === "scenario" ? /^(scenario\s*\d+\s*:)(.*)$/i.exec(line) : null;
        if (scenario) {
          return (
            <Text key={i} style={[textStyle, { marginTop: 3 }]}>
              <Text style={styles.bold}>{scenario[1]}</Text>
              {scenario[2]}
            </Text>
          );
        }
        const bullet = kind === "bullet" && !/^[•\-*]/.test(line) ? "• " : "";
        return (
          <Text key={i} style={textStyle}>
            {bullet + line}
          </Text>
        );
      })}
    </>
  );
}

function Section({
  title,
  boxStyle = styles.barred,
  children,
}: {
  title: string;
  boxStyle?: React.ComponentProps<typeof View>["style"];
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      {/* minPresenceAhead keeps a title from being left alone at a page end */}
      <Text style={styles.sectionTitle} minPresenceAhead={40}>
        {title}
      </Text>
      <View style={boxStyle}>{children}</View>
    </View>
  );
}

const Locked = ({ what }: { what: string }) => (
  <Text style={styles.locked}>Locked: {what} available after payment.</Text>
);

const LAST_KEY_POINT =
  "These points describe research findings. They are not a conclusion about any person's health.";

const MedicalReportV2PDF = ({
  patient,
  analysis,
  recommendation,
  references,
  mode,
}: MedicalReportPDFProps) => {
  const { meta, boxes } = unpackReport(analysis, recommendation, references);
  const preview = mode === "preview";
  const reportId = meta.id ?? "";
  const date = formatDate(patient.created_at);
  const caseText = (patient.medical_note || "")
    .replace(/^HYPOTHETICAL CASE:\s*/, "")
    .replace(/^\s*PHD\s+CLINICAL\s+REPORT\s*[\r\n]+[-\s]+[\r\n]*/i, "");
  const keyPoints = boxes.d.includes("These points describe research findings")
    ? boxes.d
    : [boxes.d, LAST_KEY_POINT].filter(Boolean).join("\n");
  const info = [
    ...(reportId ? [["REPORT ID", reportId]] : []),
    ["REPORT DATE", date],
    ["EVIDENCE CURRENT TO", date],
    ["SERVICE LEVEL", meta.level ?? "BASIC"],
  ];

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {preview && (
          <View style={styles.watermark} fixed>
            <Text style={styles.watermarkText}>PREVIEW</Text>
          </View>
        )}
        {preview && (
          <View style={styles.banner}>
            <Text style={styles.bannerTitle}>PREVIEW: PARTIAL REPORT</Text>
            <Text style={styles.bannerText}>
              The full report unlocks after payment of {meta.price || "[PRICE]"}.
              See Terms of Payment.
            </Text>
          </View>
        )}

        <View style={styles.logoRow}>
          <Text style={styles.logo}>MedExNews</Text>
          <Text style={styles.ai}>AI</Text>
        </View>
        <Text style={styles.tagline}>
          Science & Cardiology | Evidence-Based Medicine | Educational Evidence
          Review
        </Text>
        <Text style={styles.title}>EVIDENCE REVIEW REPORT (EDUCATIONAL)</Text>
        <View style={styles.infoRow}>
          {info.map(([label, value]) => (
            <View key={label} style={styles.infoCell}>
              <Text style={styles.infoLabel}>{label}</Text>
              <Text style={styles.infoValue}>{value}</Text>
            </View>
          ))}
        </View>
        <View style={styles.important}>
          <Text style={styles.cardText}>
            <Text style={styles.bold}>Important. </Text>
            Educational use only. This report summarizes published research about
            a hypothetical case described by the requester. MedExNews did not
            examine anyone and does not provide medical advice, diagnosis,
            treatment or a second opinion. No physician-patient relationship is
            created. Do not start, stop or change any treatment because of this
            report. Talk with your own physician about any health question. In an
            emergency, call 911.
          </Text>
        </View>

        <Section title="A) HYPOTHETICAL CASE (as described by the requester)">
          <Lines text={caseText} />
          <Text style={[styles.small, styles.smallText, { marginTop: 4 }]}>
            As written by the requester. Not verified.
          </Text>
        </Section>

        <Section title="B) WHAT THE PUBLISHED EVIDENCE SAYS">
          {preview ? (
            <>
              <Lines text={previewPoint(boxes.b)} kind="evidence" />
              <View style={styles.gap} />
              <Locked what="the full evidence summary is" />
            </>
          ) : (
            <Lines text={boxes.b} kind="evidence" />
          )}
        </Section>

        <Section title="C) SCENARIOS FROM THE LITERATURE">
          {preview ? (
            <Locked what="scenarios are" />
          ) : (
            <>
              <Text style={[styles.small, styles.smallText]}>
                Each scenario describes what studies report for a group of
                people, not for any one person.
              </Text>
              <Lines text={boxes.c} kind="scenario" />
            </>
          )}
        </Section>

        <Section
          title="D) KEY POINTS AND LIMITS OF THE EVIDENCE"
          boxStyle={styles.tinted}
        >
          {preview ? (
            <Locked what="key points and limits are" />
          ) : (
            <Lines text={keyPoints} kind="bullet" />
          )}
        </Section>

        <Section title="E) QUESTIONS YOU MAY WISH TO DISCUSS WITH A PHYSICIAN">
          {preview ? (
            <Locked what="questions for a physician are" />
          ) : (
            <Lines text={boxes.e} />
          )}
        </Section>

        <Section title="F) REFERENCES">
          {preview ? (
            <Locked what="references are" />
          ) : (
            <View style={{ fontSize: 8 }}>
              <Lines text={boxes.f} textStyle={styles.referenceText} />
            </View>
          )}
        </Section>

        <Section
          title="G) HOW THIS REPORT WAS PREPARED"
          boxStyle={[styles.barred, styles.greyBar, { fontSize: 8.5 }]}
        >
          <Text style={styles.cardText}>
            AI use: AI tools helped search the literature and draft parts of this
            text. AI is not a doctor and made no decision.
          </Text>
          <Text style={styles.cardText}>
            Human review: reviewed and approved by MedExNews Scientists/Experts
            Team (Scientists/Experts). The Reviewer acts as a scientific
            reviewer, not as anyone&apos;s physician.
          </Text>
          <Text style={styles.cardText}>Conflicts of interest: None declared.</Text>
          <Text style={styles.cardText}>
            Terms: prepared under the Terms & Conditions and Notice to Readers
            accepted by the requester when submitting the request.
          </Text>
        </Section>

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            © 2026 MedZed Inc. MedExNews is a trade name of MedZed Inc. Licensed
            for personal use only (Terms & Conditions, Section 8.2).
          </Text>
          <Text style={styles.footerText}>
            Educational content only. MedExNews does not provide medical advice,
            diagnosis or treatment.
          </Text>
          <View style={styles.footerRow}>
            <Text style={styles.small}>
              {reportId ? `Report ID: ${reportId}` : " "}
            </Text>
            <Text
              style={styles.small}
              render={({ pageNumber, totalPages }) =>
                `Page ${pageNumber} of ${totalPages}`
              }
            />
          </View>
        </View>
      </Page>
    </Document>
  );
};

export default MedicalReportV2PDF;
