import React, { useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE_URL } from '@/shared/config/appConfig';
import {
  COMMON_FINDINGS,
  CRITICAL_FINDINGS,
  CrownInspectionState,
  FormFields,
  OpenSectionsState,
  STANDARD_MEASURES,
  StemBaseInspectionState,
  TrunkInspectionState,
  createInitialCrownInspection,
  createInitialFormFields,
  createInitialStemBaseInspection,
  createInitialTrunkInspection,
  crownCheckboxes,
  DEVELOPMENTAL_STAGE_OPTIONS,
  stemBaseCheckboxes,
  trunkCheckboxes,
  type ToggleField,
} from './inspectionFormConfig';
import { InspectionSection } from './InspectionFormSections';
import type { ArboriculturalMeasure } from '@/entities/arboriculturalMeasure';
import { mapMeasuresFromApi } from '@/entities/arboriculturalMeasure';
import { MEASURE_DEADLINE_OPTIONS, normalizeVitality, VITALITY_OPTIONS } from '@/entities/inspection';
import { authFetch } from '@/shared/lib/auth';
import { translate as t } from '@/shared/i18n';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { calculateNextInspectionDate } from '@/features/inspections/utils/nextInspectionDate';

export type CreatedInspectionInfo = {
  inspectionId?: number;
  performedAt: string;
  newInspectionIntervall: number;
  isSafeForTraffic?: boolean;
  edited?: boolean;
};

type InspectionFormProps = {
  treeId: number;
  /** Rohdaten einer bestehenden Kontrolle (API): Formular bearbeitet diese statt eine neue anzulegen. */
  editInspection?: any;
  onInspectionCreated?: (info: CreatedInspectionInfo) => void;
  onCancel?: () => void;
};

/**
 * Entwurf pro Baum im localStorage. Wird das Formular geschlossen (oder der Akku ist leer),
 * sind die angehakten Befunde beim nächsten Öffnen wieder da.
 */
const DRAFT_KEY_PREFIX = 'bms-inspection-draft-';

type InspectionDraft = {
  savedAt: string;
  form: FormFields;
  crown: CrownInspectionState;
  trunk: TrunkInspectionState;
  stemBase: StemBaseInspectionState;
  selectedMeasureIds: number[];
};

const draftKeyFor = (treeId: number) => `${DRAFT_KEY_PREFIX}${treeId}`;

const loadDraft = (treeId: number): InspectionDraft | null => {
  try {
    const raw = localStorage.getItem(draftKeyFor(treeId));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as InspectionDraft;
    if (!parsed || !parsed.form) {
      return null;
    }
    // Ältere Entwürfe kannten keine Frist und hatten "verkehrssicher" vorbelegt.
    return { ...parsed, form: { ...createInitialFormFields(), ...parsed.form } };
  } catch {
    return null;
  }
};

const clearDraft = (treeId: number) => {
  try {
    localStorage.removeItem(draftKeyFor(treeId));
  } catch {
    // localStorage nicht verfügbar: nichts zu tun
  }
};

/** Vergleichswert ohne Kontrolldatum (das ändert sich minütlich und ist allein kein Entwurf). */
const draftFingerprint = (draft: Omit<InspectionDraft, 'savedAt'>) =>
  JSON.stringify({ ...draft, form: { ...draft.form, performedAt: '' } });

type PrefillSource = 'none' | 'tree' | 'global';

const createInitialOpenSections = (): OpenSectionsState => ({
  crown: false,
  trunk: false,
  stemBase: false,
});

const toDateTimeLocalValue = (value: string | null | undefined): string => {
  if (!value) {
    return '';
  }
  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return '';
  }
  const localDate = new Date(parsedDate.getTime() - parsedDate.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
};

const getMostRecentInspection = (inspections: any[]): any | null => {
  if (!Array.isArray(inspections) || inspections.length === 0) {
    return null;
  }
  return [...inspections].sort((a, b) => {
    const dateA = new Date(a?.performedAt ?? a?.date ?? 0).getTime();
    const dateB = new Date(b?.performedAt ?? b?.date ?? 0).getTime();
    if (dateA !== dateB) {
      return dateB - dateA;
    }
    return (typeof b?.id === 'number' ? b.id : 0) - (typeof a?.id === 'number' ? a.id : 0);
  })[0];
};

const mergeSection = <T extends { notes: string }>(inspectionSection: unknown, createInitialState: () => T): T => {
  const initialState = createInitialState();
  const source = (inspectionSection ?? {}) as Record<string, unknown>;
  const mergedState = { ...initialState } as Record<string, unknown>;
  Object.keys(initialState).forEach((key) => {
    const initialValue = (initialState as Record<string, unknown>)[key];
    const nextValue = source[key];
    if (typeof initialValue === 'boolean') {
      mergedState[key] = typeof nextValue === 'boolean' ? nextValue : initialValue;
    } else if (typeof initialValue === 'string') {
      mergedState[key] = typeof nextValue === 'string' ? nextValue : initialValue;
    }
  });
  return mergedState as T;
};

