import type { WorkflowId } from '@/features/tutorial/workflows';

/**
 * Fragen und Antworten des Hilfe-Chats. Alle Texte sind deutsche Schlüssel und werden über t() übersetzt.
 * Hat eine Frage einen `workflow`, kann der Nutzer sich den Ablauf Schritt für Schritt mit Beispieldaten
 * vorführen lassen (wie in der Einführungstour).
 */
export type HelpTopic = {
  id: string;
  question: string;
  answer: string;
  /** Kleingeschriebene Suchwörter (Deutsch und Englisch) für die freie Eingabe. */
  keywords: string[];
  workflow?: WorkflowId;
  /** Startet die komplette Einführung statt eines einzelnen Ablaufs. */
  fullTour?: boolean;
  link?: { to: string; label: string };
  /** Seiten, auf denen die Frage zuerst vorgeschlagen wird. */
  routes?: string[];
};

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'inspection',
    question: 'Wie führe ich eine Kontrolle durch?',
    answer:
      'Öffnen Sie den Baum und tippen Sie auf „Kontrolle starten“. Sie gehen dann durch drei Schritte: Basisdaten, Befunde (Krone, Stamm, Stammfuß, Wurzel) und Maßnahmen. Alles wird laufend als Entwurf gesichert.',
    keywords: ['kontrolle', 'kontrollieren', 'prüfen', 'befund', 'befunde', 'inspection', 'inspect', 'finding'],
    workflow: 'inspection',
    routes: ['/trees', '/inspections'],
  },
  {
    id: 'tree',
    question: 'Wie lege ich einen neuen Baum an?',
    answer:
      'Öffnen Sie die Grünfläche, in der der Baum steht, und tippen Sie auf +. Art, Nummer und Standort genügen für den Anfang; die nächste freie Nummer wird vorgeschlagen und vor Ort übernehmen Sie die Lage per GPS.',
    keywords: ['baum', 'bäume', 'anlegen', 'erfassen', 'hinzufügen', 'neu', 'tree', 'add', 'create'],
    workflow: 'tree',
    routes: ['/trees', '/green-areas'],
  },
  {
    id: 'green-area',
    question: 'Wie lege ich eine Grünfläche an?',
    answer:
      'Unter „Flächen“ tippen Sie auf „Grünfläche hinzufügen“, vergeben einen Namen und setzen die Lage – per Koordinaten oder direkt auf der Karte. Jeder Baum gehört zu genau einer Grünfläche.',
    keywords: ['grünfläche', 'fläche', 'flächen', 'park', 'kunde', 'standort', 'green area', 'area'],
    workflow: 'green-area',
    routes: ['/green-areas'],
  },
  {
    id: 'photo',
    question: 'Wie füge ich einem Baum Fotos hinzu?',
    answer:
      'Im Baum wechseln Sie auf „Bilder“. Am Handy öffnet sich direkt die Kamera, am Computer wählen Sie eine Datei. Große Fotos werden vor dem Hochladen automatisch verkleinert.',
    keywords: ['foto', 'fotos', 'bild', 'bilder', 'kamera', 'hochladen', 'photo', 'image', 'picture', 'upload'],
    workflow: 'photo',
    routes: ['/trees'],
  },
  {
    id: 'report',
    question: 'Wie erstelle ich einen PDF-Bericht für den Kunden?',
    answer:
      'Öffnen Sie die Grünfläche und tippen Sie auf „⋯“. Unter „Exportieren“ erzeugen Sie „Baumdaten als PDF“ mit allen Bäumen und der letzten Kontrolle. Ein einzelnes Kontrollprotokoll laden Sie direkt in der Kontrolle herunter.',
    keywords: ['pdf', 'bericht', 'export', 'exportieren', 'drucken', 'protokoll', 'report', 'print'],
    workflow: 'report',
    routes: ['/green-areas'],
  },
  {
    id: 'due',
    question: 'Welche Bäume muss ich als Nächstes kontrollieren?',
    answer:
      'Unter „Kontrollen“ sehen Sie alle fälligen Bäume, dringendste zuerst. Auf der Startseite „Heute“ stehen außerdem die Bäume, die bald fällig werden. Das Intervall jeder Kontrolle plant den nächsten Termin automatisch.',
    keywords: ['fällig', 'fälligkeit', 'nächste', 'termin', 'intervall', 'überfällig', 'due', 'next', 'overdue'],
    workflow: 'due',
    routes: ['/', '/inspections'],
  },
  {
    id: 'share',
    question: 'Wie teile ich die Ergebnisse mit meinem Kunden?',
    answer:
      'In der Grünfläche unter „⋯“ → „Kunden-Link teilen“ erzeugen Sie einen Link. Ihr Kunde sieht damit online alle Bäume und offenen Maßnahmen, ohne sich anzumelden. Den Link können Sie jederzeit wieder zurückziehen.',
    keywords: ['teilen', 'kunde', 'kunden', 'link', 'freigabe', 'share', 'client', 'customer'],
    routes: ['/green-areas'],
  },
  {
    id: 'reminder',
    question: 'Wie erinnere ich den Ansprechpartner an fällige Kontrollen?',
    answer:
      'Hinterlegen Sie in der Grünfläche unter „Bearbeiten“ einen Ansprechpartner mit E-Mail. Danach finden Sie unter „⋯“ → „Erinnerungsmail senden“ eine fertige Mail mit allen fälligen Bäumen, die Sie in Ihrem Mailprogramm verschicken.',
    keywords: ['erinnerung', 'erinnern', 'mail', 'email', 'ansprechpartner', 'reminder', 'contact'],
    routes: ['/green-areas'],
  },
  {
    id: 'settings',
    question: 'Wie stelle ich Sprache oder Dunkelmodus um?',
    answer: 'In den Einstellungen wählen Sie Deutsch oder Englisch sowie Hell, Dunkel oder automatisch wie das System.',
    keywords: ['sprache', 'englisch', 'dunkel', 'hell', 'design', 'einstellungen', 'language', 'dark', 'theme', 'settings'],
    link: { to: '/settings', label: 'Einstellungen öffnen' },
    routes: ['/settings'],
  },
  {
    id: 'tour',
    question: 'Kann ich mir den ganzen Ablauf einmal zeigen lassen?',
    answer:
      'Ja. Die Einführung führt Sie in etwa fünf Minuten einmal komplett durch: Grünfläche, Baum, Kontrolle, Foto und PDF-Bericht. Die Beispieldaten werden danach wieder gelöscht.',
    keywords: ['einführung', 'tour', 'tutorial', 'alles', 'überblick', 'anfang', 'start', 'introduction', 'overview'],
    fullTour: true,
  },
];

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ß\s]/g, ' ');

