// Packs the Admin's report boxes (B, C, D, E, F) into the three existing report
// columns (analysis, recommendation, references) and splits them back for the PDF.
// A report without these markers is an old report and keeps the old PDF layout.

export interface ReportMeta {
  id: string;
  level: "BASIC" | "EXTENDED";
  price: string;
}

export interface ReportBoxes {
  b: string;
  c: string;
  d: string;
  e: string;
  f: string;
}

const MARKER_LINE = /^[ \t]*\[\[MXN2:([A-Z]+)\]\][ \t]*$/m;
const FIRST_MARKER = "[[MXN2:META]]";
const PREVIEW_MAX_CHARS = 600;

export function isPackedReport(analysis: string | null | undefined): boolean {
  return (analysis ?? "").trimStart().startsWith(FIRST_MARKER);
}

export function buildReportId(createdAt: string, id: unknown): string {
  const year = new Date(createdAt).getUTCFullYear();
  const raw = String(id);
  const suffix = /^\d+$/.test(raw)
    ? raw.padStart(6, "0")
    : raw.slice(0, 8).toUpperCase();
  return `MXN-${Number.isNaN(year) ? "0000" : year}-${suffix}`;
}

function clean(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\[\[MXN2:[A-Z]+\]\]/g, "")
    .trim();
}

function block(name: string, body: string): string {
  return `[[MXN2:${name}]]\n${body}`;
}

/** Returns three empty strings while box B is empty, so such a report cannot be sent. */
export function packReport(meta: ReportMeta, boxes: ReportBoxes) {
  if (!clean(boxes.b)) {
    return { analysis: "", recommendation: "", references: "" };
  }
  return {
    analysis: [
      block("META", JSON.stringify(meta)),
      block("B", clean(boxes.b)),
      block("C", clean(boxes.c)),
    ].join("\n"),
    recommendation: [
      block("D", clean(boxes.d)),
      block("E", clean(boxes.e)),
    ].join("\n"),
    references: block("F", clean(boxes.f)),
  };
}

function splitBlocks(text: string): Record<string, string> {
  const parts = text.split(new RegExp(MARKER_LINE.source, "m"));
  const blocks: Record<string, string> = {};
  for (let i = 1; i + 1 < parts.length; i += 2) {
    blocks[parts[i]] = parts[i + 1].trim();
  }
  return blocks;
}

export function unpackReport(
  analysis: string | undefined,
  recommendation: string | undefined,
  references: string | undefined,
): { meta: Partial<ReportMeta>; boxes: ReportBoxes } {
  const blocks = splitBlocks(
    [analysis, recommendation, references].map((t) => t ?? "").join("\n"),
  );
  let meta: Partial<ReportMeta> = {};
  try {
    meta = JSON.parse(blocks.META ?? "{}") as Partial<ReportMeta>;
  } catch {
    /* damaged header: the PDF shows blanks instead */
  }
  return {
    meta,
    boxes: {
      b: blocks.B ?? "",
      c: blocks.C ?? "",
      d: blocks.D ?? "",
      e: blocks.E ?? "",
      f: blocks.F ?? "",
    },
  };
}

/**
 * Point 1 of box B, the only part shown in the preview. Errs on the side of
 * showing less: without a recognisable "2." only the first line is shown.
 */
export function previewPoint(boxB: string): string {
  const lines = boxB.split("\n").map((l) => l.trim());
  const second = lines.findIndex((l) => /^2[.)](?!\d)/.test(l));
  let kept: string[];
  if (second > 0) {
    kept = lines.slice(0, second);
  } else {
    const first = lines.findIndex((l) => l.length > 0);
    kept = [lines[first] ?? ""];
    if (/^strength of evidence/i.test(lines[first + 1] ?? "")) {
      kept.push(lines[first + 1]);
    }
  }
  // "2." typed on the same line as point 1
  const head = kept.join("\n").split(/\s2[.)]\s/)[0].trim();
  return head.length <= PREVIEW_MAX_CHARS
    ? head
    : `${head.slice(0, PREVIEW_MAX_CHARS).trimEnd()}…`;
}
