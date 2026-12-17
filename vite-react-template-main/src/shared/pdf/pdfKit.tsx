import React from "react";
import { Font, StyleSheet, Text, View } from "@react-pdf/renderer";
import { normalizeVitality } from "@/entities/inspection";
import { formatDateDisplay } from "@/shared/lib/dateFormatting";

/**
 * Gemeinsame Bausteine fuer alle PDF-Exporte (react-pdf).
 * Druckfreundlich: weisser Hintergrund, einfache Linien, Kopf-/Fusszeile mit Seitenzahlen.
 */

// Keine automatische Silbentrennung (sonst z. B. "verkehrssich-er").
Font.registerHyphenationCallback((word) => [word]);

export const pdfColors = {
  text: "#172033",
  muted: "#61718a",
  border: "#c9d3df",
  labelBg: "#f3f6fa",
  accent: "#2f6f3e",
  danger: "#b42318",
  dangerBg: "#fdecea",
  success: "#1e6b35",
  warning: "#9a6700",
};

const FOOTER_HEIGHT = 28;

export const pdfStyles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingHorizontal: 32,
    paddingBottom: 28 + FOOTER_HEIGHT,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: pdfColors.text,
    backgroundColor: "#ffffff",
  },
  header: {
    borderBottomWidth: 2,
    borderBottomColor: pdfColors.accent,
    paddingBottom: 10,
    marginBottom: 14,
  },
  kicker: {
    fontSize: 8,
    color: pdfColors.accent,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    fontFamily: "Helvetica-Bold",
    marginBottom: 4,
  },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  meta: { fontSize: 8.5, color: pdfColors.muted, marginBottom: 2 },
  section: { marginBottom: 14 },
  sectionTitle: {
    fontSize: 9,
    color: pdfColors.muted,
    textTransform: "uppercase",
    letterSpacing: 1,
    fontFamily: "Helvetica-Bold",
    marginBottom: 5,
  },
  table: {
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: pdfColors.border,
  },
  row: { flexDirection: "row" },
  cell: {
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: pdfColors.border,
    paddingVertical: 4,
    paddingHorizontal: 5,
    fontSize: 8.8,
    lineHeight: 1.3,
  },
  cellHeader: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: pdfColors.muted,
    backgroundColor: pdfColors.labelBg,
  },
  cellLabel: {
    fontFamily: "Helvetica-Bold",
    backgroundColor: pdfColors.labelBg,
    color: "#3f4d63",
  },
  danger: { color: pdfColors.danger, fontFamily: "Helvetica-Bold" },
  success: { color: pdfColors.success },
  stats: { flexDirection: "row", marginTop: 8 },
  stat: {
    flexGrow: 1,
    flexBasis: 0,
    borderWidth: 1,
    borderColor: pdfColors.border,
    borderRadius: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginRight: 6,
  },
  statLast: { marginRight: 0 },
  statValue: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  statLabel: {
    fontSize: 7.5,
    color: pdfColors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  footer: {
    position: "absolute",
    left: 32,
    right: 32,
    bottom: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: pdfColors.border,
    paddingTop: 5,
    fontSize: 7.5,
    color: pdfColors.muted,
  },
});

export type PdfCell = {
  text: string;
  width: string;
  label?: boolean;
  tone?: "danger" | "success";
};

/** Tabellenzeile ohne doppelte Linien. Muss in einem `PdfTable` stehen. */
export const PdfRow: React.FC<{ cells: PdfCell[]; header?: boolean }> = ({
  cells,
  header = false,
}) => (
  <View style={pdfStyles.row} wrap={false}>
    {cells.map((cell, index) => (
      <Text
        key={`${index}-${cell.text}`}
        style={[
          pdfStyles.cell,
          { width: cell.width },
          header ? pdfStyles.cellHeader : {},
          !header && cell.label ? pdfStyles.cellLabel : {},
          cell.tone === "danger" ? pdfStyles.danger : {},
          cell.tone === "success" ? pdfStyles.success : {},
        ]}
      >
        {cell.text}
      </Text>
    ))}
  </View>
);

export const PdfTable: React.FC<{
  children: React.ReactNode;
  keepTogether?: boolean;
}> = ({ children, keepTogether = false }) => (
  <View style={pdfStyles.table} wrap={!keepTogether}>
    {children}
  </View>
);

/** Zahl mit Einheit, oder "-" wenn kein Wert vorhanden ist. */
export const formatPdfMeasure = (
  value: number | null | undefined,
  unit: string,
) =>
  typeof value === "number" && !Number.isNaN(value) ? `${value} ${unit}` : "-";

/** Tabellen nur zusammenhalten, wenn sie sicher auf eine Seite passen. */
export const fitsOnOnePage = (...texts: Array<string | null | undefined>) =>
  texts.reduce((sum, text) => sum + (text?.length ?? 0), 0) < 1500;

/** Kopfzeile fuer Folgeseiten und Fusszeile mit Seitenzahl auf jeder Seite. */
export const PdfFooter: React.FC<{ label: string }> = ({ label }) => (
  <View style={pdfStyles.footer} fixed>
    <Text>{label}</Text>
    <Text
      render={({ pageNumber, totalPages }) =>
        `Seite ${pageNumber} von ${totalPages}`
      }
    />
  </View>
);

export const PdfStat: React.FC<{
  value: number | string;
  label: string;
  danger?: boolean;
  last?: boolean;
}> = ({ value, label, danger = false, last = false }) => (
  <View style={[pdfStyles.stat, last ? pdfStyles.statLast : {}]}>
    <Text
      style={[pdfStyles.statValue, danger ? { color: pdfColors.danger } : {}]}
    >
      {String(value)}
    </Text>
    <Text style={pdfStyles.statLabel}>{label}</Text>
  </View>
);

export const formatPdfNumber = (value?: number | null, fallback = "-") =>
  typeof value === "number" && !Number.isNaN(value) ? String(value) : fallback;

export const formatPdfVitality = (value?: string | number | null) => {
  if (typeof value === "string") {
    return value.trim() || "-";
  }
  if (typeof value === "number" && !Number.isNaN(value)) {
    return normalizeVitality(value);
  }
  return "-";
};

export const formatPdfDate = (value?: string | Date | null, fallback = "-") =>
  value ? formatDateDisplay(value, fallback, "de") : fallback;

/** Liefert die aktiv markierten Befunde inkl. Freitext-Beschreibung. */
export const getActiveMarkings = <T extends Record<string, unknown>>(
  items: { key: keyof T; label: string }[],
  data?: Partial<T> | null,
) =>
  items
    .filter(({ key }) => Boolean(data?.[key]))
    .map(({ key, label }) => {
      const descriptionKey = `${String(key)}Description` as keyof T;
      const rawDescription = (
        data as Record<string, unknown> | null | undefined
      )?.[descriptionKey as string];
      const description =
        typeof rawDescription === "string" && rawDescription.trim().length > 0
          ? rawDescription.trim()
          : null;
      return description ? `${label} (${description})` : label;
    });