const sectionsOf = (inspectionData: any) => ({
  crown: mergeSection(inspectionData?.crownInspection ?? inspectionData?.crown, createInitialCrownInspection),
  trunk: mergeSection(inspectionData?.trunkInspection ?? inspectionData?.trunk, createInitialTrunkInspection),
  stemBase: mergeSection(
    inspectionData?.stemBaseInspection ?? inspectionData?.stemBase ?? inspectionData?.root,
    createInitialStemBaseInspection,
  ),
});

const measureIdsOf = (inspectionData: any): number[] => {
  if (Array.isArray(inspectionData?.arboriculturalMeasureIds)) {
    return inspectionData.arboriculturalMeasureIds.filter((id: unknown) => typeof id === 'number');
  }
  if (Array.isArray(inspectionData?.arboriculturalMeasures)) {
    return inspectionData.arboriculturalMeasures
      .map((measure: any) => measure?.id)
      .filter((id: unknown) => typeof id === 'number');
  }
  return [];
};

const formFromInspection = (inspectionData: any): FormFields => ({
  ...createInitialFormFields(),
  performedAt: toDateTimeLocalValue(inspectionData?.performedAt) || createInitialFormFields().performedAt,
  isSafeForTraffic: typeof inspectionData?.isSafeForTraffic === 'boolean' ? inspectionData.isSafeForTraffic : null,
  newInspectionIntervall:
    typeof inspectionData?.newInspectionIntervall === 'number' && inspectionData.newInspectionIntervall > 0
      ? inspectionData.newInspectionIntervall
      : createInitialFormFields().newInspectionIntervall,
  developmentalStage: inspectionData?.developmentalStage || DEVELOPMENTAL_STAGE_OPTIONS[0],
  vitality: normalizeVitality(inspectionData?.vitality),
  description: typeof inspectionData?.description === 'string' ? inspectionData.description : '',
  measureDeadline: typeof inspectionData?.measureDeadline === 'string' ? inspectionData.measureDeadline : '',
});

const criticalLabels = <T extends { notes: string }>(state: T, items: ToggleField<T>[], keys: readonly string[]) =>
  items.filter((item) => keys.includes(String(item.key)) && Boolean(state[item.key])).map((item) => t(item.label));

