import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tree } from '@/features/trees/types';
import { buildMailtoUrl, buildReminderMail, selectTreesForReminder } from '../reminderMail';

const tree = (id: number, nextInspection: string | null, species = 'Eiche'): Tree =>
  ({ id, number: id, greenAreaId: 1, species, nextInspection }) as Tree;

describe('reminderMail', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-17T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  const trees = [
    tree(1, '2027-06-01T00:00:00Z'), // weit in der Zukunft
    tree(2, '2027-01-10T00:00:00Z'), // in 24 Tagen
    tree(3, '2026-11-01T00:00:00Z'), // überfällig
    tree(4, null, 'Linde'), // nie kontrolliert
    tree(5, '2027-02-20T00:00:00Z'), // in ~65 Tagen
  ];

  it('selects overdue, never inspected and soon due trees, most urgent first', () => {
    expect(selectTreesForReminder(trees, 30).map((t) => t.id)).toEqual([3, 4, 2]);
    expect(selectTreesForReminder(trees, 90).map((t) => t.id)).toEqual([3, 4, 2, 5]);
  });

  it('builds a German mail listing the trees', () => {
    const { subject, body } = buildReminderMail({
      greenAreaName: 'Stadtpark',
      contactName: 'Frau Muster',
      trees: selectTreesForReminder(trees, 30),
      senderName: 'Luca Baumkontrolle',
    });
    expect(subject).toBe('Anstehende Baumkontrollen – Stadtpark');
    expect(body).toContain('Guten Tag Frau Muster,');
    expect(body).toContain('der folgenden 3 Bäume');
    expect(body).toContain('- Baum Nr. 3 (Eiche): überfällig seit 01.11.2026');
    expect(body).toContain('- Baum Nr. 4 (Linde): Erstkontrolle offen');
    expect(body).toContain('- Baum Nr. 2 (Eiche): fällig am 10.01.2027');
    expect(body.endsWith('Mit freundlichen Grüßen\nLuca Baumkontrolle')).toBe(true);
  });

  it('encodes a mailto link with CRLF line breaks', () => {
    const url = buildMailtoUrl('kunde@example.org', 'Betreff & mehr', 'Zeile 1\nZeile 2');
    expect(url).toBe('mailto:kunde@example.org?subject=Betreff%20%26%20mehr&body=Zeile%201%0D%0AZeile%202');
  });
});

describe('getCurrentUserName', () => {
  afterEach(() => localStorage.clear());

  it('reads the user name from the stored JWT', async () => {
    const { getCurrentUserName } = await import('@/shared/lib/auth');
    const payload = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ unique_name: 'Jürgen' }))))
      .replace(/=+$/, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    localStorage.setItem('token', `x.${payload}.y`);
    expect(getCurrentUserName()).toBe('Jürgen');
    localStorage.setItem('token', 'kaputt');
    expect(getCurrentUserName()).toBeNull();
  });
});
