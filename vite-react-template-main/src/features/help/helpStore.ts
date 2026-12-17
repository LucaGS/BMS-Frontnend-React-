import { useSyncExternalStore } from 'react';

/**
 * Offen/zu des Hilfe-Chats. Als kleiner Store, damit z. B. der Abschluss einer Anleitung den Chat
 * wieder öffnen kann, ohne Teil desselben Komponentenbaums zu sein.
 */
let open = false;
const listeners = new Set<() => void>();

const set = (value: boolean) => {
  if (open === value) {
    return;
  }
  open = value;
  listeners.forEach((listener) => listener());
};

export const openHelpChat = () => set(true);
export const closeHelpChat = () => set(false);
export const isHelpChatOpen = () => open;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useHelpChatOpen = () => useSyncExternalStore(subscribe, isHelpChatOpen, isHelpChatOpen);
