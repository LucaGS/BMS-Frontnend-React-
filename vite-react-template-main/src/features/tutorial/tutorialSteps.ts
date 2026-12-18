import type { NavigateFunction } from 'react-router-dom';
import type { Language } from '@/shared/settings/settingsStore';
import type { TranslateFn, TranslationVars } from '@/shared/i18n';
import { findVisible, isVisible, TutorialStepError, type ElementQuery, type TutorialDirector } from './director';
import { getExampleData, type TutorialExampleData } from './exampleData';
import { createExampleTreePhoto } from './exampleImage';
import type { TutorialCreated } from './tutorialStore';

export type ChapterId = 'intro' | 'area' | 'tree' | 'inspection' | 'photo' | 'report';

export const CHAPTERS: { id: ChapterId; label: string }[] = [
  { id: 'intro', label: 'Überblick' },
  { id: 'area', label: 'Grünfläche' },
  { id: 'tree', label: 'Baum' },
  { id: 'inspection', label: 'Kontrolle' },
  { id: 'photo', label: 'Foto' },
  { id: 'report', label: 'Bericht' },
];

export type StepContext = {
  d: TutorialDirector;
  navigate: NavigateFunction;
  t: TranslateFn;
  language: Language;
  data: TutorialExampleData;
  created: () => TutorialCreated;
  record: (patch: Partial<TutorialCreated>) => void;
  /** Kurzer Statustext im Hinweisfenster, während die Tour etwas vorführt. */
  status: (text: string | null) => void;
};

export type TutorialStep = {
  id: string;
  chapter: ChapterId;
  /** Deutscher Schlüssel, wird über t() übersetzt. */
  title: string;
  body: string;
  /** Kurzer Text, während die Aktionen des Schritts laufen. */
  working?: string;
  vars?: (data: TutorialExampleData) => TranslationVars;
  /** Element, auf das das Spotlight nach den Aktionen zeigt. Ohne Ziel: Hinweis mittig. */
  target?: ElementQuery;
  run?: (ctx: StepContext) => Promise<void>;
};

const tour = (name: string) => `[data-tour="${name}"]`;
const modal = (selector: string) => `.app-modal ${selector}`;

const areaPath = (created: TutorialCreated) =>
  `/green-areas/${created.greenAreaId}/${encodeURIComponent(created.greenAreaName ?? '')}`;

/** Über die echte Navigation wechseln (Tab Bar oder Kopfzeile); falls keine sichtbar ist, direkt. */
const goTo = async (ctx: StepContext, path: string) => {
  const link = findVisible(`[data-tour="nav"] a[href="${path}"]`);
  if (link) {
    await ctx.d.tap(() => link, `Navigation ${path}`);
  } else {
    ctx.navigate(path);
  }
};

const requireCreated = <K extends keyof TutorialCreated>(ctx: StepContext, key: K) => {
  const value = ctx.created()[key];
  if (value == null) {
    throw new TutorialStepError(`Beispieldaten fehlen: ${String(key)}`);
  }
  return value as NonNullable<TutorialCreated[K]>;
};

const findByData = (selector: string, attribute: string, value: string | number) => () =>
  Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (element) => element.getAttribute(attribute) === String(value) && isVisible(element),
  ) ?? null;

const openGreenArea = async (ctx: StepContext) => {
  const created = ctx.created();
  const id = requireCreated(ctx, 'greenAreaId');
  if (!window.location.pathname.startsWith(`/green-areas/${id}/`)) {
    const card = findByData(tour('green-area-card'), 'data-tour-id', id)();
    if (card) {
      await ctx.d.tap(() => card, 'Grünflächen-Karte');
    } else {
      ctx.navigate(areaPath(created));
    }
  }
  await ctx.d.waitFor(tour('green-area-actions'), { label: 'Grünfläche geladen' });
};

const openTree = async (ctx: StepContext) => {
  const treeId = requireCreated(ctx, 'treeId');
  if (window.location.pathname !== `/trees/${treeId}`) {
    const card = findByData(tour('tree-card'), 'data-tour-id', treeId)();
    if (card) {
      await ctx.d.tap(() => card.querySelector('button') ?? card, 'Baumkarte');
    } else {
      ctx.navigate(`/trees/${treeId}`);
    }
  }
  await ctx.d.waitFor(tour('tree-start-inspection'), { label: 'Baum geladen' });
};

