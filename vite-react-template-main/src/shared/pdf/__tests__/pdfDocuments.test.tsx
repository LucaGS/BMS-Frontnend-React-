/* eslint-disable @typescript-eslint/no-explicit-any */
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import GreenAreaDataPdfDocument from "@/features/green-areas/components/GreenAreaDataPdfDocument";
import InspectionPdfDocument from "@/features/inspections/components/InspectionPdfDocument";

const insp = (i: number) =>
  ({
    id: i,
    treeId: i,
    performedAt: "2026-05-0" + ((i % 9) + 1),
    isSafeForTraffic: i % 4 !== 0,
    vitality: (i % 4) as any,
    developmentalStage: "Reifephase",
    newInspectionIntervall: 12,
    description:
      i % 3 === 0
        ? "Totholz im oberen Kronenbereich, Rückschnitt empfohlen. ".repeat(
            (i % 5) + 1,
          )
        : "",
    arboriculturalMeasureIds: [1],
    arboriculturalMeasures: [
      { id: 1, measureName: "Totholzentfernung", description: "bis 15.03." },
    ],
    crownInspection: {
      notes: "Leichte Kronenverlichtung",
      deadWood: true,
    } as any,
    trunkInspection: { notes: "" } as any,
    stemBaseInspection: {
      notes: "Pilzfruchtkörper am Wurzelanlauf ".repeat(i % 7),
    } as any,
  }) as any;
const trees = Array.from({ length: 14 }, (_, k) => ({
  tree: {
    id: k,
    greenAreaId: 1,
    number: k + 1,
    species: ["Stieleiche", "Rotbuche", "Bergahorn"][k % 3],
    nextInspection: k % 3 === 0 ? "2026-01-01" : "2027-06-01",
    latitude: 49.65 + k / 1000,
    longitude: 9.99,
    trafficSafetyExpectation: "Normal",
  } as any,
  inspection: k % 5 === 4 ? null : insp(k),
  mapImage: null,
}));
describe("PDF-Exporte", () => {
  it("erzeugt den Grünflächenbericht mit Übersicht und Baumdetails", async () => {
    const buffer = await renderToBuffer(
      <GreenAreaDataPdfDocument
        greenAreaName="Stadtpark Nord"
        trees={trees}
        exportedAt={new Date("2026-12-17")}
      />,
    );
    expect(buffer.subarray(0, 4).toString()).toBe("%PDF");
  }, 60000);

  it("erzeugt das Kontrollprotokoll eines Baums", async () => {
    const buffer = await renderToBuffer(
      <InspectionPdfDocument
        title="Kontrolle Baum 4"
        tree={trees[3].tree}
        inspection={insp(3)}
        measures={[
          {
            id: 1,
            measureName: "Totholzentfernung",
            description: "bis 15.03.",
          },
        ]}
      />,
    );
    expect(buffer.subarray(0, 4).toString()).toBe("%PDF");
  }, 60000);
});
