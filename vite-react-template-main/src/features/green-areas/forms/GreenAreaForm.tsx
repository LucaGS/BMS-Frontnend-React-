import React, { useState } from 'react';
import { API_BASE_URL } from '@/shared/config/appConfig';
import type { GreenArea } from '@/features/green-areas/types';
import TreeLocationPicker from '@/features/trees/components/TreeLocationPicker';
import { DEFAULT_MAP_CENTER } from '@/shared/maps/leafletUtils';
import { authFetch } from '@/shared/lib/auth';
import { translate as t } from '@/shared/i18n';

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
  onSubmitted?: () => void;
}

const GreenAreaForm: React.FC<GreenAreaFormProps> = ({ greenAreas, onChange, onSubmitted }) => {
  const [name, setName] = useState('');
  const [latitude, setLatitude] = useState<number | ''>('');
  const [longitude, setLongitude] = useState<number | ''>('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [error, setError] = useState('');
  const [showLocationPicker, setShowLocationPicker] = useState(false);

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
      onSubmitted?.();
    } catch (submitError) {
      console.error('Error adding green area:', submitError);
      setError(t('Fehler beim Hinzufügen der Grünfläche.'));
    }
  };

  return (
    <form onSubmit={handleAdd} className="row g-3 align-items-end" data-tour="green-area-form">
      <div className="col-sm-8">
        <label htmlFor="newGreenArea" className="form-label">
          {t('Name der Grünfläche')}
        </label>
        <input
          id="newGreenArea"
          type="text"
          className="form-control"
          placeholder={t('z. B. Stadtpark')}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
        <input
          id="latitude"
          type="number"
          className="form-control mt-2"
          placeholder={t('Breitengrad')}
          value={latitude}
          onChange={(e) => setLatitude(e.target.value === '' ? '' : parseFloat(e.target.value))}
          step="any"
        />
        <input
          id="longitude"
          type="number"
          className="form-control mt-2"
          placeholder={t('Längengrad')}
          value={longitude}
          onChange={(e) => setLongitude(e.target.value === '' ? '' : parseFloat(e.target.value))}
          step="any"
        />
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mt-2">
          <div>
            <span className="form-label d-block mb-1 small fw-semibold">{t('Koordinaten über Karte wählen')}</span>
            <small className="text-muted">{t('Optional: Marker bewegen oder Karte klicken, um Koordinaten zu setzen.')}</small>
          </div>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm align-self-md-start"
            onClick={() => setShowLocationPicker((current) => !current)}
          >
            {showLocationPicker ? t('Karte ausblenden') : t('Karte anzeigen')}
          </button>
        </div>
        <fieldset className="mt-3">
          <legend className="form-label small fw-semibold mb-1">{t('Ansprechpartner (optional)')}</legend>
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
      </div>
      <div className="col-sm-4 d-grid">
        <button type="submit" className="btn btn-success" data-tour="green-area-submit">
          {t('Hinzufügen')}
        </button>
      </div>
      {error && (
        <div className="col-12">
          <div className="alert alert-danger mb-0" role="alert">
            {error}
          </div>
        </div>
      )}
    </form>
  );
};

export default GreenAreaForm;