const InspectionForm: React.FC<InspectionFormProps> = ({ treeId, editInspection, onInspectionCreated, onCancel }) => {
  const isEditing = Boolean(editInspection);
  const [restoredDraft] = useState<InspectionDraft | null>(() => (isEditing ? null : loadDraft(treeId)));
  const [initialSections] = useState(() => (isEditing ? sectionsOf(editInspection) : null));
  const [form, setForm] = useState<FormFields>(
    () => (isEditing ? formFromInspection(editInspection) : restoredDraft?.form ?? createInitialFormFields()),
  );
  const [crownInspection, setCrownInspection] = useState<CrownInspectionState>(
    () => initialSections?.crown ?? restoredDraft?.crown ?? createInitialCrownInspection(),
  );
  const [trunkInspection, setTrunkInspection] = useState<TrunkInspectionState>(
    () => initialSections?.trunk ?? restoredDraft?.trunk ?? createInitialTrunkInspection(),
  );
  const [stemBaseInspection, setStemBaseInspection] = useState<StemBaseInspectionState>(
    () => initialSections?.stemBase ?? restoredDraft?.stemBase ?? createInitialStemBaseInspection(),
  );
  const [openSections, setOpenSections] = useState<OpenSectionsState>(createInitialOpenSections());
  const [findingQuery, setFindingQuery] = useState('');
  const [measures, setMeasures] = useState<ArboriculturalMeasure[]>([]);
  const [selectedMeasureIds, setSelectedMeasureIds] = useState<number[]>(
    () => (isEditing ? measureIdsOf(editInspection) : restoredDraft?.selectedMeasureIds ?? []),
  );
  const [draftNotice, setDraftNotice] = useState<string | null>(() => restoredDraft?.savedAt ?? null);
  const emptyFingerprintRef = useRef<string>(
    draftFingerprint({
      form: createInitialFormFields(),
      crown: createInitialCrownInspection(),
      trunk: createInitialTrunkInspection(),
      stemBase: createInitialStemBaseInspection(),
      selectedMeasureIds: [],
    }),
  );
  const submittedRef = useRef(false);
  const [measuresLoading, setMeasuresLoading] = useState(false);
  const [measuresError, setMeasuresError] = useState<string | null>(null);
  const [newMeasure, setNewMeasure] = useState<{ name: string; description: string }>({ name: '', description: '' });
  const [isCreatingMeasure, setIsCreatingMeasure] = useState(false);
  const [editingMeasure, setEditingMeasure] = useState<{ id: number; name: string; description: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [stepError, setStepError] = useState<string | null>(null);
  const [canSubmitOnStepThree, setCanSubmitOnStepThree] = useState(false);
  const [confirmedSafeDespiteFindings, setConfirmedSafeDespiteFindings] = useState(false);
  const [treeHistory, setTreeHistory] = useState<any[] | null>(null);
  const [prefillLoading, setPrefillLoading] = useState(false);
  const [prefillSource, setPrefillSource] = useState<PrefillSource>('none');
  const [prefillMessage, setPrefillMessage] = useState<string | null>(null);
  const [prefillError, setPrefillError] = useState<string | null>(null);

  useEffect(() => {
    if (currentStep !== 3) {
      setCanSubmitOnStepThree(false);
      return;
    }
    // Verhindert ein versehentliches Speichern mit demselben Tipp, der von Schritt 2 auf 3 wechselt.
    const timer = window.setTimeout(() => setCanSubmitOnStepThree(true), 250);
    return () => window.clearTimeout(timer);
  }, [currentStep]);

  const loadMeasures = async () => {
    const response = await authFetch(`${API_BASE_URL}/api/ArboriculturalMeasures/GetAll`);
    if (!response.ok) {
      throw new Error('Failed to load measures');
    }
    const mapped = mapMeasuresFromApi(await response.json());
    setMeasures(mapped);
    return mapped;
  };

  useEffect(() => {
    let active = true;
    setMeasuresLoading(true);
    setMeasuresError(null);
    loadMeasures()
      .catch((loadError) => {
        console.error('Error loading measures:', loadError);
        if (active) {
          setMeasuresError(t('Maßnahmen konnten nicht geladen werden.'));
        }
      })
      .finally(() => {
        if (active) {
          setMeasuresLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchInspectionDetailsById = async (id: number): Promise<any | null> => {
    const response = await authFetch(`${API_BASE_URL}/api/Inspections/${id}`);
    if (!response.ok) {
      return null;
    }
    const data = await response.json().catch(() => null);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  };

  /**
   * Übernimmt Befunde, Intervall, Stadium und Vitalität einer früheren Kontrolle.
   * Datum, Verkehrssicherheit, Maßnahmen und Frist werden bewusst neu festgelegt.
   */
  const applyInspectionPrefill = (inspectionData: any, sourceLabel: string) => {
    const previous = formFromInspection(inspectionData);
    setForm((prev) => ({
      ...prev,
      newInspectionIntervall: previous.newInspectionIntervall,
      developmentalStage: previous.developmentalStage,
      vitality: previous.vitality,
    }));
    const sections = sectionsOf(inspectionData);
    setCrownInspection(sections.crown);
    setTrunkInspection(sections.trunk);
    setStemBaseInspection(sections.stemBase);
    setPrefillError(null);
    setPrefillMessage(sourceLabel);
  };

  // Frühere Kontrollen dieses Baums: bestimmen, ob "Vorlage" überhaupt angeboten wird.
  useEffect(() => {
    if (isEditing) {
      return undefined;
    }
    let active = true;
    const loadHistory = async () => {
      try {
        const response = await authFetch(`${API_BASE_URL}/api/Inspections/ByTreeId/${treeId}`);
        const data = response.ok ? await response.json() : [];
        if (!active) {
          return;
        }
        const history = Array.isArray(data) ? data : [];
        setTreeHistory(history);
        const latest = getMostRecentInspection(history);
        // Folgekontrolle: Befunde der letzten Kontrolle sind der natürliche Ausgangspunkt.
        if (latest && !restoredDraft) {
          setPrefillSource('tree');
          const detailed = typeof latest.id === 'number' ? (await fetchInspectionDetailsById(latest.id)) ?? latest : latest;
          if (active) {
            applyInspectionPrefill(
              detailed,
              t('Befunde der letzten Kontrolle vom {date} übernommen. Bitte nur Änderungen anpassen.', {
                date: formatDateDisplay(latest.performedAt),
              }),
            );
          }
        }
      } catch {
        if (active) {
          setTreeHistory([]);
        }
      }
    };
    void loadHistory();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeId, isEditing]);

  useEffect(() => {
    if (submittedRef.current || isEditing) {
      return undefined;
    }
    const draft = {
      form,
      crown: crownInspection,
      trunk: trunkInspection,
      stemBase: stemBaseInspection,
      selectedMeasureIds,
    };
    const timer = window.setTimeout(() => {
      if (draftFingerprint(draft) === emptyFingerprintRef.current) {
        clearDraft(treeId);
        return;
      }
      try {
        localStorage.setItem(draftKeyFor(treeId), JSON.stringify({ ...draft, savedAt: new Date().toISOString() }));
      } catch {
        // Speicher voll oder gesperrt: Formular funktioniert trotzdem weiter.
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [crownInspection, form, isEditing, selectedMeasureIds, stemBaseInspection, treeId, trunkInspection]);

  const resetForm = () => {
    setForm(createInitialFormFields());
    setCrownInspection(createInitialCrownInspection());
    setTrunkInspection(createInitialTrunkInspection());
    setStemBaseInspection(createInitialStemBaseInspection());
    setOpenSections(createInitialOpenSections());
    setSelectedMeasureIds([]);
    setCurrentStep(1);
    setStepError(null);
    setPrefillSource('none');
    setPrefillMessage(null);
    setPrefillError(null);
    setConfirmedSafeDespiteFindings(false);
  };

  const discardDraft = () => {
    clearDraft(treeId);
    resetForm();
    setDraftNotice(null);
  };

  const updateFormField = <K extends keyof FormFields>(key: K, value: FormFields[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const toggleSection = (key: keyof OpenSectionsState) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const handlePrefillSelection = async (source: PrefillSource) => {
    setPrefillSource(source);
    setPrefillError(null);
    setPrefillMessage(null);

    if (source === 'none') {
      setCrownInspection(createInitialCrownInspection());
      setTrunkInspection(createInitialTrunkInspection());
      setStemBaseInspection(createInitialStemBaseInspection());
      return;
    }

    setPrefillLoading(true);
    try {
      let latest: any | null = null;
      if (source === 'tree') {
        latest = getMostRecentInspection(treeHistory ?? []);
      } else {
        const allResponse = await authFetch(`${API_BASE_URL}/api/Inspections/GetAll`);
        if (!allResponse.ok) {
          throw new Error('Global inspections unavailable');
        }
        const allData = await allResponse.json();
        latest = getMostRecentInspection(Array.isArray(allData) ? allData : []);
      }
      if (!latest) {
        setPrefillError(t('Es ist noch keine Kontrolle vorhanden.'));
        return;
      }
      const detailed = typeof latest.id === 'number' ? (await fetchInspectionDetailsById(latest.id)) ?? latest : latest;
      applyInspectionPrefill(
        detailed,
        source === 'tree'
          ? t('Befunde der letzten Kontrolle vom {date} übernommen. Bitte nur Änderungen anpassen.', {
              date: formatDateDisplay(latest.performedAt),
            })
          : t('Befunde der zuletzt erfassten Kontrolle übernommen. Bitte nur Änderungen anpassen.'),
      );
    } catch (prefillLoadError) {
      console.error('Error loading template inspection:', prefillLoadError);
      setPrefillError(t('Die Vorlage konnte nicht geladen werden.'));
    } finally {
      setPrefillLoading(false);
    }
  };

  const criticalFindings = useMemo(
    () => [
      ...criticalLabels(crownInspection, crownCheckboxes, CRITICAL_FINDINGS.crown),
      ...criticalLabels(trunkInspection, trunkCheckboxes, CRITICAL_FINDINGS.trunk),
      ...criticalLabels(stemBaseInspection, stemBaseCheckboxes, CRITICAL_FINDINGS.stemBase),
    ],
    [crownInspection, trunkInspection, stemBaseInspection],
  );
  const needsSafetyConfirmation = form.isSafeForTraffic === true && criticalFindings.length > 0;

  useEffect(() => {
    setConfirmedSafeDespiteFindings(false);
  }, [form.isSafeForTraffic, criticalFindings.length]);

  const buildPayload = () => ({
    treeId,
    ...form,
    isSafeForTraffic: form.isSafeForTraffic === true,
    developmentalStage: form.developmentalStage.trim(),
    description: form.description.trim(),
    measureDeadline: selectedMeasureIds.length > 0 ? form.measureDeadline : '',
    crownInspection: { ...crownInspection, notes: crownInspection.notes.trim() },
    trunkInspection: { ...trunkInspection, notes: trunkInspection.notes.trim() },
    stemBaseInspection: { ...stemBaseInspection, notes: stemBaseInspection.notes.trim() },
    arboriculturalMeasureIds: selectedMeasureIds,
  });

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (currentStep !== 3 || !canSubmitOnStepThree) {
      setCurrentStep(3);
      setStepError(t('Bitte Angaben in Schritt 3 prüfen und dann speichern.'));
      return;
    }
    if (form.isSafeForTraffic === null) {
      setStepError(t('Bitte festlegen, ob der Baum verkehrssicher ist.'));
      return;
    }
    if (needsSafetyConfirmation && !confirmedSafeDespiteFindings) {
      setStepError(t('Bitte bestätigen, dass der Baum trotz der markierten Befunde verkehrssicher ist.'));
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setStepError(null);

    try {
      const payload = buildPayload();
      const response = await authFetch(
        isEditing ? `${API_BASE_URL}/api/Inspections/${editInspection.id}` : `${API_BASE_URL}/api/Inspections/Create`,
        {
          method: isEditing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        if (isEditing && response.status === 400) {
          setError(t('Kontrollen können nur am Tag ihrer Erstellung geändert werden.'));
          return;
        }
        throw new Error('Failed to save inspection');
      }

      let savedId: number | undefined = isEditing ? editInspection.id : undefined;
      try {
        const saved = await response.json();
        if (typeof saved?.id === 'number') {
          savedId = saved.id;
        }
      } catch {
        // Antwort ohne JSON: Id bleibt unbekannt.
      }

      submittedRef.current = true;
      if (!isEditing) {
        clearDraft(treeId);
      }
      onInspectionCreated?.({
        inspectionId: savedId,
        performedAt: form.performedAt,
        newInspectionIntervall: form.newInspectionIntervall,
        isSafeForTraffic: form.isSafeForTraffic === true,
        edited: isEditing,
      });
      if (!isEditing) {
        resetForm();
      }
    } catch (submitError) {
      console.error('Error saving inspection:', submitError);
      setError(isEditing ? t('Kontrolle konnte nicht gespeichert werden.') : t('Fehler beim Hinzufügen der Kontrolle.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const createMeasure = async (name: string, description = '') => {
    setMeasuresError(null);
    setMeasuresLoading(true);
    try {
      const response = await authFetch(`${API_BASE_URL}/api/ArboriculturalMeasures/Create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ measureName: name.trim(), description: description.trim() }),
      });
      if (!response.ok) {
        throw new Error('Create measure failed');
      }
      let createdId: number | null = null;
      try {
        const created = await response.json();
        createdId = typeof created?.id === 'number' ? created.id : null;
      } catch {
        createdId = null;
      }
      const mapped = await loadMeasures();
      const newest =
        (createdId != null ? mapped.find((measure) => measure.id === createdId) : undefined) ??
        [...mapped].reverse().find((measure) => measure.measureName.trim() === name.trim());
      if (newest) {
        setSelectedMeasureIds((prev) => Array.from(new Set([...prev, newest.id])));
      }
      return true;
    } catch (createError) {
      console.error('Error creating measure:', createError);
      setMeasuresError(t('Maßnahme konnte nicht angelegt werden.'));
      return false;
    } finally {
      setMeasuresLoading(false);
    }
  };

  const saveEditedMeasure = async () => {
    if (!editingMeasure || !editingMeasure.name.trim()) {
      return;
    }
    setMeasuresError(null);
    try {
      const response = await authFetch(`${API_BASE_URL}/api/ArboriculturalMeasures/${editingMeasure.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ measureName: editingMeasure.name.trim(), description: editingMeasure.description.trim() }),
      });
      if (!response.ok) {
        throw new Error('Update measure failed');
      }
      await loadMeasures();
      setEditingMeasure(null);
    } catch (updateError) {
      console.error('Error updating measure:', updateError);
      setMeasuresError(t('Maßnahme konnte nicht gespeichert werden.'));
    }
  };

  const deleteEditedMeasure = async () => {
    if (!editingMeasure) {
      return;
    }
    setMeasuresError(null);
    try {
      const response = await authFetch(`${API_BASE_URL}/api/ArboriculturalMeasures/${editingMeasure.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Delete measure failed');
      }
      setSelectedMeasureIds((prev) => prev.filter((id) => id !== editingMeasure.id));
      await loadMeasures();
      setEditingMeasure(null);
    } catch (deleteError) {
      console.error('Error deleting measure:', deleteError);
      setMeasuresError(t('Maßnahme konnte nicht gelöscht werden. Sie wird eventuell noch in einer Kontrolle verwendet.'));
    }
  };

  const { performedAt, isSafeForTraffic, newInspectionIntervall, developmentalStage, vitality, description } = form;

  const canGoNextFromStepOne = performedAt.trim().length > 0;
  const hasTreeHistory = (treeHistory ?? []).length > 0;
  const latestTreeInspection = getMostRecentInspection(treeHistory ?? []);
  const existingMeasureNames = new Set(measures.map((measure) => measure.measureName.trim().toLocaleLowerCase()));
  const measureSuggestions = STANDARD_MEASURES.filter(
    (name) => !existingMeasureNames.has(t(name).toLocaleLowerCase()) && !existingMeasureNames.has(name.toLocaleLowerCase()),
  );

  const handleNextStep = () => {
    if (currentStep === 1 && !canGoNextFromStepOne) {
      setStepError(t('Bitte zuerst ein Kontrolldatum erfassen.'));
      return;
    }
    setStepError(null);
    setCurrentStep((prev) => (prev === 3 ? prev : ((prev + 1) as 1 | 2 | 3)));
  };

  const handlePreviousStep = () => {
    setStepError(null);
    setCurrentStep((prev) => (prev === 1 ? prev : ((prev - 1) as 1 | 2 | 3)));
  };

  const steps: Array<[1 | 2 | 3, string]> = [
    [1, t('1 Basis')],
    [2, t('2 Befunde')],
    [3, t('3 Abschluss')],
  ];

  return (
    <form onSubmit={handleSubmit} className="inspection-form" data-tour="inspection-form" noValidate>
      {draftNotice && (
        <div className="alert alert-info d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2 py-2" role="status">
          <span>
            {t('Entwurf vom {date} wiederhergestellt.', {
              date: `${formatDateDisplay(draftNotice)} ${new Date(draftNotice).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            })}
          </span>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={discardDraft}>
            {t('Verwerfen und neu beginnen')}
          </button>
        </div>
      )}

      <div className="inspection-stepper mb-3" role="tablist" aria-label={t('Schritte Kontrolle erfassen')}>
        {steps.map(([step, label]) => (
          <button
            key={step}
            type="button"
            role="tab"
            aria-selected={currentStep === step}
            className={`inspection-stepper__step${currentStep === step ? ' inspection-stepper__step--active' : ''}`}
            onClick={() => {
              setStepError(null);
              setCurrentStep(step);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="row g-3">
        {currentStep === 1 && (
          <>
            {!isEditing && (
              <div className="col-12" data-tour="inspection-template">
                <label htmlFor="inspectionTemplate" className="form-label">
                  {t('Befunde übernehmen aus')}
                </label>
                <select
                  id="inspectionTemplate"
                  className="form-select"
                  value={prefillSource}
                  onChange={(event) => void handlePrefillSelection(event.target.value as PrefillSource)}
                  disabled={isSubmitting || prefillLoading}
                >
                  <option value="none">{t('Nichts – leer beginnen')}</option>
                  {hasTreeHistory && latestTreeInspection && (
                    <option value="tree">
                      {t('Letzte Kontrolle dieses Baums ({date})', { date: formatDateDisplay(latestTreeInspection.performedAt) })}
                    </option>
                  )}
                  <option value="global">{t('Zuletzt erfasste Kontrolle (anderer Baum)')}</option>
                </select>
                {prefillLoading && <div className="text-muted small mt-1">{t('Vorlage wird geladen...')}</div>}
                {prefillMessage && <div className="text-success small mt-1">{prefillMessage}</div>}
                {prefillError && <div className="text-danger small mt-1">{prefillError}</div>}
              </div>
            )}

            <div className="col-md-6">
              <label htmlFor="performedAt" className="form-label">
                {t('Kontrolldatum')}
              </label>
              <input
                type="datetime-local"
                className={`form-control${!canGoNextFromStepOne ? ' is-invalid' : ''}`}
                id="performedAt"
                value={performedAt}
                onChange={(event) => updateFormField('performedAt', event.target.value)}
                disabled={isSubmitting || isEditing}
                required
              />
              {!canGoNextFromStepOne && <div className="invalid-feedback">{t('Kontrolldatum ist erforderlich.')}</div>}
            </div>

            <div className="col-md-6">
              <label htmlFor="newInspectionIntervall" className="form-label">
                {t('Kontrollintervall (Monate)')}
              </label>
              <input
                type="number"
                inputMode="numeric"
                className="form-control"
                id="newInspectionIntervall"
                min={1}
                step={1}
                value={newInspectionIntervall}
                onChange={(event) => updateFormField('newInspectionIntervall', Number(event.target.value) || 0)}
                disabled={isSubmitting}
              />
              <small className="text-muted">
                {newInspectionIntervall > 0
                  ? t('Nächste Kontrolle am {date}.', {
                      date: formatDateDisplay(calculateNextInspectionDate(newInspectionIntervall)),
                    })
                  : t('Bitte ein Intervall in Monaten angeben.')}
              </small>
            </div>

            <div className="col-md-6">
              <label htmlFor="developmentalStage" className="form-label">
                {t('Entwicklungsstadium')}
              </label>
              <select
                className="form-select"
                id="developmentalStage"
                value={developmentalStage}
                onChange={(event) => updateFormField('developmentalStage', event.target.value)}
                disabled={isSubmitting}
              >
                {DEVELOPMENTAL_STAGE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {t(option)}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-md-6">
              <label htmlFor="vitality" className="form-label">
                {t('Vitalität')}
              </label>
              <select
                className="form-select"
                id="vitality"
                value={vitality}
                onChange={(event) => updateFormField('vitality', event.target.value as FormFields['vitality'])}
                disabled={isSubmitting}
              >
                {VITALITY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {t(option)}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {currentStep === 2 && (
          <>
            <div className="col-12">
              <label htmlFor="findingSearch" className="visually-hidden">
                {t('Befund suchen')}
              </label>
              <input
                id="findingSearch"
                type="search"
                className="form-control"
                placeholder={t('Befund suchen, z. B. Totholz')}
                value={findingQuery}
                onChange={(event) => setFindingQuery(event.target.value)}
              />
            </div>
            <InspectionSection
              sectionKey="crown"
              title={t('Krone')}
              notesId="crownNotes"
              notesLabel={t('Notizen Krone')}
              notesPlaceholder={t('z. B. Totholz in oberer Krone, Sicherung vorhanden ...')}
              state={crownInspection}
              setState={setCrownInspection}
              items={crownCheckboxes}
              commonKeys={COMMON_FINDINGS.crown}
              query={findingQuery}
              isOpen={openSections.crown}
              onToggle={() => toggleSection('crown')}
              isSubmitting={isSubmitting}
            />
            <InspectionSection
              sectionKey="trunk"
              title={t('Stamm')}
              notesId="trunkNotes"
              notesLabel={t('Notizen Stamm')}
              notesPlaceholder={t('z. B. Wundverschluss, Risse, Harzfluss ...')}
              state={trunkInspection}
              setState={setTrunkInspection}
              items={trunkCheckboxes}
              commonKeys={COMMON_FINDINGS.trunk}
              query={findingQuery}
              isOpen={openSections.trunk}
              onToggle={() => toggleSection('trunk')}
              isSubmitting={isSubmitting}
            />
            <InspectionSection
              sectionKey="stemBase"
              title={t('Stammfuß & Wurzelbereich')}
              notesId="stemBaseNotes"
              notesLabel={t('Notizen Stammfuß')}
              notesPlaceholder={t('z. B. Freilegung, Wurzelräume, Fäule ...')}
              state={stemBaseInspection}
              setState={setStemBaseInspection}
              items={stemBaseCheckboxes}
              commonKeys={COMMON_FINDINGS.stemBase}
              query={findingQuery}
              isOpen={openSections.stemBase}
              onToggle={() => toggleSection('stemBase')}
              isSubmitting={isSubmitting}
            />
            {findingQuery.trim() &&
              ![...crownCheckboxes, ...trunkCheckboxes, ...stemBaseCheckboxes].some((item) =>
                t(item.label).toLocaleLowerCase().includes(findingQuery.trim().toLocaleLowerCase()),
              ) && <div className="col-12 text-muted small">{t('Kein Befund gefunden.')}</div>}
          </>
        )}

        {currentStep === 3 && (
          <>
            <div className="col-12">
              <div
                className="inspection-measures"
                data-tour="inspection-measures"
                data-tour-measures-loading={measuresLoading ? 'true' : 'false'}
              >
                <div className="fw-semibold mb-1">{t('Maßnahmen')}</div>
                {measuresError && <div className="alert alert-danger py-2 mb-2">{measuresError}</div>}
                {measuresLoading && measures.length === 0 ? (
                  <p className="text-muted small mb-0">{t('Maßnahmen werden geladen...')}</p>
                ) : (
                  <div className="d-grid gap-2">
                    {measures.map((measure) => {
                      const checked = selectedMeasureIds.includes(measure.id);
                      if (editingMeasure?.id === measure.id) {
                        return (
                          <div key={measure.id} className="measure-option measure-option--editing">
                            <label htmlFor="editMeasureName" className="form-label small">
                              {t('Name')}
                            </label>
                            <input
                              id="editMeasureName"
                              className="form-control mb-2"
                              value={editingMeasure.name}
                              maxLength={120}
                              onChange={(e) => setEditingMeasure((prev) => (prev ? { ...prev, name: e.target.value } : prev))}
                            />
                            <label htmlFor="editMeasureDescription" className="form-label small">
                              {t('Beschreibung (optional)')}
                            </label>
                            <input
                              id="editMeasureDescription"
                              className="form-control mb-2"
                              value={editingMeasure.description}
                              maxLength={300}
                              onChange={(e) =>
                                setEditingMeasure((prev) => (prev ? { ...prev, description: e.target.value } : prev))
                              }
                            />
                            <div className="d-flex flex-wrap gap-2">
                              <button type="button" className="btn btn-success" onClick={() => void saveEditedMeasure()} disabled={!editingMeasure.name.trim()}>
                                {t('Speichern')}
                              </button>
                              <button type="button" className="btn btn-outline-secondary" onClick={() => setEditingMeasure(null)}>
                                {t('Abbrechen')}
                              </button>
                              <button type="button" className="btn btn-outline-danger ms-auto" onClick={() => void deleteEditedMeasure()}>
                                {t('Löschen')}
                              </button>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={measure.id}
                          className={`measure-option${checked ? ' measure-option--checked' : ''}`}
                          data-tour="measure-option"
                          data-tour-id={measure.id}
                          data-tour-name={measure.measureName}
                        >
                          <div className="form-check flex-grow-1 mb-0">
                            <input
                              className="form-check-input"
                              type="checkbox"
                              id={`measure-${measure.id}`}
                              checked={checked}
                              onChange={(e) => {
                                setSelectedMeasureIds((prev) =>
                                  e.target.checked ? Array.from(new Set([...prev, measure.id])) : prev.filter((id) => id !== measure.id),
                                );
                              }}
                              disabled={isSubmitting}
                            />
                            <label className="form-check-label fw-semibold" htmlFor={`measure-${measure.id}`}>
                              {measure.measureName}
                              {measure.description ? <span className="d-block text-muted small fw-normal">{measure.description}</span> : null}
                            </label>
                          </div>
                          <button
                            type="button"
                            className="btn btn-link btn-sm text-secondary measure-option__edit"
                            onClick={() =>
                              setEditingMeasure({ id: measure.id, name: measure.measureName, description: measure.description ?? '' })
                            }
                            aria-label={t('Maßnahme {name} bearbeiten', { name: measure.measureName })}
                          >
                            {t('Bearbeiten')}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {measureSuggestions.length > 0 && (
                  <div className="mt-3">
                    <div className="text-muted small mb-2">{t('Vorschläge – antippen zum Übernehmen')}</div>
                    <div className="filter-chips">
                      {measureSuggestions.map((name) => (
                        <button
                          key={name}
                          type="button"
                          className="filter-chip"
                          onClick={() => void createMeasure(t(name))}
                          disabled={isSubmitting || measuresLoading}
                        >
                          {t(name)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isCreatingMeasure ? (
                  <div className="mt-3 measure-option measure-option--editing">
                    <div className="fw-semibold mb-2">{t('Eigene Maßnahme anlegen')}</div>
                    <label htmlFor="newMeasureName" className="form-label small">
                      {t('Name')}
                    </label>
                    <input
                      id="newMeasureName"
                      className="form-control mb-2"
                      value={newMeasure.name}
                      onChange={(e) => setNewMeasure((prev) => ({ ...prev, name: e.target.value }))}
                      maxLength={120}
                      disabled={isSubmitting}
                      placeholder={t('z. B. Kronensicherung')}
                    />
                    <label htmlFor="newMeasureDescription" className="form-label small">
                      {t('Beschreibung (optional)')}
                    </label>
                    <input
                      id="newMeasureDescription"
                      className="form-control mb-2"
                      value={newMeasure.description}
                      onChange={(e) => setNewMeasure((prev) => ({ ...prev, description: e.target.value }))}
                      maxLength={300}
                      disabled={isSubmitting}
                      placeholder={t('Kurzbeschreibung')}
                    />
                    <div className="d-flex gap-2">
                      <button
                        type="button"
                        className="btn btn-success"
                        data-tour="measure-save"
                        disabled={isSubmitting || measuresLoading || !newMeasure.name.trim()}
                        onClick={async () => {
                          const ok = await createMeasure(newMeasure.name, newMeasure.description);
                          if (ok) {
                            setNewMeasure({ name: '', description: '' });
                            setIsCreatingMeasure(false);
                          }
                        }}
                      >
                        {t('Speichern')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => {
                          setIsCreatingMeasure(false);
                          setNewMeasure({ name: '', description: '' });
                        }}
                        disabled={isSubmitting}
                      >
                        {t('Abbrechen')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-outline-secondary mt-3"
                    data-tour="measure-new"
                    onClick={() => setIsCreatingMeasure(true)}
                    disabled={isSubmitting}
                  >
                    {t('Eigene Maßnahme anlegen')}
                  </button>
                )}
              </div>
            </div>

            {selectedMeasureIds.length > 0 && (
              <div className="col-12">
                <label htmlFor="measureDeadline" className="form-label">
                  {t('Ausführungsfrist')}
                </label>
                <select
                  id="measureDeadline"
                  className="form-select"
                  value={form.measureDeadline}
                  onChange={(event) => updateFormField('measureDeadline', event.target.value)}
                  disabled={isSubmitting}
                >
                  <option value="">{t('Keine Frist angeben')}</option>
                  {MEASURE_DEADLINE_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {t(option)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="col-12">
              <label htmlFor="description" className="form-label">
                {t('Bemerkung')}
              </label>
              <textarea
                className="form-control"
                id="description"
                rows={3}
                placeholder={t('Anmerkungen zu Schäden oder Standortmerkmalen')}
                value={description}
                onChange={(event) => updateFormField('description', event.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div className="col-12">
              <fieldset className="safety-choice" aria-describedby="safetyHint">
                <legend className="form-label mb-1">{t('Ist der Baum verkehrssicher?')}</legend>
                <div id="safetyHint" className="text-muted small mb-2">
                  {t('Pflichtangabe. Bitte erst nach Erfassung der Befunde entscheiden.')}
                </div>
                <div className="safety-choice__options" id="isSafeForTraffic">
                  <button
                    type="button"
                    className={`safety-choice__option safety-choice__option--safe${isSafeForTraffic === true ? ' is-selected' : ''}`}
                    aria-pressed={isSafeForTraffic === true}
                    data-tour="safety-safe"
                    onClick={() => updateFormField('isSafeForTraffic', true)}
                    disabled={isSubmitting}
                  >
                    {t('Verkehrssicher')}
                  </button>
                  <button
                    type="button"
                    className={`safety-choice__option safety-choice__option--unsafe${isSafeForTraffic === false ? ' is-selected' : ''}`}
                    aria-pressed={isSafeForTraffic === false}
                    data-tour="safety-unsafe"
                    onClick={() => updateFormField('isSafeForTraffic', false)}
                    disabled={isSubmitting}
                  >
                    {t('Nicht verkehrssicher')}
                  </button>
                </div>
              </fieldset>
              {needsSafetyConfirmation && (
                <div className="alert alert-warning mt-2 mb-0" role="alert">
                  <div className="fw-semibold mb-1">
                    {t('Markierte Befunde: {findings}', { findings: criticalFindings.join(', ') })}
                  </div>
                  <div className="form-check mb-0">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="confirmSafeDespiteFindings"
                      checked={confirmedSafeDespiteFindings}
                      onChange={(event) => setConfirmedSafeDespiteFindings(event.target.checked)}
                    />
                    <label className="form-check-label" htmlFor="confirmSafeDespiteFindings">
                      {t('Geprüft: Der Baum ist trotzdem verkehrssicher.')}
                    </label>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {error && (
          <div className="col-12">
            <div className="alert alert-danger mb-0" role="alert">
              {error}
            </div>
          </div>
        )}

        {stepError && (
          <div className="col-12">
            <div className="alert alert-warning py-2 mb-0" role="alert">
              {stepError}
            </div>
          </div>
        )}

        <div className="col-12">
          <div className="inspection-form__actions">
            {currentStep === 1 ? (
              onCancel ? (
                <button type="button" className="btn btn-outline-secondary" onClick={onCancel} disabled={isSubmitting}>
                  {t('Abbrechen')}
                </button>
              ) : (
                <span />
              )
            ) : (
              <button type="button" className="btn btn-outline-secondary" onClick={handlePreviousStep} disabled={isSubmitting}>
                {t('Zurück')}
              </button>
            )}

            {currentStep < 3 ? (
              <button
                type="button"
                className="btn btn-success"
                onClick={handleNextStep}
                disabled={isSubmitting}
                data-tour="inspection-next"
              >
                {t('Weiter')}
              </button>
            ) : (
              <button
                type="submit"
                className="btn btn-success"
                disabled={isSubmitting || !canSubmitOnStepThree}
                data-tour="inspection-submit"
              >
                {isSubmitting ? t('Wird gespeichert...') : isEditing ? t('Änderungen speichern') : t('Kontrolle speichern')}
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
};

export default InspectionForm;