/**
 * Findet passende Fragen zur freien Eingabe. Zählt Treffer in Suchwörtern und Fragetext; Wörter unter
 * drei Zeichen werden ignoriert. Liefert höchstens drei Fragen, beste zuerst.
 */
export const searchHelpTopics = (query: string, translateFn: (text: string) => string = (text) => text) => {
  const words = normalize(query)
    .split(/\s+/)
    .filter((word) => word.length >= 3);
  if (words.length === 0) {
    return [];
  }
  return HELP_TOPICS.map((topic) => {
    const haystack = normalize(
      [...topic.keywords, topic.question, translateFn(topic.question)].join(' '),
    );
    const keywordList = topic.keywords.map(normalize);
    const score = words.reduce((sum, word) => {
      if (keywordList.some((keyword) => keyword === word)) {
        return sum + 3;
      }
      if (keywordList.some((keyword) => keyword.startsWith(word) || word.startsWith(keyword))) {
        return sum + 2;
      }
      return haystack.includes(word) ? sum + 1 : sum;
    }, 0);
    return { topic, score };
  })
    .filter((entry) => entry.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.topic);
};

/** Vorschläge passend zur aktuellen Seite zuerst. */
export const suggestHelpTopics = (pathname: string, limit = 5) => {
  const matchesRoute = (topic: HelpTopic) =>
    (topic.routes ?? []).some((route) => (route === '/' ? pathname === '/' : pathname.startsWith(route)));
  const sorted = [...HELP_TOPICS.filter(matchesRoute), ...HELP_TOPICS.filter((topic) => !matchesRoute(topic))];
  return sorted.slice(0, limit);
};

export const SUPPORT_EMAIL = 'luca.stieme@outlook.de';
