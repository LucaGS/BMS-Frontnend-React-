import React from 'react';
import { Document, Image, Page, Text, View } from '@react-pdf/renderer';
import {
  type CrownInspectionState,
  type StemBaseInspectionState,
  type TrunkInspectionState,
  crownCheckboxes,
  stemBaseCheckboxes,
  trunkCheckboxes,
} from '@/features/inspections/forms/inspectionFormConfig';
import { hasValidCoordinates } from '@/shared/maps/leafletUtils';
import { formatCoordinateDisplay } from '@/shared/lib/coordinateFormatting';
import { getNextInspectionStatus } from '@/features/trees/utils/nextInspection';
import type { Tree } from '@/features/trees/types';
import type { LastInspectionDetail, TreeInspectionExport } from './GreenAreaPdfDocument';
import {
  PdfFooter,
  PdfRow,
  PdfStat,
  PdfTable,
  formatPdfDate,
  formatPdfNumber,
  formatPdfVitality,
  fitsOnOnePage,
  getActiveMarkings,
  pdfStyles,
} from '@/shared/pdf/pdfKit';

type GreenAreaDataPdfDocumentProps = {
  greenAreaId?: string;
  greenAreaName?: string;
  trees: TreeInspectionExport[];
  exportedAt?: Date;
  /** Lagekarte mit nummerierten Bäumen (PNG-Data-URL, 1200 x 640). */
  areaMapImage?: string | null;
  /** Hinweis, wenn nur eine Auswahl der Bäume exportiert wurde. */
  selectionNote?: string | null;
};

const getCoordinatesLabel = (tree: Tree) =>
  hasValidCoordinates(tree.latitude, tree.longitude, { allowZero: false })
    ? `${formatCoordinateDisplay(tree.latitude)}, ${formatCoordinateDisplay(tree.longitude)}`
    : 'Keine Koordinaten';

const buildMeasuresList = (inspection?: LastInspectionDetail | null) => {
  if (!inspection) {
    return [] as string[];
  }
  if (inspection.arboriculturalMeasures && inspection.arboriculturalMeasures.length > 0) {
    return inspection.arboriculturalMeasures
      .map((measure) => (measure.description ? `${measure.measureName} (${measure.description})` : measure.measureName))
      .filter(Boolean);
  }
  if (inspection.arboriculturalMeasureIds && inspection.arboriculturalMeasureIds.length > 0) {
    return ['Maßnahmen hinterlegt'];
  }
  return [] as string[];
};

const isOverdue = (tree: Tree) => getNextInspectionStatus(tree.nextInspection, 'de').isOverdue;

const formatNextInspection = (tree: Tree) => {
  const status = getNextInspectionStatus(tree.nextInspection, 'de');
  if (!status.hasValue) {
    return 'Keine geplant';
  }
  const date = formatPdfDate(tree.nextInspection, '-');
  return status.isOverdue ? `${date} (überfällig)` : date;
};

const trafficSafetyLabel = (inspection?: LastInspectionDetail | null) => {
  if (!inspection) {
    return 'Keine Kontrolle';
  }
  return inspection.isSafeForTraffic ? 'Verkehrssicher' : 'Nicht verkehrssicher';
};

const OVERVIEW_WIDTHS = {
  number: '6%',
  species: '19%',
  last: '13%',
  next: '20%',
  safety: '18%',
  vitality: '24%',
};

const DETAIL_LABEL = '24%';
const DETAIL_VALUE = '26%';
const DETAIL_WIDE = '76%';

