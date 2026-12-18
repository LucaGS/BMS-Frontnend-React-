import React, { useState } from 'react';
import { API_BASE_URL } from '@/shared/config/appConfig';
import type { GreenArea } from '@/features/green-areas/types';
import TreeLocationPicker from '@/features/trees/components/TreeLocationPicker';
import { DEFAULT_MAP_CENTER } from '@/shared/maps/leafletUtils';
import { authFetch } from '@/shared/lib/auth';
import { translate as t } from '@/shared/i18n';
import { getCurrentPosition } from '@/shared/lib/geo';

interface GreenAreaDto {
  name: string;
  longitude?: number;
  latitude?: number;
  contactName?: string | null;
  contactEmail?: string | null;
}

interface GreenAreaFormProps {
  greenAreas: GreenArea[];
  onChange: (next: GreenArea[]) => void;
  onSubmitted?: (created: GreenArea) => void;
  onCancel?: () => void;
}

const GreenAreaForm: React.FC<GreenAreaFormProps> = ({ greenAreas, onChange, onSubmitted, onCancel }) => {
  const [name, setName] = useState('');
  const [latitude, setLatitude] = useState<number | ''>('');
  const [longitude, setLongitude] = useState<number | ''>('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [error, setError] = useState('');
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [locating, setLocating] = useState(false);

  const handleAdd = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) {
      setError(t('Bitte einen Namen eintragen.'));
      return;
    }

    const newGreenArea: GreenAreaDto = {
      name: name.trim(),
      longitude: typeof longitude === 'number' ? longitude : undefined,
      latitude: typeof latitude === 'number' ? latitude : undefined,
      contactName: contactName.trim() || null,
      contactEmail: contactEmail.trim() || null,
    };

    try {
      setError('');
      const response = await authFetch(`${API_BASE_URL}/api/GreenAreas/Create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newGreenArea),
      });

      if (!response || !response.ok) {
        throw new Error('Failed to add green area');
      }

      const data = await response.json();
      const createdGreenArea: GreenArea = {
        id: data.id,
        name: data.name,
        longitude: data.longitude,
        latitude: data.latitude,
        contactName: data.contactName ?? null,
        contactEmail: data.contactEmail ?? null,
      };
      onChange([...greenAreas, createdGreenArea]);
      setName('');
      setLatitude('');
      setLongitude('');
      setContactName('');
      setContactEmail('');
      setShowLocationPicker(false);
      onSubmitted?.(createdGreenArea);
    } catch (submitError) {
      console.error('Error adding green area:', submitError);
      setError(t('Fehler beim Hinzufügen der Grünfläche.'));
    }
  };

  const handleUseCurrentLocation = async () => {
    setLocating(true);
    setError('');
    try {
      const position = await getCurrentPosition();
      setLatitude(Number(position.latitude.toFixed(6)));
      setLongitude(Number(position.longitude.toFixed(6)));
    } catch {
      setError(t('Standort nicht verfügbar. Bitte Standortfreigabe prüfen oder Karte verwenden.'));
    } finally {
      setLocating(false);
    }
  };

  return (
    <form onSubmit={handleAdd} className="row g-3" data-tour="green-area-form" noValidate>
      <div className="col-12">
        <label htmlFor="newGreenArea" className="form-label">
          {t('Name der Grünfläche')}
        </label>
        <input
          id="newGreenArea"
          type="text"
          className={`form-control${error && !name.trim() ? ' is-invalid' : ''}`}
          placeholder={t('z. B. Stadtpark')}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>

      <fieldset className="col-12">
        <legend className="form-label mb-1">{t('Standort (optional)')}</legend>
        <p className="text-muted small mb-2">
          {t('Ohne Angabe übernimmt die Fläche den Standort des ersten Baums.')}
        </p>
        <button
          type="button"
          className="btn btn-outline-secondary w-100 mb-2"
          onClick={() => void handleUseCurrentLocation()}
          disabled={locating}
          data-tour="green-area-gps"
        >
          {locating ? t('Standort wird ermittelt...') : t('Aktuellen Standort übernehmen')}
        </button>
        <div className="row g-2">
          <div className="col-6">
            <label htmlFor="latitude" className="form-label small">
              {t('Breitengrad')}
            </label>
            <input
              id="latitude"
              type="number"
              inputMode="decimal"
              className="form-control"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value === '' ? '' : parseFloat(e.target.value))}
              step="any"
            />
          </div>
          <div className="col-6">
            <label htmlFor="longitude" className="form-label small">
              {t('Längengrad')}
            </label>
            <input
              id="longitude"
              type="number"
              inputMode="decimal"
              className="form-control"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value === '' ? '' : parseFloat(e.target.value))}
              step="any"
            />
          </div>
        </div>
        <button
          type="button"
          className="btn btn-link px-0 mt-1"
          onClick={() => setShowLocationPicker((current) => !current)}
        >
          {showLocationPicker ? t('Karte ausblenden') : t('Standort auf der Karte wählen')}
        </button>
        {showLocationPicker && (
          <div className="mt-2">
            <TreeLocationPicker
              value={{
                latitude: typeof latitude === 'number' ? latitude : undefined,
                longitude: typeof longitude === 'number' ? longitude : undefined,
              }}
              defaultCenter={DEFAULT_MAP_CENTER}
              onChange={({ latitude: lat, longitude: lng }) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
              onClear={() => {
                setLatitude('');
                setLongitude('');
              }}
            />
          </div>
        )}
      </fieldset>

      <fieldset className="col-12">
        <legend className="form-label mb-1">{t('Ansprechpartner (optional)')}</legend>
        <input
          id="newGreenAreaContactName"
          type="text"
          className="form-control"
          placeholder={t('Name des Ansprechpartners')}
          aria-label={t('Name des Ansprechpartners')}
          autoComplete="off"
          value={contactName}
          onChange={(event) => setContactName(event.target.value)}
        />
        <input
          id="newGreenAreaContactEmail"
          type="email"
          className="form-control mt-2"
          placeholder={t('E-Mail des Ansprechpartners')}
          aria-label={t('E-Mail des Ansprechpartners')}
          autoComplete="off"
          value={contactEmail}
          onChange={(event) => setContactEmail(event.target.value)}
        />
      </fieldset>

      {error && (
        <div className="col-12">
          <div className="alert alert-danger mb-0" role="alert">
            {error}
          </div>
        </div>
      )}

      <div className="col-12 app-modal__actions">
        {onCancel && (
          <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>
            {t('Abbrechen')}
          </button>
        )}
        <button type="submit" className="btn btn-success" data-tour="green-area-submit">
          {t('Grünfläche anlegen')}
        </button>
      </div>
    </form>
  );
};

export default GreenAreaForm;
