import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useT, type TranslateFn } from '@/shared/i18n';
import { useSettings } from '@/shared/settings/useSettings';
import type { Language } from '@/shared/settings/settingsStore';
import { formatDateDisplay } from '@/shared/lib/dateFormatting';
import { hasValidCoordinates } from '@/shared/maps/leafletUtils';
import {
  fetchPublicGreenArea,
  publicImageUrl,
  ShareNotFoundError,
  type PublicFinding,
  type PublicGreenArea,
  type PublicTree,
} from '../api';
import {
  compareTreesForCustomer,
  getCustomerStatus,
  summarizeArea,
  type CustomerStatus,
  type CustomerStatusDetail,
} from '../customerStatus';
import { describeVitality, getFindingLabel, SECTION_LABELS } from '../findingLabels';
import { getMappableTrees } from '../mapPoints';
import '../share.css';

const PublicTreeMap = React.lazy(() => import('../components/PublicTreeMap'));

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; area: PublicGreenArea }
  | { kind: 'not-found' }
  | { kind: 'error' };

type Filter = 'all' | 'todo' | 'ok';

const STATUS_LABEL: Record<CustomerStatus, string> = {
  action: 'Nicht verkehrssicher',
  attention: 'Handlungsbedarf',
  pending: 'Noch nicht kontrolliert',
  ok: 'In Ordnung',
};

const formatNumber = (value: number, language: Language) =>
  new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'de-DE', { maximumFractionDigits: 1 }).format(value);

/** Ein Satz, der den Zustand der ganzen Fläche so sagt, wie ihn ein Kunde verstehen will. */
const buildVerdict = (t: TranslateFn, counts: Record<CustomerStatus, number>, total: number) => {
  if (total === 0) {
    return { tone: 'neutral', text: t('Für diese Fläche sind noch keine Bäume erfasst.') };
  }
  if (counts.action > 0) {
    return {
      tone: 'action',
      text:
        counts.action === 1
          ? t('1 von {total} Bäumen ist nicht verkehrssicher.', { total })
          : t('{count} von {total} Bäumen sind nicht verkehrssicher.', { count: counts.action, total }),
    };
  }
  if (counts.attention > 0) {
    return {
      tone: 'attention',
      text:
        counts.attention === 1
          ? t('Bei 1 von {total} Bäumen gibt es etwas zu tun.', { total })
          : t('Bei {count} von {total} Bäumen gibt es etwas zu tun.', { count: counts.attention, total }),
    };
  }
  if (counts.pending === total) {
    return { tone: 'neutral', text: t('Die Bäume sind erfasst, die erste Kontrolle steht noch aus.') };
  }
  return {
    tone: 'ok',
    text: total === 1 ? t('Ihr Baum ist in Ordnung.') : t('Alle {total} Bäume sind in Ordnung.', { total }),
  };
};

const statusSentence = (t: TranslateFn, tree: PublicTree, detail: CustomerStatusDetail) => {
  const latest = tree.inspections[0];
  if (!latest) {
    return t('Dieser Baum wurde noch nicht kontrolliert.');
  }
  const date = formatDateDisplay(latest.performedAt);
  if (detail.status === 'action') {
    return t('Bei der Kontrolle am {date} als nicht verkehrssicher eingestuft. Die empfohlenen Maßnahmen sollten zeitnah umgesetzt werden.', { date });
  }
  if (detail.hasMeasures && detail.isOverdue) {
    return t('Am {date} als verkehrssicher eingestuft. Es sind Maßnahmen empfohlen und die nächste Kontrolle ist fällig.', { date });
  }
  if (detail.hasMeasures) {
    return t('Am {date} als verkehrssicher eingestuft. Zur Pflege sind Maßnahmen empfohlen.', { date });
  }
  if (detail.isOverdue) {
    return t('Am {date} als verkehrssicher eingestuft. Die nächste Kontrolle ist fällig.', { date });
  }
  return t('Am {date} kontrolliert und als verkehrssicher eingestuft. Es ist nichts zu tun.', { date });
};

