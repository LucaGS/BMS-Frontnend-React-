import { afterEach, describe, expect, it } from 'vitest';
import { en } from '@/shared/i18n/en';
import { CHAPTERS, getResumeStepIndex, TUTORIAL_STEPS } from '../tutorialSteps';
import {
  beginTutorial,
  finishTutorial,
  getTutorialState,
  openTutorialWelcome,
  recordTutorialData,
  resetTutorial,
  TUTORIAL_STORAGE_KEY,
} from '../tutorialStore';
import { getExampleData } from '../exampleData';

describe('tutorial', () => {
  afterEach(() => resetTutorial());

  it('has English texts for every step and chapter', () => {
    const keys = [
      ...TUTORIAL_STEPS.flatMap((step) => [step.title, step.body, step.working].filter(Boolean) as string[]),
      ...CHAPTERS.map((chapter) => chapter.label),
    ];
    expect(keys.filter((key) => !(key in en))).toEqual([]);
  });

  it('keeps step ids unique and covers every chapter in order', () => {
    const ids = TUTORIAL_STEPS.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
    const chapterOrder = [...new Set(TUTORIAL_STEPS.map((step) => step.chapter))];
    expect(chapterOrder).toEqual(CHAPTERS.map((chapter) => chapter.id));
  });

  it('marks all example data as example in both languages', () => {
    expect(getExampleData('de').greenAreaName).toMatch(/Beispiel/);
    expect(getExampleData('en').greenAreaName).toMatch(/Example/);
    expect(getExampleData('de').measureName).toMatch(/Beispiel/);
    expect(getExampleData('en').measureName).toMatch(/example/);
  });

  it('persists progress and resumes at the first unfinished chapter', () => {
    openTutorialWelcome();
    expect(getTutorialState().phase).toBe('welcome');
    beginTutorial();
    recordTutorialData({ greenAreaId: 4, greenAreaName: 'Beispiel' });
    expect(JSON.parse(localStorage.getItem(TUTORIAL_STORAGE_KEY) ?? '{}').created.greenAreaId).toBe(4);

    const resumeIndex = getResumeStepIndex(getTutorialState().created);
    expect(TUTORIAL_STEPS[resumeIndex].chapter).toBe('tree');

    finishTutorial(false);
    expect(getTutorialState().phase).toBe('finale');
    resetTutorial();
    expect(localStorage.getItem(TUTORIAL_STORAGE_KEY)).toBeNull();
  });
});