const GreenAreaDataPdfDocument: React.FC<GreenAreaDataPdfDocumentProps> = ({
  greenAreaName,
  trees,
  exportedAt,
  areaMapImage,
  selectionNote,
}) => {
  const generatedAt = exportedAt ? new Date(exportedAt) : new Date();
  const areaName = greenAreaName ?? 'Unbenannt';
  const sortedTrees = [...trees].sort((a, b) => (a.tree.number ?? 0) - (b.tree.number ?? 0));

  const inspectedCount = sortedTrees.filter((entry) => Boolean(entry.inspection)).length;
  const overdueCount = sortedTrees.filter((entry) => isOverdue(entry.tree)).length;
  const unsafeCount = sortedTrees.filter((entry) => entry.inspection && !entry.inspection.isSafeForTraffic).length;

  return (
    <Document title={`Baumkontrollbericht ${areaName}`} subject="Baumkontrollbericht" creator="BaumManagmentSystem">
      <Page size="A4" style={pdfStyles.page}>
        <PdfFooter label={`${areaName} · Baumkontrollbericht · Stand ${formatPdfDate(generatedAt)}`} />

        <View style={pdfStyles.header}>
          <Text style={pdfStyles.kicker}>Baumkontrollbericht</Text>
          <Text style={pdfStyles.title}>{areaName}</Text>
          <Text style={pdfStyles.meta}>Stand: {formatPdfDate(generatedAt)}</Text>
          {selectionNote ? <Text style={pdfStyles.meta}>{selectionNote}</Text> : null}
          <View style={pdfStyles.stats}>
            <PdfStat value={sortedTrees.length} label="Bäume" />
            <PdfStat value={inspectedCount} label="Kontrolliert" />
            <PdfStat value={overdueCount} label="Kontrolle überfällig" danger={overdueCount > 0} />
            <PdfStat value={unsafeCount} label="Nicht verkehrssicher" danger={unsafeCount > 0} last />
          </View>
        </View>

        {areaMapImage ? (
          <View style={pdfStyles.section} wrap={false}>
            <Text style={pdfStyles.sectionTitle}>Lageplan</Text>
            <Image src={areaMapImage} style={{ width: '100%', height: 283, borderWidth: 1, borderColor: '#c9d3df' }} />
            <Text style={[pdfStyles.meta, { marginTop: 3 }]}>
              Nummern entsprechen den Baumnummern. Rot: Kontrolle überfällig oder nicht verkehrssicher.
            </Text>
          </View>
        ) : null}

        <View style={pdfStyles.section}>
          <Text style={pdfStyles.sectionTitle}>Übersicht</Text>
          <PdfTable>
            <PdfRow
              header
              cells={[
                { text: 'Nr.', width: OVERVIEW_WIDTHS.number },
                { text: 'Art', width: OVERVIEW_WIDTHS.species },
                { text: 'Letzte Kontrolle', width: OVERVIEW_WIDTHS.last },
                { text: 'Nächste Kontrolle', width: OVERVIEW_WIDTHS.next },
                { text: 'Verkehrssicherheit', width: OVERVIEW_WIDTHS.safety },
                { text: 'Vitalität', width: OVERVIEW_WIDTHS.vitality },
              ]}
            />
            {sortedTrees.map(({ tree, inspection }) => (
              <PdfRow
                key={tree.id}
                cells={[
                  {
                    text: formatPdfNumber(tree.number),
                    width: OVERVIEW_WIDTHS.number,
                    label: true,
                  },
                  {
                    text: tree.species || 'Unbekannte Art',
                    width: OVERVIEW_WIDTHS.species,
                  },
                  {
                    text: formatPdfDate(inspection?.performedAt, 'Keine'),
                    width: OVERVIEW_WIDTHS.last,
                  },
                  {
                    text: formatNextInspection(tree),
                    width: OVERVIEW_WIDTHS.next,
                    tone: isOverdue(tree) ? 'danger' : undefined,
                  },
                  {
                    text: trafficSafetyLabel(inspection),
                    width: OVERVIEW_WIDTHS.safety,
                    tone: inspection && !inspection.isSafeForTraffic ? 'danger' : undefined,
                  },
                  {
                    text: inspection ? formatPdfVitality(inspection.vitality) : '-',
                    width: OVERVIEW_WIDTHS.vitality,
                  },
                ]}
              />
            ))}
          </PdfTable>
        </View>

        <Text style={[pdfStyles.sectionTitle, { marginTop: 4 }]} minPresenceAhead={160}>
          Baumdetails
        </Text>
        {sortedTrees.map((entry) => {
          const { tree, inspection } = entry;
          const measures = buildMeasuresList(inspection);
          const findingRows: Array<[string, string, string]> = inspection
            ? [
                [
                  'Krone',
                  getActiveMarkings<CrownInspectionState>(crownCheckboxes, inspection.crownInspection).join(', ') ||
                    'Keine Auffälligkeiten',
                  inspection.crownInspection?.notes?.trim() || '-',
                ],
                [
                  'Stamm',
                  getActiveMarkings<TrunkInspectionState>(trunkCheckboxes, inspection.trunkInspection).join(', ') ||
                    'Keine Auffälligkeiten',
                  inspection.trunkInspection?.notes?.trim() || '-',
                ],
                [
                  'Stammfuß und Wurzelbereich',
                  getActiveMarkings<StemBaseInspectionState>(stemBaseCheckboxes, inspection.stemBaseInspection).join(
                    ', ',
                  ) || 'Keine Auffälligkeiten',
                  inspection.stemBaseInspection?.notes?.trim() || '-',
                ],
              ]
            : [];

          return (
            <View key={tree.id} style={pdfStyles.section}>
              {/* Titel und Stammdaten zusammenhalten, damit der Titel nie allein am Seitenende steht */}
              <View wrap={!fitsOnOnePage(inspection?.description, measures.join(' '))}>
                <Text style={[pdfStyles.title, { fontSize: 13 }]} minPresenceAhead={120}>
                  Baum {formatPdfNumber(tree.number)} · {tree.species || 'Unbekannte Art'}
                </Text>

                <PdfTable>
                  <PdfRow
                    cells={[
                      { text: 'Koordinaten', width: DETAIL_LABEL, label: true },
                      { text: getCoordinatesLabel(tree), width: DETAIL_VALUE },
                      {
                        text: 'Sicherheitserwartung',
                        width: DETAIL_LABEL,
                        label: true,
                      },
                      {
                        text: tree.trafficSafetyExpectation || '-',
                        width: DETAIL_VALUE,
                      },
                    ]}
                  />
                  <PdfRow
                    cells={[
                      {
                        text: 'Letzte Kontrolle',
                        width: DETAIL_LABEL,
                        label: true,
                      },
                      {
                        text: formatPdfDate(inspection?.performedAt, 'Keine Kontrolle'),
                        width: DETAIL_VALUE,
                      },
                      {
                        text: 'Nächste Kontrolle',
                        width: DETAIL_LABEL,
                        label: true,
                      },
                      {
                        text: formatNextInspection(tree),
                        width: DETAIL_VALUE,
                        tone: isOverdue(tree) ? 'danger' : undefined,
                      },
                    ]}
                  />
                  <PdfRow
                    cells={[
                      {
                        text: 'Verkehrssicherheit',
                        width: DETAIL_LABEL,
                        label: true,
                      },
                      {
                        text: trafficSafetyLabel(inspection),
                        width: DETAIL_VALUE,
                        tone: inspection && !inspection.isSafeForTraffic ? 'danger' : undefined,
                      },
                      { text: 'Vitalität', width: DETAIL_LABEL, label: true },
                      {
                        text: inspection ? formatPdfVitality(inspection.vitality) : '-',
                        width: DETAIL_VALUE,
                      },
                    ]}
                  />
                  <PdfRow
                    cells={[
                      {
                        text: 'Entwicklungsstadium',
                        width: DETAIL_LABEL,
                        label: true,
                      },
                      {
                        text: inspection?.developmentalStage || '-',
                        width: DETAIL_VALUE,
                      },
                      {
                        text: 'Kontrollintervall',
                        width: DETAIL_LABEL,
                        label: true,
                      },
                      {
                        text: inspection ? `${formatPdfNumber(inspection.newInspectionIntervall)} Monate` : '-',
                        width: DETAIL_VALUE,
                      },
                    ]}
                  />
                  {inspection?.description?.trim() ? (
                    <PdfRow
                      cells={[
                        {
                          text: 'Beschreibung',
                          width: DETAIL_LABEL,
                          label: true,
                        },
                        {
                          text: inspection.description.trim(),
                          width: DETAIL_WIDE,
                        },
                      ]}
                    />
                  ) : null}
                  <PdfRow
                    cells={[
                      {
                        text: 'Pflegemaßnahmen',
                        width: DETAIL_LABEL,
                        label: true,
                      },
                      {
                        text: measures.length > 0 ? measures.join('\n') : 'Keine',
                        width: DETAIL_WIDE,
                      },
                    ]}
                  />
                </PdfTable>
                {entry.photo ? (
                  <Image src={entry.photo} style={{ width: 170, height: 128, objectFit: 'cover', marginTop: 6 }} />
                ) : null}
              </View>

              {findingRows.length > 0 ? (
                <View style={{ marginTop: 6 }}>
                  <PdfTable keepTogether={fitsOnOnePage(...findingRows.flat())}>
                    <PdfRow
                      header
                      cells={[
                        { text: 'Bereich', width: '20%' },
                        { text: 'Befunde', width: '45%' },
                        { text: 'Notizen', width: '35%' },
                      ]}
                    />
                    {findingRows.map(([area, markings, notes]) => (
                      <PdfRow
                        key={area}
                        cells={[
                          { text: area, width: '20%', label: true },
                          { text: markings, width: '45%' },
                          { text: notes, width: '35%' },
                        ]}
                      />
                    ))}
                  </PdfTable>
                </View>
              ) : null}
            </View>
          );
        })}
      </Page>
    </Document>
  );
};

export default GreenAreaDataPdfDocument;
