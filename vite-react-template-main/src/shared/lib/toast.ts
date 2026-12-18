/**
 * Ein einziger Hinweis-Mechanismus für die ganze App: kurze Bestätigungen unten über der Navigation,
 * optional mit einer Aktion ("Kontrolle starten").
 */
export type ToastKind = 'success' | 'error';

export type ToastAction = { label: string; to: string };

export type ToastMessage = {
  id: number;
  kind: ToastKind;
  text: string;
  action?: ToastAction;
};

type Listener = (toast: ToastMessage | null) => void;

const listeners = new Set<Listener>();
let current: ToastMessage | null = null;

export const showToast = (text: string, options: { kind?: ToastKind; action?: ToastAction } = {}) => {
  current = { id: Date.now() + Math.random(), kind: options.kind ?? 'success', text, action: options.action };
  listeners.forEach((listener) => listener(current));
};

export const dismissToast = () => {
  current = null;
  listeners.forEach((listener) => listener(null));
};

export const subscribeToast = (listener: Listener) => {
  listeners.add(listener);
  listener(current);
  return () => {
    listeners.delete(listener);
  };
};
