import { useSyncExternalStore } from 'react';
import {
  getTutorialDataVersion,
  getTutorialState,
  subscribeTutorial,
  subscribeTutorialDataVersion,
} from './tutorialStore';

export const useTutorialState = () => useSyncExternalStore(subscribeTutorial, getTutorialState, getTutorialState);

export const useTutorialDataVersion = () =>
  useSyncExternalStore(subscribeTutorialDataVersion, getTutorialDataVersion, getTutorialDataVersion);