const groupFindings = (findings: PublicFinding[]) => {
  const groups = new Map<PublicFinding['section'], PublicFinding[]>();
  findings.forEach((finding) => {
    const list = groups.get(finding.section) ?? [];
    list.push(finding);
    groups.set(finding.section, list);
  });
  return (['crown', 'trunk', 'stemBase'] as const)
    .filter((section) => groups.has(section))
    .map((section) => ({ section, findings: groups.get(section)! }));
};

const TreeEntry: React.FC<{
  tree: PublicTree;
  token: string;
  detail: CustomerStatusDetail;
  expanded: boolean;
  onToggle: () => void;
  onShowOnMap: (() => void) | null;
  language: Language;
}> = ({ tree, token, detail, expanded, onToggle, onShowOnMap, language }) => {
  const t = useT();
  const latest = tree.inspections[0];
  const earlier = tree.inspections.slice(1);
  const panelId = `share-tree-${tree.id}`;

  const summaryLine = (() => {
    if (detail.status === 'pending') {
      return t('Erstkontrolle steht aus');
    }
    if (latest && latest.measures.length > 0) {
      return latest.measures.map((m) => m.name).join(', ');
    }
    if (tree.nextInspection) {
      return detail.isOverdue
        ? t('Kontrolle fällig seit {date}', { date: formatDateDisplay(tree.nextInspection) })
        : t('Nächste Kontrolle {date}', { date: formatDateDisplay(tree.nextInspection) });
    }
    return '';
  })();

  const facts: Array<[string, string]> = [];
  if (tree.treeSizeMeters > 0) facts.push([t('Höhe'), `${formatNumber(tree.treeSizeMeters, language)} m`]);
  if (tree.crownDiameterMeters > 0) facts.push([t('Kronendurchmesser'), `${formatNumber(tree.crownDiameterMeters, language)} m`]);
  if (tree.trunkDiameter1 > 0) facts.push([t('Stammdurchmesser'), `${formatNumber(tree.trunkDiameter1, language)} cm`]);
  if (latest?.vitality) facts.push([t('Vitalität'), t(describeVitality(latest.vitality))]);
  if (latest?.developmentalStage) facts.push([t('Entwicklungsstadium'), t(latest.developmentalStage)]);

  return (
    <li className={`share-tree share-tree--${detail.status}${expanded ? ' is-open' : ''}`} id={`tree-${tree.id}`}>
      <button type="button" className="share-tree__head" aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>
        <span className={`share-tag share-tag--${detail.status}`} aria-hidden="true">
          {tree.number}
        </span>
        <span className="share-tree__title">
          <span className="share-tree__name">
            <span className="visually-hidden">{t('Baum')} {tree.number}: </span>
            {tree.species || t('Baum')}
          </span>
          {summaryLine && <span className="share-tree__summary">{summaryLine}</span>}
        </span>
        <span className="share-tree__status">{t(STATUS_LABEL[detail.status])}</span>
      </button>

      {expanded && (
        <div className="share-tree__body" id={panelId}>
          <p className="share-tree__sentence">{statusSentence(t, tree, detail)}</p>

          <dl className="share-dates">
            <div>
              <dt>{t('Letzte Kontrolle')}</dt>
              <dd>{latest ? formatDateDisplay(latest.performedAt) : t('Noch keine')}</dd>
            </div>
            <div>
              <dt>{t('Nächste Kontrolle')}</dt>
              <dd className={detail.isOverdue ? 'is-overdue' : undefined}>
                {tree.nextInspection ? formatDateDisplay(tree.nextInspection) : t('Wird festgelegt')}
              </dd>
            </div>
          </dl>

          {latest && latest.measures.length > 0 && (
            <section className="share-block">
              <h3>{t('Empfohlene Maßnahmen')}</h3>
              <ul className="share-measures">
                {latest.measures.map((measure) => (
                  <li key={measure.name}>
                    <strong>{measure.name}</strong>
                    {measure.description && <span>{measure.description}</span>}
                  </li>
                ))}
              </ul>
              {latest.measureDeadline?.trim() && (
                <p className="mb-0 mt-2">
                  <strong>{t('Ausführungsfrist')}:</strong> {latest.measureDeadline}
                </p>
              )}
            </section>
          )}

          {latest && latest.findings.length > 0 && (
            <section className="share-block">
              <h3>{t('Festgestellt bei der Kontrolle')}</h3>
              {groupFindings(latest.findings).map((group) => (
                <div key={group.section} className="share-findings">
                  <h4>{t(SECTION_LABELS[group.section])}</h4>
                  <ul>
                    {group.findings.map((finding) => (
                      <li key={finding.key}>
                        {t(getFindingLabel(finding))}
                        {finding.description && <span className="share-findings__note">{finding.description}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}

          {latest?.description && (
            <section className="share-block">
              <h3>{t('Bemerkung')}</h3>
              <p className="share-note">{latest.description}</p>
            </section>
          )}

          {tree.imageIds.length > 0 && (
            <section className="share-block">
              <h3>{t('Fotos')}</h3>
              <div className="share-photos">
                {tree.imageIds.map((imageId, index) => (
                  <a key={imageId} href={publicImageUrl(token, imageId)} target="_blank" rel="noopener noreferrer">
                    <img
                      src={publicImageUrl(token, imageId)}
                      alt={t('Foto {index} von Baum {number}', { index: index + 1, number: tree.number })}
                      loading="lazy"
                    />
                  </a>
                ))}
              </div>
            </section>
          )}

          {facts.length > 0 && (
            <section className="share-block">
              <h3>{t('Steckbrief')}</h3>
              <dl className="share-facts">
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {earlier.length > 0 && (
            <section className="share-block">
              <h3>{t('Frühere Kontrollen')}</h3>
              <ul className="share-history">
                {earlier.map((inspection) => (
                  <li key={inspection.performedAt}>
                    <span>{formatDateDisplay(inspection.performedAt)}</span>
                    <span className={inspection.isSafeForTraffic ? 'is-safe' : 'is-unsafe'}>
                      {inspection.isSafeForTraffic ? t('Verkehrssicher') : t('Nicht verkehrssicher')}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {onShowOnMap && (
            <button type="button" className="share-link-button" onClick={onShowOnMap}>
              {t('Auf dem Lageplan zeigen')}
            </button>
          )}
        </div>
      )}
    </li>
  );
};

const PublicSharePage: React.FC = () => {
  const { token = '' } = useParams<{ token: string }>();
  const t = useT();
  const [{ language }, updateSettings] = useSettings();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [filter, setFilter] = useState<Filter>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [mapFocusId, setMapFocusId] = useState<number | null>(null);
  const mapRef = useRef<HTMLElement | null>(null);
  const now = useMemo(() => Date.now(), []);

  const load = useCallback(() => {
    const controller = new AbortController();
    setState({ kind: 'loading' });
    fetchPublicGreenArea(token, controller.signal)
      .then((area) => setState({ kind: 'ready', area }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState(error instanceof ShareNotFoundError ? { kind: 'not-found' } : { kind: 'error' });
      });
    return controller;
  }, [token]);

  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, [load]);

  // Freigabeseiten sollen nicht in Suchmaschinen landen.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  const area = state.kind === 'ready' ? state.area : null;

  useEffect(() => {
    if (area) {
      const previous = document.title;
      document.title = `${area.name} | ${t('Baumkontrolle')}`;
      return () => {
        document.title = previous;
      };
    }
    return undefined;
  }, [area, t]);

  const statusById = useMemo(() => {
    const map = new Map<number, CustomerStatusDetail>();
    area?.trees.forEach((tree) => map.set(tree.id, getCustomerStatus(tree, now)));
    return map;
  }, [area, now]);

  const sortedTrees = useMemo(
    () => (area ? [...area.trees].sort((a, b) => compareTreesForCustomer(a, b, now)) : []),
    [area, now],
  );
  const byNumber = useMemo(() => (area ? [...area.trees].sort((a, b) => a.number - b.number) : []), [area]);
  const summary = useMemo(() => (area ? summarizeArea(area, now) : null), [area, now]);

  const visibleTrees = sortedTrees.filter((tree) => {
    const status = statusById.get(tree.id)?.status;
    if (filter === 'todo') return status === 'action' || status === 'attention';
    if (filter === 'ok') return status === 'ok';
    return true;
  });

  const areaCenter = useMemo<[number, number] | null>(
    () => (area && hasValidCoordinates(area.latitude, area.longitude, { allowZero: false }) ? [area.latitude, area.longitude] : null),
    [area],
  );
  const mappableTrees = useMemo(() => (area ? getMappableTrees(area.trees, areaCenter) : []), [area, areaCenter]);
  const mappableIds = useMemo(() => new Set(mappableTrees.map((tree) => tree.id)), [mappableTrees]);
  const hasMap = mappableTrees.length > 0;

  const openTree = useCallback((treeId: number) => {
    setFilter('all');
    setExpandedId(treeId);
    window.requestAnimationFrame(() => {
      document.getElementById(`tree-${treeId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const showOnMap = useCallback((treeId: number) => {
    setMapFocusId(treeId);
    mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const languageToggle = (
    <div className="share-lang" role="group" aria-label={t('Sprache')}>
      {(['de', 'en'] as const).map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={language === code}
          onClick={() => updateSettings({ language: code })}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );

  if (state.kind !== 'ready' || !area || !summary) {
    return (
      <div className="share-page">
        <header className="share-top">
          <span className="share-top__brand">{t('Baumkontrolle')}</span>
          {languageToggle}
        </header>
        <main className="share-main share-main--message">
          {state.kind === 'loading' && <p className="share-message" role="status">{t('Ihre Bäume werden geladen …')}</p>}
          {state.kind === 'not-found' && (
            <>
              <h1 className="share-message__title">{t('Dieser Link ist nicht mehr gültig.')}</h1>
              <p className="share-message">
                {t('Er ist abgelaufen oder wurde zurückgezogen. Bitte fragen Sie Ihren Baumkontrolleur nach einem neuen Link.')}
              </p>
            </>
          )}
          {state.kind === 'error' && (
            <>
              <h1 className="share-message__title">{t('Die Daten konnten nicht geladen werden.')}</h1>
              <p className="share-message">{t('Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.')}</p>
              <button type="button" className="btn btn-success" onClick={() => load()}>
                {t('Erneut versuchen')}
              </button>
            </>
          )}
        </main>
      </div>
    );
  }

  const verdict = buildVerdict(t, summary.counts, summary.total);
  // Gleich breite Plaketten-Spalte, damit die Namen untereinander stehen, auch bei langen Nummern.
  const tagDigits = Math.max(1, ...area.trees.map((tree) => String(tree.number).length));
  const todoCount = summary.counts.action + summary.counts.attention;

  return (
    <div className="share-page">
      <header className="share-top">
        <span className="share-top__brand">{t('Baumkontrolle')}</span>
        {languageToggle}
      </header>

      <main className="share-main share-layout">
        <section className="share-hero" aria-labelledby="share-area-name">
          <h1 id="share-area-name" className="share-hero__area">
            {area.name}
          </h1>
          <p className={`share-hero__verdict share-tone--${verdict.tone}`}>{verdict.text}</p>
          <dl className="share-hero__dates">
            <div>
              <dt>{t('Zuletzt kontrolliert')}</dt>
              <dd>{summary.lastInspection ? formatDateDisplay(summary.lastInspection) : t('Noch nie')}</dd>
            </div>
            <div>
              <dt>{t('Nächste Kontrolle')}</dt>
              <dd>{summary.nextInspection ? formatDateDisplay(summary.nextInspection) : t('Wird festgelegt')}</dd>
            </div>
          </dl>
        </section>

        {byNumber.length > 0 && (
          <section className="share-stock" aria-labelledby="share-grove-title">
            <h2 id="share-grove-title" className="share-section-title">
              {t('Alle Bäume auf einen Blick')}
            </h2>
            <div className="share-stock__bar" aria-hidden="true">
              {(['action', 'attention', 'pending', 'ok'] as const)
                .filter((status) => summary.counts[status] > 0)
                .map((status) => (
                  <span
                    key={status}
                    className={`share-stock__segment share-stock__segment--${status}`}
                    style={{ flexGrow: summary.counts[status] }}
                  />
                ))}
            </div>
            <ul className="share-legend">
              {(['action', 'attention', 'pending', 'ok'] as const)
                .filter((status) => summary.counts[status] > 0)
                .map((status) => (
                  <li key={status} className={`share-legend__item share-legend__item--${status}`}>
                    <span className="share-legend__count">{summary.counts[status]}</span>
                    {t(STATUS_LABEL[status])}
                  </li>
                ))}
            </ul>
            <ul className="share-tags" aria-labelledby="share-grove-title">
              {byNumber.map((tree) => {
                const status = statusById.get(tree.id)!.status;
                return (
                  <li key={tree.id}>
                    <button
                      type="button"
                      className={`share-tag share-tag--${status}`}
                      onClick={() => openTree(tree.id)}
                      aria-label={`${t('Baum')} ${tree.number}, ${tree.species || ''}: ${t(STATUS_LABEL[status])}`}
                    >
                      {tree.number}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {byNumber.length > 0 && (
          <section className="share-list" aria-labelledby="share-list-title">
            <div className="share-list__head">
              <h2 id="share-list-title" className="share-section-title">
                {t('Ihre Bäume')}
              </h2>
              <div className="share-filter" role="group" aria-label={t('Bäume filtern')}>
                {(
                  [
                    ['all', t('Alle'), summary.total],
                    ['todo', t('Zu tun'), todoCount],
                    ['ok', t('In Ordnung'), summary.counts.ok],
                  ] as const
                ).map(([value, label, count]) => (
                  <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                    {label} <span className="share-filter__count">{count}</span>
                  </button>
                ))}
              </div>
            </div>

            {visibleTrees.length === 0 ? (
              <p className="share-empty">
                {filter === 'todo' ? t('Zurzeit gibt es nichts zu tun.') : t('Keine Bäume in dieser Auswahl.')}
              </p>
            ) : (
              <ul
                className="share-trees"
                aria-labelledby="share-list-title"
                style={{ '--tag-digits': Math.min(tagDigits, 10) } as React.CSSProperties}
              >
                {visibleTrees.map((tree) => (
                  <TreeEntry
                    key={tree.id}
                    tree={tree}
                    token={token}
                    detail={statusById.get(tree.id)!}
                    expanded={expandedId === tree.id}
                    onToggle={() => setExpandedId((current) => (current === tree.id ? null : tree.id))}
                    onShowOnMap={mappableIds.has(tree.id) ? () => showOnMap(tree.id) : null}
                    language={language}
                  />
                ))}
              </ul>
            )}
          </section>
        )}

        {hasMap && (
          <section className="share-map" ref={mapRef} aria-labelledby="share-map-title">
            <h2 id="share-map-title" className="share-section-title">
              {t('Lageplan')}
            </h2>
            <React.Suspense fallback={<div className="share-map__canvas" />}>
              <PublicTreeMap
                trees={mappableTrees}
                statusOf={(tree) => statusById.get(tree.id)!.status}
                center={areaCenter}
                focusTreeId={mapFocusId}
                onSelectTree={openTree}
              />
            </React.Suspense>
          </section>
        )}

        <footer className="share-footer">
          <p>
            {t('Diese Seite zeigt den Stand vom {date}. Sie können hier nichts verändern.', {
              date: formatDateDisplay(area.generatedAt),
            })}
          </p>
          {area.expiresAt && <p>{t('Der Link ist gültig bis {date}.', { date: formatDateDisplay(area.expiresAt) })}</p>}
        </footer>
      </main>
    </div>
  );
};

export default PublicSharePage;