const formIsLoading = () => {
  const form = document.querySelector(modal(tour('tree-form')));
  return form?.getAttribute('data-tour-loading') === 'true';
};

export const TUTORIAL_STEPS: TutorialStep[] = [
  // ── Überblick ─────────────────────────────────────────────────────────────
  {
    id: 'today',
    chapter: 'intro',
    title: 'Ihre Startseite „Heute“',
    body: 'Hier sehen Sie jeden Morgen auf einen Blick, welche Bäume fällig sind, und starten Kontrollen mit einem Tipp. Noch ist alles leer – das ändern wir jetzt gemeinsam.',
    working: 'Startseite wird geöffnet …',
    target: tour('dashboard-header'),
    run: async (ctx) => {
      if (window.location.pathname !== '/') {
        ctx.navigate('/');
      }
      await ctx.d.waitFor(tour('dashboard-header'), { label: 'Startseite' });
      window.scrollTo({ top: 0, behavior: ctx.d.reducedMotion ? 'auto' : 'smooth' });
      await ctx.d.beat(300);
    },
  },
  {
    id: 'nav',
    chapter: 'intro',
    title: 'Alles in Reichweite',
    body: 'Über die Navigation erreichen Sie jederzeit Bäume, Grünflächen, den Kontrollverlauf und die Einstellungen. Am Handy sitzt sie unten – genau da, wo Ihr Daumen ist.',
    target: tour('nav'),
  },

  // ── Grünfläche ────────────────────────────────────────────────────────────
  {
    id: 'area-intro',
    chapter: 'area',
    title: 'Zuerst: eine Grünfläche',
    body: 'Jeder Baum gehört zu einer Grünfläche – zum Beispiel ein Park, ein Friedhof oder die Straße eines Kunden. So bleiben Bestände sauber getrennt und Berichte lassen sich pro Fläche erstellen.',
    working: 'Grünflächen werden geöffnet …',
    target: tour('green-area-add'),
    run: async (ctx) => {
      await goTo(ctx, '/green-areas');
      await ctx.d.waitFor(tour('green-area-add'), { label: 'Grünfläche hinzufügen' });
      await ctx.d.beat(250);
    },
  },
  {
    id: 'area-form',
    chapter: 'area',
    title: 'Name und Lage',
    body: 'Ich trage einen Namen und die Koordinaten ein. Statt Zahlen zu tippen, können Sie später einfach „Karte anzeigen“ wählen und den Punkt auf der Karte setzen. Die Lage dient als Kartenmitte für neue Bäume.',
    working: 'Formular wird ausgefüllt …',
    target: modal(tour('green-area-form')),
    run: async (ctx) => {
      await ctx.d.tap(tour('green-area-add'), 'Grünfläche hinzufügen');
      await ctx.d.type(modal('#newGreenArea'), ctx.data.greenAreaName);
      await ctx.d.type(modal('#latitude'), ctx.data.greenAreaLatitude);
      await ctx.d.type(modal('#longitude'), ctx.data.greenAreaLongitude);
    },
  },
  {
    id: 'area-created',
    chapter: 'area',
    title: 'Grünfläche angelegt',
    body: '„{name}“ steht jetzt in Ihrer Liste. Ein Tipp darauf öffnet Baumliste, Karte und Export.',
    working: 'Wird gespeichert …',
    vars: (data) => ({ name: data.greenAreaName }),
    target: () => findByData(tour('green-area-card'), 'data-tour-name', getCurrentAreaName())(),
    run: async (ctx) => {
      currentAreaName = ctx.data.greenAreaName;
      await ctx.d.tap(modal(tour('green-area-submit')), 'Hinzufügen');
      const card = await ctx.d.waitFor(findByData(tour('green-area-card'), 'data-tour-name', ctx.data.greenAreaName), {
        label: 'neue Grünfläche',
      });
      ctx.record({ greenAreaId: Number(card.getAttribute('data-tour-id')), greenAreaName: ctx.data.greenAreaName });
      await ctx.d.reveal(card);
    },
  },

  // ── Baum ──────────────────────────────────────────────────────────────────
  {
    id: 'area-details',
    chapter: 'tree',
    title: 'Die Grünfläche im Detail',
    body: 'Mit „Baum anlegen“ erfassen Sie Bäume. Am Handy wechseln Sie zwischen Liste und Karte, und unter „⋯“ liegen Bearbeiten, Druckansicht und PDF-Export.',
    working: 'Grünfläche wird geöffnet …',
    target: tour('green-area-actions'),
    run: openGreenArea,
  },
  {
    id: 'tree-basis',
    chapter: 'tree',
    title: 'Baum erfassen – Schritt 1',
    body: 'Art, Baumnummer und Standort. Die nächste freie Nummer schlägt BMS automatisch vor, und die Koordinaten starten in der Mitte der Grünfläche.',
    working: 'Basisdaten werden eingetragen …',
    target: modal(tour('tree-form')),
    run: async (ctx) => {
      await ctx.d.tap(tour('tree-add'), 'Baum hinzufügen');
      await ctx.d.waitFor(modal('#species'), { label: 'Baumformular' });
      await ctx.d.waitUntil(() => !formIsLoading(), { label: 'Vorschläge geladen' });
      await ctx.d.type(modal('#species'), ctx.data.species);
      const numberInput = (await ctx.d.waitFor(modal('#number'))) as HTMLInputElement;
      if (!numberInput.value.trim()) {
        await ctx.d.type(() => numberInput, '1');
      } else {
        await ctx.d.point(() => numberInput);
        await ctx.d.beat(500);
      }
      ctx.record({ treeNumber: Number.parseInt(numberInput.value, 10) || 1 });
      await ctx.d.type(modal('#latitude'), ctx.data.treeLatitude);
      await ctx.d.type(modal('#longitude'), ctx.data.treeLongitude);
    },
  },
  {
    id: 'tree-gps',
    chapter: 'tree',
    title: 'Tipp für draußen: GPS',
    body: 'Vor Ort tippen Sie einfach auf „Aktuellen Standort übernehmen“. Die Koordinaten kommen dann direkt vom Handy, meist auf wenige Meter genau.',
    target: modal(tour('tree-gps')),
    run: async (ctx) => {
      await ctx.d.point(modal(tour('tree-gps')));
    },
  },
  {
    id: 'tree-data',
    chapter: 'tree',
    title: 'Schritt 2: Baumdaten',
    body: 'Höhe, Kronendurchmesser und Anzahl der Stämme. Die Sicherheitserwartung des Verkehrs steht auf „Höher“, weil die Linde direkt an einem Spielplatzweg steht.',
    working: 'Baumdaten werden eingetragen …',
    target: modal(tour('tree-form')),
    run: async (ctx) => {
      await ctx.d.tap(modal(tour('tree-next')), 'Weiter');
      await ctx.d.type(modal('#treeSizeMeters'), ctx.data.treeHeight);
      await ctx.d.type(modal('#crownDiameterMeters'), ctx.data.crownDiameter);
      await ctx.d.type(modal('#numberOfTrunks'), ctx.data.numberOfTrunks);
      await ctx.d.select(modal('#trafficSafetyExpectation'), ctx.data.trafficSafetyExpectation);
    },
  },
  {
    id: 'tree-trunk',
    chapter: 'tree',
    title: 'Schritt 3: Stamm',
    body: 'Zum Schluss der Stammdurchmesser. Bei mehrstämmigen Bäumen tragen Sie bis zu drei Werte ein.',
    working: 'Stammdurchmesser wird eingetragen …',
    target: modal(tour('tree-form')),
    run: async (ctx) => {
      await ctx.d.tap(modal(tour('tree-next')), 'Weiter');
      await ctx.d.type(modal('#trunkDiameter1'), ctx.data.trunkDiameter);
      // Prefill vom letzten Baum darf hier nicht hängen bleiben.
      for (const selector of ['#trunkDiameter2', '#trunkDiameter3']) {
        const input = document.querySelector<HTMLInputElement>(modal(selector));
        if (input && input.value !== '') {
          await ctx.d.type(() => input, '');
        }
      }
    },
  },
  {
    id: 'tree-created',
    chapter: 'tree',
    title: 'Der erste Baum steht',
    body: 'Die Karte zeigt sofort das Wichtigste: Nummer, Fälligkeit und letzte Kontrolle. Noch nie kontrolliert heißt: Dieser Baum ist fällig.',
    working: 'Baum wird gespeichert …',
    target: () => findByData(tour('tree-card'), 'data-tour-id', getCurrentTreeId())(),
    run: async (ctx) => {
      // Falls die Nummer inzwischen vergeben ist, mit der nächsten erneut versuchen.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        // Schritt 3 zeigt das Nummernfeld nicht mehr; die Nummer stammt aus Schritt 1.
        const numberValue = String(ctx.created().treeNumber ?? '');
        await ctx.d.tap(modal(tour('tree-submit')), 'Baum hinzufügen');
        await ctx.d.waitUntil(
          () =>
            !document.querySelector(modal(tour('tree-form'))) ||
            Boolean(document.querySelector(modal(`${tour('tree-form')} .alert-danger`))),
          { label: 'Baum gespeichert' },
        );
        if (!document.querySelector(modal(tour('tree-form')))) {
          const card = await ctx.d.waitFor(findByData(tour('tree-card'), 'data-tour-number', numberValue), {
            label: 'neuer Baum',
          });
          const treeId = Number(card.getAttribute('data-tour-id'));
          currentTreeId = treeId;
          ctx.record({ treeId });
          await ctx.d.reveal(card);
          return;
        }
        const next = (Number.parseInt(numberValue, 10) || 0) + 1;
        ctx.record({ treeNumber: next });
        await ctx.d.type(modal('#number'), String(next));
        await ctx.d.tap(modal(tour('tree-next')), 'Weiter');
        await ctx.d.tap(modal(tour('tree-next')), 'Weiter');
      }
      throw new TutorialStepError('Baum konnte nicht gespeichert werden.');
    },
  },

  // ── Kontrolle ─────────────────────────────────────────────────────────────
  {
    id: 'tree-open',
    chapter: 'inspection',
    title: 'Alles zum Baum an einem Ort',
    body: 'Stammdaten, Kontrollverlauf und Fotos. Der große grüne Knopf startet die Kontrolle – direkt am Baum, mit einer Hand bedienbar.',
    working: 'Baum wird geöffnet …',
    target: tour('tree-actions'),
    run: openTree,
  },
  {
    id: 'inspection-basis',
    chapter: 'inspection',
    title: 'Kontrolle – Schritt 1: Basis',
    body: 'Die Kontrolle öffnet sich als eigene Seite. Datum und Uhrzeit sind schon gesetzt, das Intervall plant die nächste Kontrolle automatisch.',
    working: 'Basisdaten werden eingetragen …',
    target: tour('inspection-form'),
    run: async (ctx) => {
      await ctx.d.tap(tour('tree-start-inspection'), 'Kontrolle starten');
      await ctx.d.waitFor('#performedAt', { label: 'Kontrollformular' });
      await ctx.d.point('#performedAt');
      await ctx.d.type('#newInspectionIntervall', ctx.data.inspectionInterval);
      await ctx.d.select('#developmentalStage', ctx.data.developmentalStage);
      await ctx.d.select('#vitality', ctx.data.vitality);
    },
  },
  {
    id: 'inspection-template',
    chapter: 'inspection',
    title: 'Folgekontrollen in Sekunden',
    body: 'Bei einer Folgekontrolle übernimmt BMS die Befunde der letzten Kontrolle dieses Baums automatisch, Sie ändern nur, was neu ist. Und keine Sorge: Alles wird laufend als Entwurf gesichert.',
    target: tour('inspection-template'),
    run: async (ctx) => {
      await ctx.d.point(tour('inspection-template'));
    },
  },
  {
    id: 'inspection-crown',
    chapter: 'inspection',
    title: 'Schritt 2: Befunde in der Krone',
    body: 'Befunde werden einfach angehakt und bei Bedarf kurz beschrieben. Häufige Befunde stehen oben, über die Suche finden Sie jeden anderen. Die Kopfzeile zählt mit, wie viele Befunde markiert sind.',
    working: 'Befunde werden erfasst …',
    target: `${tour('inspection-section-crown')} [data-tour-part="header"]`,
    run: async (ctx) => {
      await ctx.d.tap(tour('inspection-next'), 'Weiter');
      await ctx.d.tap('[aria-controls="crown-content"]', 'Krone ausklappen');
      await ctx.d.type('#crownNotes', ctx.data.crownNotes);
      await ctx.d.setChecked('#crown-deadwood', true, 'Totholz');
      await ctx.d.type(
        () => document.querySelector('#crown-deadwood')?.closest('.border')?.querySelector('textarea') ?? null,
        ctx.data.deadwoodDescription,
      );
      await ctx.d.setChecked('#crown-dryBranches', true, 'Trockenäste');
      await ctx.d.reveal(document.querySelector(`${tour('inspection-section-crown')} [data-tour-part="header"]`) as Element);
    },
  },
  {
    id: 'inspection-trunk',
    chapter: 'inspection',
    title: 'Stamm und Stammfuß',
    body: 'Genauso am Stamm: Die alte Schnittwunde ist gut überwallt und wird nur dokumentiert. Stammfuß und Wurzelbereich funktionieren identisch.',
    working: 'Befund am Stamm wird erfasst …',
    target: tour('inspection-section-trunk'),
    run: async (ctx) => {
      await ctx.d.tap('[aria-controls="crown-content"]', 'Krone einklappen');
      await ctx.d.tap('[aria-controls="trunk-content"]', 'Stamm ausklappen');
      await ctx.d.setChecked('#trunk-pruningWound', true, 'Schnittwunde');
      await ctx.d.type(
        () => document.querySelector('#trunk-pruningWound')?.closest('.border')?.querySelector('textarea') ?? null,
        ctx.data.trunkWoundDescription,
      );
      await ctx.d.tap('[aria-controls="trunk-content"]', 'Stamm einklappen');
    },
  },
  {
    id: 'inspection-measure',
    chapter: 'inspection',
    title: 'Schritt 3: Maßnahmen',
    body: 'Typische Maßnahmen wählen Sie per Tipp aus den Vorschlägen, eigene legen Sie einmal an. Die neue Maßnahme „{measure}“ ist ausgewählt, darunter legen Sie die Ausführungsfrist fest.',
    working: 'Maßnahme wird angelegt …',
    vars: (data) => ({ measure: data.measureName }),
    target: tour('inspection-measures'),
    run: async (ctx) => {
      await ctx.d.tap(tour('inspection-next'), 'Weiter');
      await ctx.d.waitFor(tour('inspection-measures'));
      await ctx.d.waitUntil(() => !document.querySelector('[data-tour-measures-loading="true"]'), {
        label: 'Maßnahmen geladen',
      });
      await ctx.d.tap(tour('measure-new'), 'Neue Maßnahme');
      await ctx.d.type('#newMeasureName', ctx.data.measureName);
      await ctx.d.type('#newMeasureDescription', ctx.data.measureDescription);
      await ctx.d.tap(tour('measure-save'), 'Maßnahme speichern');
      const option = await ctx.d.waitFor(findByData(tour('measure-option'), 'data-tour-name', ctx.data.measureName), {
        label: 'neue Maßnahme',
      });
      const measureId = Number(option.getAttribute('data-tour-id'));
      ctx.record({ measureId });
      const checkbox = option.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
      if (checkbox && !checkbox.checked) {
        await ctx.d.tap(() => checkbox, 'Maßnahme auswählen');
      } else {
        await ctx.d.point(() => option);
      }
    },
  },
  {
    id: 'inspection-safety',
    chapter: 'inspection',
    title: 'Verkehrssicher – ja oder nein?',
    body: 'Diese Entscheidung treffen Sie bewusst am Ende, es gibt keine Vorauswahl. Wegen des Totholzes über dem Weg ist die Linde vorerst nicht verkehrssicher.',
    working: 'Ergebnis wird eingetragen …',
    target: tour('safety-unsafe'),
    run: async (ctx) => {
      await ctx.d.type('#description', ctx.data.inspectionDescription);
      await ctx.d.tap(tour('safety-unsafe'), 'Nicht verkehrssicher');
    },
  },
  {
    id: 'inspection-saved',
    chapter: 'inspection',
    title: 'Kontrolle gespeichert',
    body: 'Die nächste Kontrolle ist automatisch in {months} Monaten eingeplant. Von hier geht es direkt zum nächsten fälligen Baum der Grünfläche – ideal für eine Kontrollrunde.',
    working: 'Kontrolle wird gespeichert …',
    vars: (data) => ({ months: data.inspectionInterval }),
    target: tour('inspection-done'),
    run: async (ctx) => {
      await ctx.d.tap(tour('inspection-submit'), 'Kontrolle speichern');
      const view = await ctx.d.waitFor(tour('inspection-view'), { label: 'gespeicherte Kontrolle' });
      ctx.record({ inspectionId: Number(view.getAttribute('data-tour-id')) });
      await ctx.d.reveal(document.querySelector(tour('inspection-done')) as Element);
    },
  },
  {
    id: 'inspection-pdf',
    chapter: 'inspection',
    title: 'Protokoll als PDF',
    body: 'Jede Kontrolle lässt sich einzeln als PDF-Protokoll herunterladen – mit allen Befunden und Maßnahmen. Ideal für die Akte oder als schneller Nachweis für den Kunden.',
    working: 'Kontrolle wird geöffnet …',
    target: tour('inspection-pdf'),
    run: async (ctx) => {
      await ctx.d.tap(tour('inspection-view'), 'Kontrolle ansehen');
      await ctx.d.point(tour('inspection-pdf'));
    },
  },

  // ── Foto ──────────────────────────────────────────────────────────────────
  {
    id: 'photo-intro',
    chapter: 'photo',
    title: 'Fotos dokumentieren den Zustand',
    body: 'Am Handy öffnet sich hier direkt die Kamera. Große Fotos werden vor dem Hochladen automatisch verkleinert – das spart mobile Daten.',
    working: 'Bilder werden geöffnet …',
    target: tour('image-upload'),
    run: async (ctx) => {
      const back = findVisible(tour('inspection-to-tree'));
      if (back) {
        await ctx.d.tap(() => back, 'Zum Baum');
      }
      await openTree(ctx);
      await ctx.d.tap(tour('tree-tab-images'), 'Bilder');
      await ctx.d.waitFor(tour('image-upload'));
    },
  },
  {
    id: 'photo-upload',
    chapter: 'photo',
    title: 'Beispielfoto hochgeladen',
    body: 'Ich habe ein Beispielfoto mit markiertem Totholz hochgeladen. In der Galerie blättern Sie durch alle Bilder eines Baums.',
    working: 'Foto wird hochgeladen …',
    target: tour('image-gallery'),
    run: async (ctx) => {
      const treeNumber = ctx.created().treeNumber ?? '';
      const file = await createExampleTreePhoto(`${ctx.data.photoCaption} ${treeNumber}`.trim(), ctx.data.photoFileName);
      // Am Handy über "Foto aufnehmen" (Kamera), sonst über die Dateiauswahl.
      const input = findVisible('label[for="tree-image-camera"]') ? '#tree-image-camera' : '#tree-image-upload';
      await ctx.d.attachFile(input, file, 'Bildauswahl');
      await ctx.d.waitFor(tour('image-upload-submit'), { label: 'Bildvorschau' });
      await ctx.d.beat(600);
      await ctx.d.tap(tour('image-upload-submit'), 'Jetzt hochladen');
      await ctx.d.waitUntil(
        () => Number(document.querySelector(tour('image-gallery'))?.getAttribute('data-tour-count') ?? '0') > 0,
        { label: 'Foto in Galerie', timeout: 30000 },
      );
      ctx.record({ photoUploaded: true });
      await ctx.d.reveal(document.querySelector(tour('image-gallery')) as Element);
    },
  },

  // ── Bericht ───────────────────────────────────────────────────────────────
  {
    id: 'due-list',
    chapter: 'report',
    title: 'Alle Kontrollen im Verlauf',
    body: 'Unter „Kontrollen“ steht jede erledigte Kontrolle, neueste zuerst – filterbar nach Zeitraum, Grünfläche oder Ergebnis. Was fällig ist, zeigen „Heute“ und die Baumliste.',
    working: 'Kontrollen werden geöffnet …',
    target: tour('inspection-filters'),
    run: async (ctx) => {
      await goTo(ctx, '/inspections');
      await ctx.d.waitFor(tour('inspection-filters'));
    },
  },
  {
    id: 'export-menu',
    chapter: 'report',
    title: 'Der Bericht für den Kunden',
    body: 'Hier exportieren Sie alle Bäume der Grünfläche samt letzter Kontrolle als PDF. Die Druckansicht zeigt zusätzlich die Karte mit allen Standorten.',
    working: 'Grünfläche wird geöffnet …',
    target: tour('green-area-sheet'),
    run: async (ctx) => {
      ctx.navigate(areaPath(ctx.created()));
      await ctx.d.waitFor(tour('green-area-actions'));
      await ctx.d.waitFor(tour('tree-card'), { label: 'Bäume geladen' });
      await ctx.d.tap(tour('green-area-more'), 'Weitere Optionen');
      await ctx.d.waitFor(tour('export-pdf'));
      await ctx.d.point(tour('export-pdf'));
    },
  },
  {
    id: 'export-done',
    chapter: 'report',
    title: 'PDF erstellt',
    body: 'Der Baumdaten-Bericht wurde erzeugt und heruntergeladen. Genau so geben Sie Ihre Ergebnisse an Kunden oder Auftraggeber weiter.',
    working: 'PDF wird erzeugt …',
    target: tour('green-area-actions'),
    run: async (ctx) => {
      const isExporting = () =>
        document.querySelector(tour('green-area-details'))?.getAttribute('data-tour-exporting') === 'true';
      await ctx.d.tap(tour('export-pdf'), 'PDF Export');
      // Start abwarten (kurz), dann das Ende.
      await ctx.d.waitUntil(isExporting, { timeout: 3000 }).catch(() => undefined);
      await ctx.d.waitUntil(() => !isExporting(), { label: 'PDF fertig', timeout: 60000 });
      ctx.record({ pdfExported: true });
    },
  },
  {
    id: 'today-filled',
    chapter: 'report',
    title: 'Zurück auf „Heute“',
    body: 'So sieht Ihre Startseite mit Daten aus: Bestand, fällige Kontrollen und zuletzt kontrollierte Bäume. Ein Tipp auf eine Zahl führt direkt zur passenden Liste.',
    working: 'Startseite wird geöffnet …',
    target: tour('dashboard-stats'),
    run: async (ctx) => {
      await goTo(ctx, '/');
      await ctx.d.waitFor(tour('dashboard-stats'));
      window.scrollTo({ top: 0, behavior: ctx.d.reducedMotion ? 'auto' : 'smooth' });
      await ctx.d.beat(300);
    },
  },
  {
    id: 'settings',
    chapter: 'report',
    title: 'Jederzeit wiederholen',
    body: 'Diese Einführung finden Sie in den Einstellungen unter „Hilfe“. Dort stellen Sie auch Sprache und Hell- oder Dunkelmodus ein.',
    target: `${tour('nav')} a[href="/settings"]`,
  },
];

// Merker für Ziel-Selektoren, die erst während des Schritts bekannt werden.
let currentAreaName = '';
let currentTreeId: number | null = null;
const getCurrentAreaName = () => currentAreaName;
const getCurrentTreeId = () => currentTreeId ?? '';

export const syncStepMemory = (created: TutorialCreated, language: Language) => {
  currentAreaName = created.greenAreaName ?? getExampleData(language).greenAreaName;
  currentTreeId = created.treeId ?? null;
};

/** Ab welchem Schritt nach einer Unterbrechung sinnvoll weitergemacht werden kann. */
export const getResumeStepIndex = (created: TutorialCreated) => {
  const firstOf = (chapter: ChapterId) => TUTORIAL_STEPS.findIndex((step) => step.chapter === chapter);
  if (created.greenAreaId == null) {
    return firstOf('area');
  }
  if (created.treeId == null) {
    return firstOf('tree');
  }
  if (created.inspectionId == null) {
    return firstOf('inspection');
  }
  if (!created.photoUploaded) {
    return firstOf('photo');
  }
  return firstOf('report');
};

export const createStepContext = (
  base: Omit<StepContext, 'data'>,
): StepContext => ({ ...base, data: getExampleData(base.language) });
