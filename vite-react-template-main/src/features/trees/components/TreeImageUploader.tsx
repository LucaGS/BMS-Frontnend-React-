import React, { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '@/shared/config/appConfig';
import { authFetch } from '@/shared/lib/auth';
import AppModal from '@/shared/components/AppModal';
import { evictTreeImage, getCachedTreeImageUrl, primeTreeImageCache } from '../utils/treeImageCache';
import { translate as t } from '@/shared/i18n';

type TreeImage = {
  id: string;
  /** Directly usable image source (external URL or legacy inline base64 data URL). */
  url: string | null;
  /** Authenticated, cacheable backend URL (`api/Images/{id}/content`). Loaded through the image cache. */
  contentUrl: string | null;
  canDelete: boolean;
};

type TreeImageUploaderProps = {
  treeId: number;
};

const IMAGE_UPLOAD_MAX_DIMENSION = 1600;
const IMAGE_UPLOAD_INITIAL_QUALITY = 0.82;
const IMAGE_UPLOAD_MIN_QUALITY = 0.48;
const IMAGE_UPLOAD_TARGET_BYTES = 800_000;
const IMAGE_UPLOAD_MAX_INPUT_BYTES = 30_000_000;

type PreparedUploadImage = {
  fileName: string;
  contentType: string;
  data: string;
  previewUrl: string;
  blob: Blob;
  sizeBytes: number;
  originalSizeBytes: number;
};

const normalizeImagePayload = (payload: unknown): TreeImage[] => {
  if (!payload) {
    return [];
  }

  if (Array.isArray(payload)) {
    return payload
      .map((item) => {
        if (!item) {
          return null;
        }
        if (typeof item === 'string') {
          return { id: item, url: item, contentUrl: null, canDelete: false };
        }
        if (typeof item === 'object') {
          const { url, imageUrl, path, data, contentType, contentUrl, id, imageId } = item as Record<string, unknown>;
          const resolvedContentUrl = typeof contentUrl === 'string' && contentUrl.length > 0 ? contentUrl : null;
          const resolvedUrl =
            typeof url === 'string'
              ? url
              : typeof imageUrl === 'string'
                ? imageUrl
                : typeof path === 'string'
                  ? path.startsWith('http')
                    ? path
                    : `${API_BASE_URL.replace(/\/$/, '')}/${path.replace(/^\//, '')}`
                  : typeof data === 'string' && data.length > 0
                    ? (() => {
                        const type =
                          typeof contentType === 'string' && contentType.trim().length > 0
                            ? contentType
                            : 'image/jpeg';
                        return `data:${type};base64,${data}`;
                      })()
                    : null;
          if (!resolvedUrl && !resolvedContentUrl) {
            return null;
          }
          const resolvedId = (typeof id === 'number' || typeof id === 'string'
            ? id
            : typeof imageId === 'number' || typeof imageId === 'string'
              ? imageId
              : null) as string | number | null;
          return {
            id: String(resolvedId ?? resolvedUrl ?? resolvedContentUrl),
            url: resolvedUrl,
            contentUrl: resolvedUrl ? null : resolvedContentUrl,
            canDelete: resolvedId != null,
          };
        }
        return null;
      })
      .filter((entry): entry is TreeImage => Boolean(entry));
  }

  if (typeof payload === 'string') {
    return [{ id: payload, url: payload, contentUrl: null, canDelete: false }];
  }

  return [];
};

/**
 * Resolves the displayable source of an image. Backend images are fetched with auth through the
 * session cache (and the browser HTTP cache). With `lazy`, loading starts only once the element
 * scrolls into view.
 */
const useTreeImageSrc = (image: TreeImage | null, lazy: boolean) => {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(!lazy);
  const [loaded, setLoaded] = useState<{ key: string; src: string } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = image?.contentUrl ?? null;

  useEffect(() => {
    if (!lazy || isVisible) {
      return;
    }
    const element = elementRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [lazy, isVisible]);

  useEffect(() => {
    if (!key || !isVisible) {
      return;
    }
    let cancelled = false;
    getCachedTreeImageUrl(key)
      .then((src) => {
        if (!cancelled) {
          setLoaded({ key, src });
        }
      })
      .catch((error) => {
        console.error('Error loading tree image:', error);
        if (!cancelled) {
          setFailedKey(key);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key, isVisible]);

  const src = image?.url ?? (key && loaded?.key === key ? loaded.src : null);
  const failed = key != null && failedKey === key && !src;
  return { elementRef, src, failed };
};

type TreeImageViewProps = {
  image: TreeImage | null;
  alt: string;
  lazy?: boolean;
};

const TreeImageView: React.FC<TreeImageViewProps> = ({ image, alt, lazy = false }) => {
  const { elementRef, src, failed } = useTreeImageSrc(image, lazy);
  return (
    <div ref={elementRef} className="w-100 h-100">
      {src ? (
        <img src={src} alt={alt} className="w-100 h-100" style={{ objectFit: 'cover' }} decoding="async" />
      ) : (
        <div className="d-flex align-items-center justify-content-center h-100 text-muted small">
          {failed ? t('Bild nicht verfügbar') : t('Bild wird geladen...')}
        </div>
      )}
    </div>
  );
};

const TreeImageUploader: React.FC<TreeImageUploaderProps> = ({ treeId }) => {
  const [preparedImage, setPreparedImage] = useState<PreparedUploadImage | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedImages, setUploadedImages] = useState<TreeImage[]>([]);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingImages, setIsLoadingImages] = useState(false);
  const [imagePendingDelete, setImagePendingDelete] = useState<TreeImage | null>(null);
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const revokePreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
  };

  useEffect(() => () => revokePreview(), [previewUrl]);

  const fetchImages = useCallback(async () => {
    if (!treeId) {
      setUploadedImages([]);
      return;
    }

    setIsLoadingImages(true);
    setMessage(null);

    try {
      const response = await authFetch(`${API_BASE_URL}/api/Images/GetImages/${treeId}`);

      if (!response.ok) {
        throw new Error('Failed to load images');
      }

      const payload = await response.json();
      const normalized = normalizeImagePayload(payload);
      setUploadedImages(normalized);
    } catch (error) {
      console.error('Error loading tree images:', error);
      setUploadedImages([]);
      setMessage({ kind: 'error', text: t('Vorhandene Bilder konnten nicht geladen werden.') });
    } finally {
      setIsLoadingImages(false);
    }
  }, [treeId]);

  useEffect(() => {
    fetchImages();
  }, [fetchImages]);

  useEffect(() => {
    if (uploadedImages.length === 0) {
      setSelectedImageId(null);
      return;
    }

    setSelectedImageId((currentSelected) => {
      if (currentSelected && uploadedImages.some((image) => image.id === currentSelected)) {
        return currentSelected;
      }
      return uploadedImages[uploadedImages.length - 1].id;
    });
  }, [uploadedImages]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    revokePreview();
    setMessage(null);

    if (!file) {
      setPreparedImage(null);
      setPreviewUrl(null);
      return;
    }

    if (!file.type.startsWith('image/')) {
      setPreparedImage(null);
      setPreviewUrl(null);
      setMessage({ kind: 'error', text: t('Bitte wählen Sie eine gültige Bilddatei.') });
      return;
    }

    if (file.size > IMAGE_UPLOAD_MAX_INPUT_BYTES) {
      setPreparedImage(null);
      setPreviewUrl(null);
      setMessage({ kind: 'error', text: t('Die Datei ist zu groß ({size} MB). Maximal erlaubt: {max} MB.', {
          size: Math.round(file.size / 1_000_000),
          max: IMAGE_UPLOAD_MAX_INPUT_BYTES / 1_000_000,
        }) });
      return;
    }

    void prepareUploadImage(file)
      .then((prepared) => {
        setPreparedImage(prepared);
        setPreviewUrl(prepared.previewUrl);
      })
      .catch((error) => {
        console.error('Error preparing image for upload:', error);
        setPreparedImage(null);
        setPreviewUrl(null);
        setMessage({ kind: 'error', text: t('Bild konnte nicht verarbeitet werden.') });
      });
  };

  const resetSelection = () => {
    revokePreview();
    setPreparedImage(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (cameraInputRef.current) {
      cameraInputRef.current.value = '';
    }
  };

  const readFileAsDataUrl = (file: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('Invalid data URL result'));
          return;
        }
        resolve(reader.result);
      };
      reader.onerror = (event) => reject(event);
      reader.readAsDataURL(file);
    });

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (event) => reject(event);
      image.src = src;
    });

  const blobToBase64 = async (blob: Blob) => {
    const dataUrl = await readFileAsDataUrl(blob);
    return dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  };

  const compressImage = async (file: File): Promise<PreparedUploadImage> => {
    const sourceUrl = await readFileAsDataUrl(file);
    const image = await loadImage(sourceUrl);
    const canvas = document.createElement('canvas');
    const longestSide = Math.max(image.width, image.height);
    const scale = longestSide > IMAGE_UPLOAD_MAX_DIMENSION ? IMAGE_UPLOAD_MAX_DIMENSION / longestSide : 1;
    const targetWidth = Math.max(1, Math.round(image.width * scale));
    const targetHeight = Math.max(1, Math.round(image.height * scale));

    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas context unavailable');
    }

    context.drawImage(image, 0, 0, targetWidth, targetHeight);

    let quality = IMAGE_UPLOAD_INITIAL_QUALITY;
    let compressedBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

    while (compressedBlob && compressedBlob.size > IMAGE_UPLOAD_TARGET_BYTES && quality > IMAGE_UPLOAD_MIN_QUALITY) {
      quality = Math.max(IMAGE_UPLOAD_MIN_QUALITY, quality - 0.08);
      compressedBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    }

    if (!compressedBlob) {
      throw new Error('Image compression failed');
    }

    const preview = URL.createObjectURL(compressedBlob);
    return {
      fileName: file.name.replace(/\.[^.]+$/, '.jpg'),
      contentType: 'image/jpeg',
      data: await blobToBase64(compressedBlob),
      previewUrl: preview,
      blob: compressedBlob,
      sizeBytes: compressedBlob.size,
      originalSizeBytes: file.size,
    };
  };

  const prepareUploadImage = async (file: File): Promise<PreparedUploadImage> => compressImage(file);

  const handleUpload = async () => {
    if (!preparedImage) {
      setMessage({ kind: 'error', text: t('Bitte wählen Sie zuerst eine Bilddatei aus.') });
      return;
    }

    setIsUploading(true);
    setMessage(null);

    try {
      const payload = {
        treeId,
        fileName: preparedImage.fileName,
        contentType: preparedImage.contentType,
        data: preparedImage.data,
      };

      const response = await authFetch(`${API_BASE_URL}/api/Images/CreateImage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error('Upload failed');
      }

      // The client already holds the uploaded image, so seed the cache instead of downloading it again.
      const created = await response.json().catch(() => null) as { contentUrl?: unknown } | null;
      if (created && typeof created.contentUrl === 'string' && created.contentUrl.length > 0) {
        primeTreeImageCache(created.contentUrl, preparedImage.blob);
      }

      await fetchImages();
      setMessage({ kind: 'success', text: t('Bild erfolgreich hochgeladen.') });
      resetSelection();
    } catch (error) {
      console.error('Error uploading tree image:', error);
      setMessage({ kind: 'error', text: t('Bild konnte nicht hochgeladen werden.') });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (image: TreeImage) => {
    if (!image.canDelete) {
      setMessage({ kind: 'error', text: t('Dieses Bild kann nicht gelöscht werden (keine ID vorhanden).') });
      return;
    }
    try {
      const response = await authFetch(`${API_BASE_URL}/api/Images/${image.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Delete failed');
      }
      if (image.contentUrl) {
        evictTreeImage(image.contentUrl);
      }
      await fetchImages();
      setMessage({ kind: 'success', text: t('Bild wurde gelöscht.') });
    } catch (error) {
      console.error('Error deleting tree image:', error);
      setMessage({ kind: 'error', text: t('Bild konnte nicht gelöscht werden.') });
    }
  };

  const activeImage = selectedImageId
    ? uploadedImages.find((image) => image.id === selectedImageId) ?? null
    : null;
  const activeIndex = activeImage ? uploadedImages.findIndex((image) => image.id === activeImage.id) : -1;
  const canGoPrev = activeIndex > 0;
  const canGoNext = activeIndex >= 0 && activeIndex < uploadedImages.length - 1;

  return (
    <section className="mt-4">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <h2 className="h5 mb-0">{t('Baumbilder')}</h2>
        <span className="badge bg-light text-dark">{uploadedImages.length}</span>
      </div>
      <p className="text-muted small mb-3">
        {t('Laden Sie aussagekraeftige Bilder hoch, um den Zustand des Baumes zu dokumentieren.')}
      </p>
      <div className="border rounded-3 p-3 bg-light mb-4" data-tour="image-upload">
        <div className="form-label" id="tree-image-upload-label">{t('Neues Bild hochladen')}</div>
        {/* Native Dateiauswahl versteckt; bedient wird über die großen Knöpfe (Labels) darunter. */}
        <input
          ref={fileInputRef}
          type="file"
          className="visually-hidden"
          id="tree-image-upload"
          aria-labelledby="tree-image-upload-label"
          accept="image/*"
          onChange={handleFileChange}
          disabled={isUploading}
        />
        <input
          ref={cameraInputRef}
          type="file"
          className="visually-hidden"
          id="tree-image-camera"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          disabled={isUploading}
        />
        {previewUrl && (
          <div className="mt-3">
            <div className="ratio ratio-16x9 rounded border overflow-hidden">
              <img src={previewUrl} alt={t('Bildvorschau')} style={{ objectFit: 'cover' }} />
            </div>
            {preparedImage && (
              <div className="small text-muted mt-2">
                {t('Komprimiert von {from} KB auf {to} KB.', {
                  from: Math.round(preparedImage.originalSizeBytes / 1024),
                  to: Math.round(preparedImage.sizeBytes / 1024),
                })}
              </div>
            )}
            <div className="d-flex gap-2 mt-2">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={resetSelection}
                disabled={isUploading}
              >
                {t('Auswahl entfernen')}
              </button>
              <button
                type="button"
                className="btn btn-success btn-sm"
                data-tour="image-upload-submit"
                onClick={handleUpload}
                disabled={isUploading || !preparedImage}
              >
                {isUploading ? t('Wird hochgeladen...') : t('Jetzt hochladen')}
              </button>
            </div>
          </div>
        )}
        {!previewUrl && (
          <div className="tree-image-picker">
            <label htmlFor="tree-image-camera" className={`btn btn-success d-md-none${isUploading ? ' disabled' : ''}`}>
              {t('Foto aufnehmen')}
            </label>
            <label htmlFor="tree-image-upload" className={`btn btn-outline-secondary${isUploading ? ' disabled' : ''}`}>
              {t('Bild aus Dateien wählen')}
            </label>
          </div>
        )}
        {message && (
          <div
            className={`alert mt-3 mb-0 ${message.kind === 'error' ? 'alert-danger' : 'alert-success'}`}
            role="alert"
          >
            {message.text}
          </div>
        )}
      </div>
      <div data-tour="image-gallery" data-tour-count={uploadedImages.length}>
        <div className="d-flex justify-content-between align-items-center mb-2">
          <h3 className="h6 mb-0">{t('Hochgeladene Bilder')}</h3>
          {isLoadingImages && <span className="text-muted small">{t('Wird geladen...')}</span>}
        </div>
        {uploadedImages.length === 0 && !isLoadingImages && (
          <p className="text-muted small mb-0">{t('Noch keine Bilder vorhanden.')}</p>
        )}
        {uploadedImages.length > 0 && (
          <div className="p-3 border rounded-4 bg-white shadow-sm">
            <div className="ratio ratio-4x3 rounded-4 overflow-hidden position-relative bg-secondary bg-opacity-10 mb-2">
              {activeImage ? (
                <TreeImageView key={activeImage.id} image={activeImage} alt={t('Ausgewähltes Baumbild')} />
              ) : (
                <div className="d-flex align-items-center justify-content-center h-100 text-muted small">{t('Bild wird geladen...')}</div>
              )}
              {activeImage && (
                <div
                  className="tree-gallery__overlay"
                >
                  <div className="text-white small fw-semibold">
                    {t('Bild {current} von {total}', { current: activeIndex + 1, total: uploadedImages.length })}
                  </div>
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={() => setSelectedImageId(canGoPrev ? uploadedImages[activeIndex - 1].id : activeImage.id)}
                      disabled={!canGoPrev}
                      aria-label={t('Zurück')}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={() => setSelectedImageId(canGoNext ? uploadedImages[activeIndex + 1].id : activeImage.id)}
                      disabled={!canGoNext}
                      aria-label={t('Weiter')}
                    >
                      ›
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setImagePendingDelete(activeImage)}
                      disabled={isLoadingImages || !activeImage.canDelete}
                    >
                      {t('Löschen')}
                    </button>
                  </div>
                </div>
              )}
            </div>
            {uploadedImages.length > 1 && (
              <>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="text-muted small">{t('Weitere Bilder anklicken, um sie anzusehen')}</span>
                  <span className="badge bg-light text-dark">{uploadedImages.length}</span>
                </div>
                <div className="d-flex gap-2 overflow-auto pb-1">
                  {uploadedImages.map((image) => {
                    const isActive = image.id === activeImage?.id;
                    return (
                      <button
                        type="button"
                        key={image.id}
                        onClick={() => setSelectedImageId(image.id)}
                        className={`p-1 rounded-3 border ${isActive ? 'border-primary shadow-sm' : 'border-0'} bg-transparent`}
                        style={{ minWidth: '104px', maxWidth: '128px' }}
                        aria-label={t('Baumbild auswählen')}
                      >
                        <div className={`ratio ratio-4x3 rounded-2 overflow-hidden ${isActive ? 'bg-primary bg-opacity-10' : 'bg-light'}`}>
                          <TreeImageView image={image} alt={t('Vorschau Baumbild')} lazy />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {imagePendingDelete && (
        <AppModal title={t('Bild löschen')} onClose={() => setImagePendingDelete(null)}>
          <p className="mb-3">{t('Dieses Bild wirklich löschen?')}</p>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                const target = imagePendingDelete;
                setImagePendingDelete(null);
                if (target) {
                  void handleDelete(target);
                }
              }}
            >
              {t('Ja, löschen')}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              onClick={() => setImagePendingDelete(null)}
            >
              {t('Abbrechen')}
            </button>
          </div>
        </AppModal>
      )}
    </section>
  );
};

export default TreeImageUploader;
