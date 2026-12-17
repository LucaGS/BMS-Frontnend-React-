import React from "react";
import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { type Inspection } from "@/features/inspections";
import {
  type CrownInspectionState,
  type StemBaseInspectionState,
  type TrunkInspectionState,
  crownCheckboxes,
  stemBaseCheckboxes,
  trunkCheckboxes,
} from "@/features/inspections/forms/inspectionFormConfig";
import type { Tree } from "@/features/trees/types";
import { hasValidCoordinates } from "@/shared/maps/leafletUtils";
import { formatCoordinateDisplay } from "@/shared/lib/coordinateFormatting";
import {
  PdfFooter,
  PdfRow,
  PdfTable,
  formatPdfDate,
  formatPdfNumber,
  formatPdfVitality,
  formatPdfMeasure,
  getActiveMarkings,
  pdfStyles,
} from "@/shared/pdf/pdfKit";

export type InspectionDetail = Inspection & {
  crownInspection?: Partial<CrownInspectionState> | null;
  trunkInspection?: Partial<TrunkInspectionState> | null;
  stemBaseInspection?: Partial<StemBaseInspectionState> | null;
};

const LABEL = "24%";
const VALUE = "26%";
const WIDE = "76%";

type InspectionPdfDocumentProps = {
  inspection: InspectionDetail;
  title: string;
  tree?: Tree | null;
  mapImage?: string | null;
  measures?: { id: number; measureName: string; description?: string | null }[];
  exportedAt?: Date;
};

