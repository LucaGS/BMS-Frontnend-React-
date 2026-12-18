import React from 'react';
import { OpenSectionsState, ToggleField } from './inspectionFormConfig';
import { getLocale, translate as t } from '@/shared/i18n';
import { ChevronRightIcon } from '@/shared/ui/icons';

const DESCRIPTION_MAX_LENGTH = 1000;

const checkboxInputStyle: React.CSSProperties = {
  width: '1.15rem',
  height: '1.15rem',
  cursor: 'pointer',
};

/** Häufige Befunde zuerst (in der vorgegebenen Reihenfolge), danach alle übrigen alphabetisch. */
export function orderFindings<T extends { notes: string }>(items: ToggleField<T>[], common: readonly string[]) {
  const commonItems = common
    .map((key) => items.find((item) => String(item.key) === key))
    .filter((item): item is ToggleField<T> => Boolean(item));
  const collator = new Intl.Collator(getLocale());
  const rest = items
    .filter((item) => !common.includes(String(item.key)))
    .sort((a, b) => collator.compare(t(a.label), t(b.label)));
  return { commonItems, rest };
}

const normalize = (value: string) => value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function matchesFinding(label: string, query: string) {
  const term = normalize(query.trim());
  if (!term) {
    return true;
  }
  return normalize(t(label)).includes(term) || normalize(label).includes(term);
}

type CheckboxGridProps<T extends { notes: string }> = {
  sectionId: string;
  items: ToggleField<T>[];
  state: T;
  onChange: (key: ToggleField<T>['key'], value: boolean) => void;
  onDescriptionChange: (key: ToggleField<T>['key'], value: string) => void;
  disabled: boolean;
};

function CheckboxGrid<T extends { notes: string }>({
  sectionId,
  items,
  state,
  onChange,
  onDescriptionChange,
  disabled,
}: CheckboxGridProps<T>) {
  return (
    <div className="row row-cols-1 row-cols-sm-2 row-cols-md-3 g-2">
      {items.map(({ key, label }) => (
        <div className="col" key={`${sectionId}-${String(key)}`}>
          <div className={`finding-option border rounded-3 p-2 h-100${state[key] ? ' finding-option--checked' : ''}`}>
            <div className="form-check">
              <input
                className="form-check-input"
                type="checkbox"
                id={`${sectionId}-${String(key)}`}
                checked={Boolean(state[key])}
                onChange={(event) => onChange(key, event.target.checked)}
                disabled={disabled}
                style={checkboxInputStyle}
              />
              <label className="form-check-label" htmlFor={`${sectionId}-${String(key)}`}>
                {t(label)}
              </label>
            </div>
            {state[key] ? (
              <textarea
                className="form-control form-control-sm mt-2"
                placeholder={t('Beschreibung (optional)')}
                aria-label={t('Beschreibung zu {finding}', { finding: t(label) })}
                value={(state as any)[`${String(key)}Description`] ?? ''}
                maxLength={DESCRIPTION_MAX_LENGTH}
                onChange={(event) => onDescriptionChange(key, event.target.value)}
                disabled={disabled}
                rows={2}
              />
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

type InspectionSectionProps<T extends { notes: string }> = {
  sectionKey: keyof OpenSectionsState;
  title: string;
  notesId: string;
  notesLabel: string;
  notesPlaceholder: string;
  state: T;
  setState: React.Dispatch<React.SetStateAction<T>>;
  items: ToggleField<T>[];
  commonKeys: readonly string[];
  /** Suchbegriff über alle Bereiche; leer = alles anzeigen. */
  query: string;
  isOpen: boolean;
  onToggle: () => void;
  isSubmitting: boolean;
};

export function InspectionSection<T extends { notes: string }>({
  sectionKey,
  title,
  notesId,
  notesLabel,
  notesPlaceholder,
  state,
  setState,
  items,
  commonKeys,
  query,
  isOpen,
  onToggle,
  isSubmitting,
}: InspectionSectionProps<T>) {
  const checkedCount = items.filter(({ key }) => Boolean(state[key])).length;
  const isSearching = query.trim().length > 0;
  const visible = items.filter((item) => matchesFinding(item.label, query));
  const { commonItems, rest } = orderFindings(visible, isSearching ? [] : commonKeys);
  const expanded = isOpen || (isSearching && visible.length > 0);

  if (isSearching && visible.length === 0) {
    return null;
  }

  const handleChange = (key: ToggleField<T>['key'], value: boolean) =>
    setState((prev) => ({
      ...prev,
      [key]: value,
      [`${String(key)}Description`]: value ? (prev as any)[`${String(key)}Description`] ?? '' : '',
    }));

  const handleDescriptionChange = (key: ToggleField<T>['key'], value: string) =>
    setState((prev) => ({
      ...prev,
      [`${String(key)}Description`]: value,
    }));

  return (
    <div className="col-12" data-tour={`inspection-section-${sectionKey}`}>
      <div className={`finding-section${expanded ? ' finding-section--open' : ''}`}>
        <button
          type="button"
          className="finding-section__header"
          data-tour-part="header"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={`${sectionKey}-content`}
        >
          <span className="finding-section__title">{title}</span>
          <span className={`finding-section__count${checkedCount > 0 ? ' finding-section__count--active' : ''}`}>
            {checkedCount === 0
              ? t('Keine Befunde')
              : checkedCount === 1
                ? t('1 Befund')
                : t('{count} Befunde', { count: checkedCount })}
          </span>
          <ChevronRightIcon className="finding-section__chevron" aria-hidden="true" />
        </button>

        {expanded && (
          <div id={`${sectionKey}-content`} className="finding-section__body">
            {!isSearching && (
              <div className="mb-3">
                <label htmlFor={notesId} className="form-label">
                  {notesLabel}
                </label>
                <textarea
                  className="form-control"
                  id={notesId}
                  rows={2}
                  value={state.notes}
                  onChange={(event) => setState((prev) => ({ ...prev, notes: event.target.value }))}
                  disabled={isSubmitting}
                  placeholder={notesPlaceholder}
                />
              </div>
            )}
            {commonItems.length > 0 && (
              <>
                <div className="finding-section__group-label">{t('Häufig')}</div>
                <CheckboxGrid
                  sectionId={sectionKey}
                  items={commonItems}
                  state={state}
                  onChange={handleChange}
                  onDescriptionChange={handleDescriptionChange}
                  disabled={isSubmitting}
                />
              </>
            )}
            {rest.length > 0 && (
              <>
                {commonItems.length > 0 && <div className="finding-section__group-label mt-3">{t('Weitere Befunde (A–Z)')}</div>}
                <CheckboxGrid
                  sectionId={sectionKey}
                  items={rest}
                  state={state}
                  onChange={handleChange}
                  onDescriptionChange={handleDescriptionChange}
                  disabled={isSubmitting}
                />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
