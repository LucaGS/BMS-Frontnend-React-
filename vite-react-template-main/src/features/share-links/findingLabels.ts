import {
  crownCheckboxes,
  stemBaseCheckboxes,
  trunkCheckboxes,
} from '@/features/inspections/forms/inspectionFormConfig';
import type { PublicFinding } from './api';

const toLookup = (fields: Array<{ key: unknown; label: string }>) =>
  new Map(fields.map((field) => [String(field.key), field.label.trim()]));

const LABELS: Record<PublicFinding['section'], Map<string, string>> = {
  crown: toLookup(crownCheckboxes),
  trunk: toLookup(trunkCheckboxes),
  stemBase: toLookup(stemBaseCheckboxes),
};

export const SECTION_LABELS: Record<PublicFinding['section'], string> = {
  crown: 'Krone',
  trunk: 'Stamm',
  stemBase: 'Stammfuß',
};

/** Deutscher Anzeigename eines Befunds (wird danach über t() übersetzt). */
export const getFindingLabel = (finding: Pick<PublicFinding, 'section' | 'key'>) => {
  const label = LABELS[finding.section]?.get(finding.key);
  if (label) {
    return label;
  }
  // Unbekannter Schlüssel: aus camelCase lesbar machen.
  const spaced = finding.key.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/_/g, ',');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** "2 - Schwach geschädigt, kränkelnd" -> "Schwach geschädigt, kränkelnd" */
export const describeVitality = (value: string) => value.replace(/^\s*[1-5]\s*[-–]\s*/, '').trim();
