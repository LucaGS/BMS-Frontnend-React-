import type { Tree } from '@/features/trees/types';
import { getNextInspectionStatus } from '@/features/trees/utils/nextInspection';
import { compareByUrgency } from '@/features/trees/utils/dueTrees';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';

/**
 * Erinnerungsmail an den Ansprechpartner einer Grünfläche.
 *
 * Die Mail geht an Kunden und ist deshalb (wie die PDF-Berichte) immer auf Deutsch,
 * unabhängig von der eingestellten App-Sprache.
 */

export const REMINDER_WINDOWS = [30, 90, 180] as const;
export type ReminderWindow = (typeof REMINDER_WINDOWS)[number];

/** Bäume, die überfällig sind, noch nie kontrolliert wurden oder innerhalb von `windowDays` fällig werden. */
export const selectTreesForReminder = (trees: Tree[], windowDays: number): Tree[] =>
  trees
    .filter((tree) => {
      const status = getNextInspectionStatus(tree.nextInspection, 'de');
      if (!status.hasValue || status.daysDifference === null) {
        return true;
      }
      return status.isOverdue || status.daysDifference <= windowDays;
    })
    .sort(compareByUrgency);

const describeDue = (tree: Tree) => {
  const status = getNextInspectionStatus(tree.nextInspection, 'de');
  if (!status.hasValue || !status.parsedDate) {
    return 'Erstkontrolle offen';
  }
  const date = formatDateDisplay(status.parsedDate, '-', 'de');
  return status.isOverdue ? `überfällig seit ${date}` : `fällig am ${date}`;
};

export const formatTreeLine = (tree: Tree) => {
  const species = tree.species?.trim();
  return `- Baum Nr. ${tree.number ?? tree.id}${species ? ` (${species})` : ''}: ${describeDue(tree)}`;
};

type ReminderMailInput = {
  greenAreaName: string;
  contactName?: string | null;
  trees: Tree[];
  /** Name des angemeldeten Benutzers, steht unter dem Gruß. */
  senderName?: string | null;
};

export const buildReminderMail = ({ greenAreaName, contactName, trees, senderName }: ReminderMailInput) => {
  const name = contactName?.trim();
  const subject = `Anstehende Baumkontrollen – ${greenAreaName}`;
  const count = trees.length;
  const intro =
    count === 1
      ? `für die Grünfläche „${greenAreaName}“ steht die Kontrolle des folgenden Baums an:`
      : `für die Grünfläche „${greenAreaName}“ stehen die Kontrollen der folgenden ${count} Bäume an:`;

  const body = [
    name ? `Guten Tag ${name},` : 'Guten Tag,',
    '',
    intro,
    '',
    ...trees.map(formatTreeLine),
    '',
    'Ich würde die Kontrollen gern zeitnah durchführen. Bitte geben Sie mir kurz Bescheid, wann ein Termin bei Ihnen passt und ob vor Ort etwas zu beachten ist (z. B. Zugang, Schlüssel, Absperrungen).',
    '',
    'Mit freundlichen Grüßen',
    senderName?.trim() ?? '',
  ].join('\n');

  return { subject, body };
};

/** mailto-Link; Zeilenumbrüche werden als CRLF kodiert, wie es RFC 6068 verlangt. */
export const buildMailtoUrl = (to: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(to.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    body.replace(/\r?\n/g, '\r\n'),
  )}`;

/** Ab dieser Länge kürzen manche Mailprogramme (v. a. unter Windows) den Text. */
export const MAILTO_SAFE_LENGTH = 1800;
