import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import AppModal from '@/shared/components/AppModal';
import TreeForm from '@/features/trees/forms/TreeForm';
import type { Tree } from '@/features/trees/types';
import type { GreenArea } from '@/features/green-areas/types';
import { translate as t } from '@/shared/i18n';

type AddTreeDialogProps = {
  greenAreas: GreenArea[];
  initialGreenAreaId?: number | null;
  onClose: () => void;
  onCreated: (tree?: Tree) => void;
};

/** Baum direkt aus Liste oder Startseite anlegen; nur die Grünfläche muss zusätzlich gewählt werden. */
const AddTreeDialog: React.FC<AddTreeDialogProps> = ({ greenAreas, initialGreenAreaId, onClose, onCreated }) => {
  const [greenAreaId, setGreenAreaId] = useState<number | null>(
    initialGreenAreaId ?? (greenAreas.length === 1 ? greenAreas[0].id : null),
  );
  const selectedArea = greenAreas.find((area) => area.id === greenAreaId);
  const defaultCenter: [number, number] | undefined =
    selectedArea && typeof selectedArea.latitude === 'number' && typeof selectedArea.longitude === 'number'
      ? [selectedArea.latitude, selectedArea.longitude]
      : undefined;

  return (
    <AppModal title={t('Baum hinzufügen')} onClose={onClose} size="wide" dismissOnBackdrop={false}>
      {greenAreas.length === 0 ? (
        <div className="text-center py-3">
          <p className="mb-3">{t('Bäume gehören immer zu einer Grünfläche. Legen Sie zuerst eine Grünfläche an.')}</p>
          <Link to="/green-areas" className="btn btn-success" onClick={onClose}>
            {t('Grünfläche anlegen')}
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-3">
            <label htmlFor="addTreeGreenArea" className="form-label">
              {t('Grünfläche')}
            </label>
            <select
              id="addTreeGreenArea"
              className="form-select"
              value={greenAreaId ?? ''}
              onChange={(event) => setGreenAreaId(event.target.value ? Number(event.target.value) : null)}
            >
              <option value="">{t('Bitte wählen')}</option>
              {greenAreas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
          </div>
          {greenAreaId != null ? (
            <div className="bg-light border rounded p-3">
              <TreeForm key={greenAreaId} greenAreaId={greenAreaId} defaultCenter={defaultCenter} onTreeCreated={onCreated} />
            </div>
          ) : (
            <p className="text-muted small mb-0">{t('Wählen Sie die Grünfläche, zu der der Baum gehört.')}</p>
          )}
        </>
      )}
    </AppModal>
  );
};

export default AddTreeDialog;
