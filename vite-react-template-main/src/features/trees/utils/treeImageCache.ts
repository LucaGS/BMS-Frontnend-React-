import { API_BASE_URL } from '@/shared/config/appConfig';
import { AUTH_TOKEN_CHANGED_EVENT, authFetch, getStoredToken } from '@/shared/lib/auth';

/**
 * Session cache for tree images.
 *
 * Image bytes are served by `GET api/Images/{id}/content` with
 * `Cache-Control: private, max-age=31536000, immutable`, so the browser HTTP cache keeps them
 * across reloads. This module adds an in-memory layer on top: every image is fetched at most once
 * per session and then reused as an object URL, so switching trees or tabs costs no traffic at all.
 */

const MAX_CACHED_IMAGES = 120;

const objectUrlCache = new Map<string, Promise<string>>();

export const resolveImageContentUrl = (contentUrl: string) =>
  /^https?:\/\//i.test(contentUrl)
    ? contentUrl
    : `${API_BASE_URL.replace(/\/$/, '')}/${contentUrl.replace(/^\//, '')}`;

const revokeLater = (entry: Promise<string> | undefined) => {
  entry?.then((url) => URL.revokeObjectURL(url)).catch(() => undefined);
};

const touch = (key: string, entry: Promise<string>) => {
  objectUrlCache.delete(key);
  objectUrlCache.set(key, entry);

  while (objectUrlCache.size > MAX_CACHED_IMAGES) {
    const oldestKey = objectUrlCache.keys().next().value as string;
    revokeLater(objectUrlCache.get(oldestKey));
    objectUrlCache.delete(oldestKey);
  }
};

export const getCachedTreeImageUrl = (contentUrl: string): Promise<string> => {
  const key = resolveImageContentUrl(contentUrl);
  const cached = objectUrlCache.get(key);
  if (cached) {
    touch(key, cached);
    return cached;
  }

  const request = authFetch(key).then(async (response) => {
    if (!response.ok) {
      throw new Error(`Image request failed with status ${response.status}`);
    }
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  });

  // Failed loads must not stay cached, otherwise a retry would never hit the network again.
  request.catch(() => {
    if (objectUrlCache.get(key) === request) {
      objectUrlCache.delete(key);
    }
  });

  touch(key, request);
  return request;
};

/** Stores an image the client already has (e.g. right after upload) so it is never downloaded. */
export const primeTreeImageCache = (contentUrl: string, blob: Blob) => {
  const key = resolveImageContentUrl(contentUrl);
  revokeLater(objectUrlCache.get(key));
  touch(key, Promise.resolve(URL.createObjectURL(blob)));
};

export const evictTreeImage = (contentUrl: string) => {
  const key = resolveImageContentUrl(contentUrl);
  revokeLater(objectUrlCache.get(key));
  objectUrlCache.delete(key);
};

export const clearTreeImageCache = () => {
  objectUrlCache.forEach((entry) => revokeLater(entry));
  objectUrlCache.clear();
};

// Drop all decoded images on logout so the next user of this browser tab never sees them.
if (typeof window !== 'undefined') {
  window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, () => {
    if (!getStoredToken()) {
      clearTreeImageCache();
    }
  });
}
