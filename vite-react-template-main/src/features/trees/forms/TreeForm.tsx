import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { mapTreeFromApi, mapTreeToApiPayload, type Tree } from '@/entities/tree';
import TreeLocationPicker from '@/features/trees/components/TreeLocationPicker';
import { authFetch } from '@/shared/lib/auth';
import { translate as t } from '@/shared/i18n';

type TreeFormProps = {
  greenAreaId: number;
  defaultCenter?: [number, number];
  onTreeCreated: (tree?: Tree) => void;
};

type TreeFormState = {
  greenAreaId: number;
  number: string;
  species: string;
  latitude: string;
  longitude: string;
  treeSizeMeters: string;
  crownDiameterMeters: string;
  numberOfTrunks: string;
  trunkDiameter1: string;
  trunkDiameter2: string;
  trunkDiameter3: string;
  trafficSafetyExpectation: string;
};

const TreeForm: React.FC<TreeFormProps> = ({ greenAreaId, defaultCenter, onTreeCreated }) => {
  const [draftTree, setDraftTree] = useState<TreeFormState>({
    greenAreaId,
    number: '',
    species: '',
    latitude: '',
    longitude: '',
    treeSizeMeters: '',
    crownDiameterMeters: '',
    numberOfTrunks: '',
    trunkDiameter1: '',
    trunkDiameter2: '',
    trunkDiameter3: '',
    trafficSafetyExpectation: '',
  });
  const [diameterError, setDiameterError] = useState<string | null>(null);
  const [trafficSafetyError, setTrafficSafetyError] = useState<string | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [isPrefillingLastTree, setIsPrefillingLastTree] = useState(false);
  const [lastTreePrefilled, setLastTreePrefilled] = useState(false);
  const [lastTreePrefillError, setLastTreePrefillError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showStepOneErrors, setShowStepOneErrors] = useState(false);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [gpsState, setGpsState] = useState<'idle' | 'locating' | 'done' | 'error'>('idle');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  const applyCurrentPosition = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsState('error');
      return;
    }
    setGpsState('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDraftTree((current) => ({
          ...current,
          latitude: position.coords.latitude.toFixed(6),
          longitude: position.coords.longitude.toFixed(6),
        }));
        setGpsAccuracy(Math.round(position.coords.accuracy));
        setGpsState('done');
      },
      () => setGpsState('error'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  };
  const [stepError, setStepError] = useState<string | null>(null);
  const [canSubmitOnStepThree, setCanSubmitOnStepThree] = useState(false);

  useEffect(() => {
    if (currentStep !== 3) {
      setCanSubmitOnStepThree(false);
      return;
    }
    // Verhindert versehentlichen Submit beim Wechsel von Schritt 2 auf 3.
    const timer = window.setTimeout(() => {
      setCanSubmitOnStepThree(true);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [currentStep]);

  useEffect(() => {
    setDraftTree((current) => ({ ...current, greenAreaId }));
  }, [greenAreaId]);

  useEffect(() => {
    let isActive = true;
    const fetchLastTree = async () => {
      setIsPrefillingLastTree(true);
      setLastTreePrefillError(null);
      try {
        const response = await authFetch(`${API_BASE_URL}/api/Trees/GetLastCreatedTree`);
        // Noch kein Baum vorhanden (404/204/leer) ist kein Fehler: der erste Baum bekommt Nummer 1.
        const raw = response.ok ? await response.text() : '';
        const data = raw.trim() ? JSON.parse(raw) : null;
        if (!isActive) {
          return;
        }
        if (!data) {
          setDraftTree((current) => (current.number === '' ? { ...current, number: '1' } : current));
          return;
        }
        const lastTree = mapTreeFromApi(data);
        setDraftTree((current) => {
          const next = { ...current };
          const assignIfEmpty = <K extends Exclude<keyof TreeFormState, 'greenAreaId'>>(
            key: K,
            value: string | null,
          ) => {
            if (current[key] === '' && value !== null) {
              next[key] = value as TreeFormState[K];
            }
          };
          // Nächste freie Nummer vorschlagen statt die alte zu kopieren (sonst "Nummer bereits vergeben").
          assignIfEmpty('number', lastTree.number != null ? String(lastTree.number + 1) : null);
          assignIfEmpty('species', lastTree.species ?? '');
          // Koordinaten bewusst nicht übernehmen: Standort kommt aus GPS, Karte oder Grünfläche.
          assignIfEmpty('treeSizeMeters', lastTree.treeSizeMeters != null ? String(lastTree.treeSizeMeters) : null);
          assignIfEmpty(
            'crownDiameterMeters',
            lastTree.crownDiameterMeters != null ? String(lastTree.crownDiameterMeters) : null,
          );
          assignIfEmpty('numberOfTrunks', lastTree.numberOfTrunks != null ? String(lastTree.numberOfTrunks) : null);
          assignIfEmpty('trunkDiameter1', lastTree.trunkDiameter1 != null ? String(lastTree.trunkDiameter1) : null);
          assignIfEmpty('trunkDiameter2', lastTree.trunkDiameter2 != null ? String(lastTree.trunkDiameter2) : null);
          assignIfEmpty('trunkDiameter3', lastTree.trunkDiameter3 != null ? String(lastTree.trunkDiameter3) : null);
          assignIfEmpty('trafficSafetyExpectation', lastTree.trafficSafetyExpectation ?? '');
          return next;
        });
        setLastTreePrefilled(true);
      } catch (error) {
        // Vorschlag ist nur eine Komfortfunktion: bei Fehlern still ohne Vorbelegung weiter.
        console.error('Error loading last created tree:', error);
        if (isActive) {
          setLastTreePrefillError(null);
        }
      } finally {
        if (isActive) {
          setIsPrefillingLastTree(false);
        }
      }
    };

    fetchLastTree();
    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!defaultCenter) {
      return;
    }
    setDraftTree((current) => {
      if (current.latitude !== '' || current.longitude !== '') {
        return current;
      }
      return {
        ...current,
        latitude: String(defaultCenter[0]),
        longitude: String(defaultCenter[1]),
      };
    });
  }, [defaultCenter]);

  const parseNonNegativeNumber = (value: string) => {
    const parsed = Number.parseFloat(value);
    if (Number.isNaN(parsed) || parsed < 0) {
      return 0;
    }
    return parsed;
  };

  const parseNumber = (value: string) => {
    const parsed = Number.parseFloat(value);
    if (Number.isNaN(parsed)) {
      return 0;
    }
    return parsed;
  };

  const parseInteger = (value: string) => {
    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed)) {
      return 0;
    }
    return parsed;
  };

  const hasAnyTrunkDiameterValue = (
    tree: Pick<TreeFormState, 'trunkDiameter1' | 'trunkDiameter2' | 'trunkDiameter3'>
  ) => [tree.trunkDiameter1, tree.trunkDiameter2, tree.trunkDiameter3].some(
      (value) => parseNonNegativeNumber(value) > 0
    );

  const handleTrunkDiameterChange =
    (key: 'trunkDiameter1' | 'trunkDiameter2' | 'trunkDiameter3') =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const nextValue = event.target.value;
      setDraftTree((current) => {
        const updated = { ...current, [key]: nextValue };
        if (diameterError && hasAnyTrunkDiameterValue(updated)) {
          setDiameterError(null);
        }
        return updated;
      });
    };

  const validateStep = (step: 1 | 2 | 3): boolean => {
    if (step === 1) {
      const hasSpecies = draftTree.species.trim().length > 0;
      const hasNumber = draftTree.number.trim().length > 0;
      const hasLatitude = draftTree.latitude.trim().length > 0;
      const hasLongitude = draftTree.longitude.trim().length > 0;

      if (!hasSpecies || !hasNumber || !hasLatitude || !hasLongitude) {
        setShowStepOneErrors(true);
        setStepError(null);
        return false;
      }

      setShowStepOneErrors(false);
      setStepError(null);
      return true;
    }

    if (step === 2) {
      if (!draftTree.trafficSafetyExpectation) {
        setTrafficSafetyError(t('Bitte Sicherheitserwartung Verkehr auswählen.'));
        setStepError(t('Bitte Schritt 2 vervollständigen.'));
        return false;
      }

      setTrafficSafetyError(null);
      setStepError(null);
      return true;
    }

    if (!hasAnyTrunkDiameterValue(draftTree)) {
      setDiameterError(t('Mindestens ein Stammdurchmesser muss größer als 0 sein.'));
      setStepError(t('Bitte in Schritt 3 mindestens einen Stammdurchmesser > 0 angeben.'));
      return false;
    }

    setDiameterError(null);
    setStepError(null);
    return true;
  };

  const invalidClass = (value: string) => (showStepOneErrors && value.trim().length === 0 ? ' is-invalid' : '');

  const handleNextStep = () => {
    if (!validateStep(currentStep)) {
      return;
    }
    setCurrentStep((prev) => (prev === 3 ? prev : ((prev + 1) as 1 | 2 | 3)));
  };

  const handlePrevStep = () => {
    setStepError(null);
    setCurrentStep((prev) => (prev === 1 ? prev : ((prev - 1) as 1 | 2 | 3)));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setStepError(null);

    if (currentStep !== 3 || !canSubmitOnStepThree) {
      return;
    }

    if (!validateStep(3)) {
      return;
    }

    let hasError = false;
    if (!draftTree.trafficSafetyExpectation) {
      setTrafficSafetyError(t('Bitte Sicherheitserwartung Verkehr auswählen.'));
      hasError = true;
    } else {
      setTrafficSafetyError(null);
    }
    if (!hasAnyTrunkDiameterValue(draftTree)) {
      setDiameterError(t('Mindestens ein Stammdurchmesser muss größer als 0 sein.'));
      hasError = true;
    } else {
      setDiameterError(null);
    }
    if (hasError) {
      return;
    }

    setIsSubmitting(true);

    const payload = mapTreeToApiPayload({
      greenAreaId,
      number: parseInteger(draftTree.number),
      species: draftTree.species,
      longitude: parseNumber(draftTree.longitude),
      latitude: parseNumber(draftTree.latitude),
      treeSizeMeters: parseNonNegativeNumber(draftTree.treeSizeMeters),
      crownDiameterMeters: parseNonNegativeNumber(draftTree.crownDiameterMeters),
      numberOfTrunks: Math.max(1, parseInteger(draftTree.numberOfTrunks)),
      trunkDiameter1: parseNonNegativeNumber(draftTree.trunkDiameter1),
      trunkDiameter2: parseNonNegativeNumber(draftTree.trunkDiameter2),
      trunkDiameter3: parseNonNegativeNumber(draftTree.trunkDiameter3),
      trafficSafetyExpectation: draftTree.trafficSafetyExpectation,
    });

    try {
      console.log('Creating tree with payload:', payload);
      const response = await authFetch(`${API_BASE_URL}/api/Trees/Create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!response || !response.ok) {
        throw new Error('Failed to create tree');
      }
      let createdTree: Tree | undefined;
      try {
        const apiTree = await response.json();
        createdTree = mapTreeFromApi(apiTree);
      } catch {
        createdTree = undefined;
      }
      onTreeCreated(createdTree);
      setDraftTree({
        greenAreaId,
        number: '',
        species: '',
        latitude: '',
        longitude: '',
        treeSizeMeters: '',
        crownDiameterMeters: '',
        numberOfTrunks: '',
        trunkDiameter1: '',
        trunkDiameter2: '',
        trunkDiameter3: '',
        trafficSafetyExpectation: '',
      });
      setDiameterError(null);
      setTrafficSafetyError(null);
      setShowLocationPicker(false);
      setCurrentStep(1);
      setStepError(null);
    } catch (error) {
      console.error('Error creating tree:', error);
      setSubmitError(t('Fehler beim Hinzufügen des Baumes. Baum Nummer bereits vergeben.'));
      setCurrentStep(1);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCoordinatesSelected = ({ latitude, longitude }: { latitude: number; longitude: number }) => {
    setDraftTree((current) => ({
      ...current,
      latitude: String(latitude),
      longitude: String(longitude),
    }));
  };

  const handleCoordinatesCleared = () => {
    setDraftTree((current) => ({
      ...current,
      latitude: '',
      longitude: '',
    }));
  };

  return (
    <form onSubmit={handleSubmit} data-tour="tree-form" data-tour-loading={isPrefillingLastTree ? 'true' : 'false'}>
      <div className="inspection-stepper mb-3" role="tablist" aria-label={t('Baum in drei Schritten anlegen')}>
        <button
          type="button"
          className={`inspection-stepper__step${currentStep === 1 ? ' inspection-stepper__step--active' : ''}`}
          onClick={() => setCurrentStep(1)}
        >
          {t('1. Basis')}
        </button>
        <button
          type="button"
          className={`inspection-stepper__step${currentStep === 2 ? ' inspection-stepper__step--active' : ''}`}
          onClick={() => setCurrentStep(2)}
        >
          {t('2. Baumdaten')}
        </button>
        <button
          type="button"
          className={`inspection-stepper__step${currentStep === 3 ? ' inspection-stepper__step--active' : ''}`}
          onClick={() => setCurrentStep(3)}
        >
          {t('3. Stamm')}
        </button>
      </div>

      {isPrefillingLastTree ? (
        <div className="text-muted small mb-2">{t('Letzten Baum laden...')}</div>
      ) : null}
      {lastTreePrefillError ? (
        <div className="text-danger small mb-2">{lastTreePrefillError}</div>
      ) : null}
      {lastTreePrefilled && !lastTreePrefillError ? (
        <div className="text-success small mb-2">{t('Nummer und Art wurden vom zuletzt angelegten Baum vorgeschlagen.')}</div>
      ) : null}
      {submitError ? (
        <div className="alert alert-danger py-2" role="alert">
          {submitError}
        </div>
      ) : null}

      {stepError ? (
        <div className="alert alert-warning py-2" role="alert">
          {stepError}
        </div>
      ) : null}
      

      {currentStep === 1 && (
      <>
      <div className="mb-3">
        <label htmlFor="species" className="form-label">
          {t('Art')}
        </label>
        <input
          type="text"
          className={`form-control${invalidClass(draftTree.species ?? '')}`}
          id="species"
          value={draftTree.species ?? ''}
          onChange={(event) => setDraftTree((current) => ({ ...current, species: event.target.value }))}
        />
        {invalidClass(draftTree.species ?? '') && <div className="invalid-feedback">{t('Bitte die Baumart eintragen.')}</div>}
      </div>
      <div className="mb-3">
        <label htmlFor="number" className="form-label">
          {t('Nummer')}
        </label>
        <input
          type="number"
          inputMode="numeric"
          className={`form-control${invalidClass(draftTree.number)}`}
          id="number"
          value={draftTree.number}
          onChange={(event) =>
            setDraftTree((current) => ({
              ...current,
              number: event.target.value,
            }))
          }
        />
        {invalidClass(draftTree.number) && <div className="invalid-feedback">{t('Bitte eine Baumnummer eintragen.')}</div>}
      </div>
      <div className="mb-3 tree-form__gps" data-tour="tree-gps">
        <button
          type="button"
          className="btn btn-outline-secondary w-100"
          onClick={applyCurrentPosition}
          disabled={gpsState === 'locating'}
        >
          {gpsState === 'locating' ? t('Standort wird ermittelt...') : t('Aktuellen Standort übernehmen')}
        </button>
        {gpsState === 'done' && (
          <small className="text-success d-block mt-1">
            {gpsAccuracy != null
              ? t('Standort übernommen (Genauigkeit ca. {meters} m).', { meters: gpsAccuracy })
              : t('Standort übernommen.')}
          </small>
        )}
        {gpsState === 'error' && (
          <small className="text-danger d-block mt-1">
            {t('Standort nicht verfügbar. Bitte Standortfreigabe prüfen oder Karte verwenden.')}
          </small>
        )}
      </div>
      <div className="row g-2 mb-1">
      <div className="col-6">
        <label htmlFor="latitude" className="form-label">
          {t('Breitengrad')}
        </label>
        <input
          type="number"
          inputMode="decimal"
          className={`form-control${invalidClass(draftTree.latitude)}`}
          id="latitude"
          value={draftTree.latitude}
          onChange={(event) =>
            setDraftTree((current) => ({
              ...current,
              latitude: event.target.value,
            }))
          }
          step="any"
        />
      </div>
      <div className="col-6">
        <label htmlFor="longitude" className="form-label">
          {t('Längengrad')}
        </label>
        <input
          type="number"
          inputMode="decimal"
          className={`form-control${invalidClass(draftTree.longitude)}`}
          id="longitude"
          value={draftTree.longitude}
          onChange={(event) =>
            setDraftTree((current) => ({
              ...current,
              longitude: event.target.value,
            }))
          }
          step="any"
        />
      </div>
      {(invalidClass(draftTree.latitude) || invalidClass(draftTree.longitude)) && (
        <div className="col-12 text-danger small">{t('Bitte Standort übernehmen, auf der Karte wählen oder eintragen.')}</div>
      )}
      </div>
      <div className="mb-3">
        <button
          type="button"
          className="btn btn-link px-0"
          onClick={() => setShowLocationPicker((current) => !current)}
        >
          {showLocationPicker ? t('Karte ausblenden') : t('Standort auf der Karte wählen')}
        </button>
        {showLocationPicker && (
          <TreeLocationPicker
            value={{ latitude: parseNumber(draftTree.latitude), longitude: parseNumber(draftTree.longitude) }}
            defaultCenter={defaultCenter}
            onChange={handleCoordinatesSelected}
            onClear={handleCoordinatesCleared}
          />
        )}
      </div>
      </>
      )}

      {currentStep === 2 && (
      <>
      <div className="mb-3">
        <label htmlFor="treeSizeMeters" className="form-label">
          {t('Baumhöhe (m)')}
        </label>
        <input
          type="number"
          className="form-control"
          id="treeSizeMeters"
          value={draftTree.treeSizeMeters}
          onChange={(event) =>
            setDraftTree((current) => ({
              ...current,
              treeSizeMeters: event.target.value,
            }))
          }
          min={0}
          step="any"
        />
      </div>
      <div className="mb-3">
        <label htmlFor="crownDiameterMeters" className="form-label">
          {t('Kronendurchmesser (m)')}
        </label>
        <input
          type="number"
          className="form-control"
          id="crownDiameterMeters"
          value={draftTree.crownDiameterMeters}
          onChange={(event) =>
            setDraftTree((current) => ({
              ...current,
              crownDiameterMeters: event.target.value,
            }))
          }
          min={0}
          step="any"
        />
      </div>
      <div className="mb-3">
        <label htmlFor="numberOfTrunks" className="form-label">
          {t('Anzahl Stämme')}
        </label>
        <input
          type="number"
          className="form-control"
          id="numberOfTrunks"
          value={draftTree.numberOfTrunks}
          onChange={(event) =>
            setDraftTree((current) => ({
              ...current,
              numberOfTrunks: event.target.value,
            }))
          }
          min={1}
        />
      </div>
      <div className="mb-3">
        <label htmlFor="trafficSafetyExpectation" className="form-label">
          {t('Sicherheitserwartung Verkehr')}
        </label>
        <select
          id="trafficSafetyExpectation"
          className={`form-select ${trafficSafetyError ? 'is-invalid' : ''}`}
          value={draftTree.trafficSafetyExpectation}
          onChange={(event) => {
            const nextValue = event.target.value;
            setDraftTree((current) => ({ ...current, trafficSafetyExpectation: nextValue }));
            if (nextValue) {
              setTrafficSafetyError(null);
            }
          }}
        >
          <option value="">{t('Bitte wählen')}</option>
          <option value="Keine">{t('Keine')}</option>
          <option value="Höher">{t('Höher')}</option>
          <option value="Niedriger">{t('Niedriger')}</option>
        </select>
        {trafficSafetyError ? (
          <div className="invalid-feedback d-block">{trafficSafetyError}</div>
        ) : (
          <div className="text-muted small">{t('Bitte wählen Sie die Sicherheitserwartung für den Verkehr.')}</div>
        )}
      </div>
      </>
      )}

      {currentStep === 3 && (
      <>
      <div className="mb-3">
        <div className="d-flex flex-wrap justify-content-between align-items-baseline gap-2 mb-1">
          <span className="form-label mb-0">{t('Stammdurchmesser')}</span>
          <small className="text-muted">{t('Mindestens ein Wert > 0')}</small>
        </div>
        <div className="row g-3">
          <div className="col-12 col-md-4">
            <label htmlFor="trunkDiameter1" className="form-label">
              {t('Stammdurchmesser 1')}
            </label>
            <input
              type="number"
              className="form-control"
              id="trunkDiameter1"
              placeholder="z. B. 12.5"
              value={draftTree.trunkDiameter1}
              onChange={handleTrunkDiameterChange('trunkDiameter1')}
              min={0}
              step="any"
            />
          </div>
          <div className="col-12 col-md-4">
            <label htmlFor="trunkDiameter2" className="form-label">
              {t('Stammdurchmesser 2 (optional)')}
            </label>
            <input
              type="number"
              className="form-control"
              id="trunkDiameter2"
              placeholder="z. B. 12.5"
              value={draftTree.trunkDiameter2}
              onChange={handleTrunkDiameterChange('trunkDiameter2')}
              min={0}
              step="any"
            />
          </div>
          <div className="col-12 col-md-4">
            <label htmlFor="trunkDiameter3" className="form-label">
              {t('Stammdurchmesser 3 (optional)')}
            </label>
            <input
              type="number"
              className="form-control"
              id="trunkDiameter3"
              placeholder="z. B. 12.5"
              value={draftTree.trunkDiameter3}
              onChange={handleTrunkDiameterChange('trunkDiameter3')}
              min={0}
              step="any"
            />
          </div>
        </div>
        {diameterError ? (
          <div className="text-danger small mt-2" role="alert">
            {diameterError}
          </div>
        ) : (
          <div className="text-muted small mt-2">
            {t('Optional; mindestens ein Stammdurchmesser muss größer als 0 sein.')}
          </div>
        )}
      </div>
      </>
      )}

      <div className="inspection-form__actions">
        {currentStep === 1 ? (
          <span />
        ) : (
          <button type="button" className="btn btn-outline-secondary" onClick={handlePrevStep} disabled={isSubmitting}>
            {t('Zurück')}
          </button>
        )}
        {currentStep < 3 ? (
          <button type="button" className="btn btn-success" onClick={handleNextStep} disabled={isSubmitting} data-tour="tree-next">
            {t('Weiter')}
          </button>
        ) : (
          <button type="submit" className="btn btn-success" disabled={isSubmitting || !canSubmitOnStepThree} data-tour="tree-submit">
            {isSubmitting ? t('Wird gespeichert...') : t('Baum anlegen')}
          </button>
        )}
      </div>
    </form>
  );
};

export default TreeForm;
