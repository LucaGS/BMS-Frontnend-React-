import { useSyncExternalStore } from 'react';
import { getSettings, subscribeSettings, updateSettings, type AppSettings } from './settingsStore';

export const useSettings = (): [AppSettings, (patch: Partial<AppSettings>) => void] => {
  const settings = useSyncExternalStore(subscribeSettings, getSettings, getSettings);
  return [settings, updateSettings];
};