const InspectionPdfDocument: React.FC<InspectionPdfDocumentProps> = ({
  inspection,
  tree,
  mapImage,
  measures = [],
  title,
  exportedAt,
}) => {
  const generatedAt = exportedAt ?? new Date();
  const coordinateLabel = tree
    ? hasValidCoordinates(tree.latitude, tree.longitude, { allowZero: false })
      ? `${formatCoordinateDisplay(tree.latitude)}, ${formatCoordinateDisplay(tree.longitude)}`
      : "Keine Koordinaten"
    : null;

  const measureList = measures.filter((measure) =>
    (inspection.arboriculturalMeasureIds ?? []).includes(measure.id),
  );
  const safetyLabel = inspection.isSafeForTraffic
    ? "Verkehrssicher"
    : "Nicht verkehrssicher";
  const safetyTone = inspection.isSafeForTraffic
    ? undefined
    : ("danger" as const);

  const findingRows: Array<[string, string, string]> = [
    [
      "Krone",
      getActiveMarkings<CrownInspectionState>(
        crownCheckboxes,
        inspection.crownInspection,
      ).join(", ") || "Keine Auffälligkeiten",
      inspection.crownInspection?.notes?.trim() || "-",
    ],
    [
      "Stamm",
      getActiveMarkings<TrunkInspectionState>(
        trunkCheckboxes,
        inspection.trunkInspection,
      ).join(", ") || "Keine Auffälligkeiten",
      inspection.trunkInspection?.notes?.trim() || "-",
    ],
    [
      "Stammfuß und Wurzelbereich",
      getActiveMarkings<StemBaseInspectionState>(
        stemBaseCheckboxes,
        inspection.stemBaseInspection,
      ).join(", ") || "Keine Auffälligkeiten",
      inspection.stemBaseInspection?.notes?.trim() || "-",
    ],
  ];

  return (
    <Document
      title={title}
      subject="Baumkontrolle"
      creator="BaumManagmentSystem"
    >
      <Page size="A4" style={pdfStyles.page}>
        <PdfFooter label={`${title} · Stand ${formatPdfDate(generatedAt)}`} />

        <View style={pdfStyles.header}>
          <Text style={pdfStyles.kicker}>Kontrollprotokoll</Text>
          <Text style={pdfStyles.title}>{title}</Text>
          <Text
            style={[
              pdfStyles.meta,
              inspection.isSafeForTraffic ? {} : pdfStyles.danger,
            ]}
          >
            {safetyLabel} · kontrolliert am{" "}
            {formatPdfDate(inspection.performedAt)}
          </Text>
        </View>

        {tree ? (
          <View style={pdfStyles.section}>
            <Text style={pdfStyles.sectionTitle}>Baum</Text>
            <PdfTable>
              <PdfRow
                cells={[
                  { text: "Baumnummer", width: LABEL, label: true },
                  { text: formatPdfNumber(tree.number), width: VALUE },
                  { text: "Art", width: LABEL, label: true },
                  { text: tree.species || "Unbekannte Art", width: VALUE },
                ]}
              />
              <PdfRow
                cells={[
                  { text: "Koordinaten", width: LABEL, label: true },
                  { text: coordinateLabel ?? "Keine Angabe", width: VALUE },
                  { text: "Anzahl Stämme", width: LABEL, label: true },
                  { text: formatPdfNumber(tree.numberOfTrunks), width: VALUE },
                ]}
              />
              <PdfRow
                cells={[
                  { text: "Baumhöhe", width: LABEL, label: true },
                  {
                    text: formatPdfMeasure(tree.treeSizeMeters, "m"),
                    width: VALUE,
                  },
                  { text: "Kronendurchmesser", width: LABEL, label: true },
                  {
                    text: formatPdfMeasure(tree.crownDiameterMeters, "m"),
                    width: VALUE,
                  },
                ]}
              />
              <PdfRow
                cells={[
                  { text: "Stammdurchmesser", width: LABEL, label: true },
                  {
                    text:
                      [
                        tree.trunkDiameter1,
                        tree.trunkDiameter2,
                        tree.trunkDiameter3,
                      ]
                        .filter(
                          (value) => typeof value === "number" && value > 0,
                        )
                        .join(" / ") || "-",
                    width: VALUE,
                  },
                  { text: "Sicherheitserwartung", width: LABEL, label: true },
                  { text: tree.trafficSafetyExpectation || "-", width: VALUE },
                ]}
              />
            </PdfTable>
          </View>
        ) : null}

        <View style={pdfStyles.section}>
          <Text style={pdfStyles.sectionTitle}>Kontrolle</Text>
          <PdfTable>
            <PdfRow
              cells={[
                { text: "Datum", width: LABEL, label: true },
                { text: formatPdfDate(inspection.performedAt), width: VALUE },
                { text: "Verkehrssicherheit", width: LABEL, label: true },
                { text: safetyLabel, width: VALUE, tone: safetyTone },
              ]}
            />
            <PdfRow
              cells={[
                { text: "Kontrollintervall", width: LABEL, label: true },
                {
                  text: `${formatPdfNumber(inspection.newInspectionIntervall)} Monate`,
                  width: VALUE,
                },
                { text: "Entwicklungsstadium", width: LABEL, label: true },
                { text: inspection.developmentalStage || "-", width: VALUE },
              ]}
            />
            <PdfRow
              cells={[
                { text: "Vitalität", width: LABEL, label: true },
                { text: formatPdfVitality(inspection.vitality), width: WIDE },
              ]}
            />
            <PdfRow
              cells={[
                { text: "Beschreibung", width: LABEL, label: true },
                {
                  text:
                    inspection.description?.trim() ||
                    "Keine Beschreibung erfasst.",
                  width: WIDE,
                },
              ]}
            />
          </PdfTable>
        </View>

        <View style={pdfStyles.section}>
          <Text style={pdfStyles.sectionTitle} minPresenceAhead={60}>
            Befunde
          </Text>
          <PdfTable>
            <PdfRow
              header
              cells={[
                { text: "Bereich", width: "20%" },
                { text: "Befunde", width: "45%" },
                { text: "Notizen", width: "35%" },
              ]}
            />
            {findingRows.map(([area, markings, notes]) => (
              <PdfRow
                key={area}
                cells={[
                  { text: area, width: "20%", label: true },
                  { text: markings, width: "45%" },
                  { text: notes, width: "35%" },
                ]}
              />
            ))}
          </PdfTable>
        </View>

        <View style={pdfStyles.section}>
          <Text style={pdfStyles.sectionTitle} minPresenceAhead={40}>
            Pflegemaßnahmen
          </Text>
          <PdfTable>
            {measureList.length > 0 ? (
              measureList.map((measure) => (
                <PdfRow
                  key={measure.id}
                  cells={[
                    { text: measure.measureName, width: LABEL, label: true },
                    { text: measure.description?.trim() || "-", width: WIDE },
                  ]}
                />
              ))
            ) : (
              <PdfRow
                cells={[
                  {
                    text: "Keine Pflegemaßnahmen erforderlich.",
                    width: "100%",
                  },
                ]}
              />
            )}
          </PdfTable>
        </View>

        {mapImage ? (
          <View style={pdfStyles.section} wrap={false}>
            <Text style={pdfStyles.sectionTitle}>Karte</Text>
            <Image src={mapImage} style={{ width: "100%", height: 200 }} />
          </View>
        ) : null}
      </Page>
    </Document>
  );
};

export default InspectionPdfDocument;
