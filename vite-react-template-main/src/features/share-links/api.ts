import { API_BASE_URL } from '@/shared/config/appConfig';
import { authFetch } from '@/shared/lib/auth';

/** Kundenansicht einer Grünfläche, wie sie das Backend ohne Login ausliefert. */
export type PublicFinding = {
  section: 'crown' | 'trunk' | 'stemBase';
  key: string;
  description: string;
};

export type PublicMeasure = {
  name: string;
  description: string;
};

export type PublicInspection = {
  performedAt: string;
  isSafeForTraffic: boolean;
  vitality: string;
  developmentalStage: string;
  description: string;
  newInspectionIntervall: number;
  measureDeadline?: string;
  measures: PublicMeasure[];
  findings: PublicFinding[];
};

export type PublicTree = {
  id: number;
  number: number;
  species: string;
  latitude: number;
  longitude: number;
  treeSizeMeters: number;
  crownDiameterMeters: number;
  numberOfTrunks: number;
  trunkDiameter1: number;
  nextInspection: string | null;
  imageIds: number[];
  /** Neueste zuerst. */
  inspections: PublicInspection[];
};

export type PublicGreenArea = {
  name: string;
  latitude: number;
  longitude: number;
  generatedAt: string;
  expiresAt: string | null;
  trees: PublicTree[];
};

export type ShareLink = {
  id: number;
  greenAreaId: number;
  token: string;
  createdAt: string;
  expiresAt: string | null;
  lastAccessedAt: string | null;
  accessCount: number;
  isExpired: boolean;
};

export const SHARE_ROUTE_PREFIX = '/freigabe';

export const buildShareUrl = (token: string, origin = typeof window !== 'undefined' ? window.location.origin : '') =>
  `${origin}${SHARE_ROUTE_PREFIX}/${encodeURIComponent(token)}`;

export const publicImageUrl = (token: string, imageId: number) =>
  `${API_BASE_URL}/api/Public/Share/${encodeURIComponent(token)}/Images/${imageId}`;

export class ShareNotFoundError extends Error {}

export const fetchPublicGreenArea = async (token: string, signal?: AbortSignal): Promise<PublicGreenArea> => {
  const response = await fetch(`${API_BASE_URL}/api/Public/Share/${encodeURIComponent(token)}`, { signal });
  if (response.status === 404) {
    throw new ShareNotFoundError('not found');
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as PublicGreenArea;
};

export const fetchShareLinks = async (greenAreaId: number): Promise<ShareLink[]> => {
  const response = await authFetch(`${API_BASE_URL}/api/ShareLinks/ByGreenArea/${greenAreaId}`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = await response.json();
  return Array.isArray(payload) ? (payload as ShareLink[]) : [];
};

export const createShareLink = async (greenAreaId: number, expiresInDays: number | null): Promise<ShareLink> => {
  const response = await authFetch(`${API_BASE_URL}/api/ShareLinks/Create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ greenAreaId, expiresInDays }),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as ShareLink;
};

export const revokeShareLink = async (shareLinkId: number): Promise<void> => {
  const response = await authFetch(`${API_BASE_URL}/api/ShareLinks/${shareLinkId}`, { method: 'DELETE' });
  if (!response.ok && response.status !== 404) {
    throw new Error(`HTTP ${response.status}`);
  }
};
