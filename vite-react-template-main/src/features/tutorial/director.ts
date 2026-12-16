/**
 * "Regisseur" der Tour: bedient die echte Oberfläche wie ein Mensch.
 *
 * Ein sichtbarer Finger gleitet zum Element, tippt es an und schreibt Buchstabe für Buchstabe in die
 * Felder. Werte werden über die nativen Setter gesetzt und mit input/change-Events gemeldet, damit
 * React den neuen Zustand übernimmt. Bei "Bewegung reduzieren" entfallen Gleiten und Tippen,
 * die Werte erscheinen sofort.
 */

export type Point = { x: number; y: number };

export type DirectorCallbacks = {
  /** Fingerposition (Viewport-Koordinaten) oder null zum Ausblenden. */
  onPointer: (point: Point | null) => void;
  /** Kurzer "Tipp"-Impuls an der aktuellen Position. */
  onPress: () => void;
  /** Element, das während einer Aktion hervorgehoben wird. */
  onFocusElement: (element: Element | null) => void;
};

export class TutorialAbortedError extends Error {
  constructor() {
    super('Tutorial aborted');
    this.name = 'TutorialAbortedError';
  }
}

export class TutorialStepError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TutorialStepError';
  }
}

export type ElementQuery = string | (() => Element | null | undefined);

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const isVisible = (element: Element | null | undefined): element is HTMLElement => {
  if (!element || !(element instanceof HTMLElement)) {
    return false;
  }
  if (element.getClientRects().length === 0) {
    return false;
  }
  const style = window.getComputedStyle(element);
  return style.visibility !== 'hidden' && style.display !== 'none';
};

/** Erstes sichtbares Element zu einem Selektor (Listen gibt es z. B. mobil und Desktop doppelt). */
export const findVisible = (selector: string, root: ParentNode = document): HTMLElement | null => {
  const candidates = Array.from(root.querySelectorAll(selector));
  return (candidates.find((candidate) => isVisible(candidate)) as HTMLElement | undefined) ?? null;
};

const resolveQuery = (query: ElementQuery): Element | null => {
  if (typeof query === 'string') {
    return findVisible(query);
  }
  const result = query();
  return isVisible(result) ? result : null;
};

const POINTER_TRAVEL_MS = 650;

export class TutorialDirector {
  private aborted = false;
  private pointer: Point | null = null;
  readonly reducedMotion: boolean;

  constructor(private readonly callbacks: DirectorCallbacks, reducedMotion = prefersReducedMotion()) {
    this.reducedMotion = reducedMotion;
  }

  abort() {
    this.aborted = true;
    this.callbacks.onPointer(null);
    this.callbacks.onFocusElement(null);
  }

  get isAborted() {
    return this.aborted;
  }

  private check() {
    if (this.aborted) {
      throw new TutorialAbortedError();
    }
  }

  async sleep(ms: number) {
    this.check();
    await new Promise((resolve) => window.setTimeout(resolve, ms));
    this.check();
  }

  /** Kurze Pause zum Mitlesen; bei reduzierter Bewegung deutlich kürzer. */
  async beat(ms = 450) {
    await this.sleep(this.reducedMotion ? Math.min(ms, 120) : ms);
  }

  async waitFor(query: ElementQuery, { timeout = 12000, label }: { timeout?: number; label?: string } = {}) {
    const startedAt = Date.now();
    for (;;) {
      this.check();
      const element = resolveQuery(query);
      if (element) {
        return element as HTMLElement;
      }
      if (Date.now() - startedAt > timeout) {
        throw new TutorialStepError(`Element nicht gefunden: ${label ?? String(query)}`);
      }
      await new Promise((resolve) => window.setTimeout(resolve, 80));
    }
  }

  /** Wartet, bis eine Bedingung erfüllt ist (z. B. Ladevorgang beendet). */
  async waitUntil(condition: () => boolean, { timeout = 15000, label }: { timeout?: number; label?: string } = {}) {
    const startedAt = Date.now();
    for (;;) {
      this.check();
      if (condition()) {
        return;
      }
      if (Date.now() - startedAt > timeout) {
        throw new TutorialStepError(`Zeitüberschreitung: ${label ?? 'Bedingung'}`);
      }
      await new Promise((resolve) => window.setTimeout(resolve, 100));
    }
  }

  async reveal(element: Element) {
    this.check();
    const rect = element.getBoundingClientRect();
    const behavior: ScrollBehavior = this.reducedMotion ? 'auto' : 'smooth';
    if (window.innerWidth < 640) {
      // Handy: Das Hinweisfenster liegt unten im Daumenbereich. Ziele daher in die obere Bildschirmhälfte holen,
      // damit Finger, Spotlight und Ziel nicht unter dem Hinweis verschwinden.
      const topMargin = 72;
      const lowerLimit = window.innerHeight * 0.55;
      const outOfView = rect.top < topMargin - 8 || (rect.bottom > lowerLimit && rect.top > topMargin + 8);
      if (outOfView && element instanceof HTMLElement) {
        const previous = element.style.scrollMarginTop;
        element.style.scrollMarginTop = `${topMargin}px`;
        element.scrollIntoView({ block: 'start', inline: 'nearest', behavior });
        await this.sleep(this.reducedMotion ? 60 : 420);
        element.style.scrollMarginTop = previous;
      }
    } else {
      const margin = 96;
      const outOfView = rect.top < margin || rect.bottom > window.innerHeight - margin;
      if (outOfView) {
        element.scrollIntoView({ block: 'center', inline: 'nearest', behavior });
        await this.sleep(this.reducedMotion ? 60 : 420);
      }
    }
    // Nie seitlich verschieben: Auf schmalen Displays würde sonst die ganze Seite samt Tour verrutschen.
    if (window.scrollX !== 0) {
      window.scrollTo({ left: 0, top: window.scrollY });
    }
    this.callbacks.onFocusElement(element);
  }

  async movePointerTo(element: Element) {
    await this.reveal(element);
    const rect = element.getBoundingClientRect();
    // Nicht exakt mittig: Menschen tippen eher etwas links der Mitte, das wirkt natürlicher.
    const target = {
      x: rect.left + Math.min(rect.width / 2, Math.max(18, rect.width * 0.42)),
      y: rect.top + rect.height / 2,
    };
    this.pointer = target;
    this.callbacks.onPointer(target);
    await this.sleep(this.reducedMotion ? 30 : POINTER_TRAVEL_MS);
  }

  hidePointer() {
    this.pointer = null;
    this.callbacks.onPointer(null);
  }

  async tap(query: ElementQuery, label?: string) {
    const element = await this.waitFor(query, { label });
    await this.movePointerTo(element);
    this.callbacks.onPress();
    await this.sleep(this.reducedMotion ? 20 : 160);
    if (element instanceof HTMLButtonElement && element.disabled) {
      await this.waitUntil(() => !element.disabled, { label: `${label ?? 'Button'} aktiv` });
    }
    element.click();
    await this.beat(260);
    return element;
  }

  private setNativeValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
    const prototype = Object.getPrototypeOf(element) as object;
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
    if (setter) {
      setter.call(element, value);
    } else {
      element.value = value;
    }
    element.dispatchEvent(new Event('input', { bubbles: true }));
    if (element instanceof HTMLSelectElement) {
      element.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  /** Feld leeren und Text sichtbar eintippen. */
  async type(query: ElementQuery, text: string, { speed = 34, label }: { speed?: number; label?: string } = {}) {
    const element = (await this.waitFor(query, { label })) as HTMLInputElement | HTMLTextAreaElement;
    await this.movePointerTo(element);
    this.callbacks.onPress();
    element.focus({ preventScroll: true });
    this.setNativeValue(element, '');

    if (this.reducedMotion) {
      this.setNativeValue(element, text);
      await this.sleep(60);
      return element;
    }

    // Lange Texte schneller tippen, damit niemand ungeduldig wird.
    const delay = text.length > 60 ? Math.max(10, speed / 2.5) : speed;
    for (let index = 1; index <= text.length; index += 1) {
      this.setNativeValue(element, text.slice(0, index));
      // Ein Hauch Unregelmäßigkeit wirkt menschlicher; Leerzeichen etwas länger.
      const jitter = ((index * 37) % 11) - 5;
      await this.sleep(Math.max(8, delay + jitter + (text[index - 1] === ' ' ? 30 : 0)));
    }
    await this.beat(180);
    return element;
  }

  async select(query: ElementQuery, value: string, label?: string) {
    const element = (await this.waitFor(query, { label })) as HTMLSelectElement;
    await this.movePointerTo(element);
    this.callbacks.onPress();
    await this.sleep(this.reducedMotion ? 20 : 220);
    this.setNativeValue(element, value);
    await this.beat(320);
    return element;
  }

  /** Checkbox/Schalter in den gewünschten Zustand bringen. */
  async setChecked(query: ElementQuery, checked: boolean, label?: string) {
    const element = (await this.waitFor(query, { label })) as HTMLInputElement;
    if (element.checked !== checked) {
      await this.tap(() => element, label);
    } else {
      await this.movePointerTo(element);
    }
    return element;
  }

  async attachFile(query: ElementQuery, file: File, label?: string) {
    const element = (await this.waitFor(query, { label })) as HTMLInputElement;
    // Versteckte Dateifelder werden über ein sichtbares Label (Knopf) bedient: dorthin zeigen.
    const visibleLabel = Array.from(element.labels ?? []).find(
      (candidate) => isVisible(candidate) && candidate.getBoundingClientRect().width > 8,
    );
    await this.movePointerTo(visibleLabel ?? element);
    this.callbacks.onPress();
    const transfer = new DataTransfer();
    transfer.items.add(file);
    element.files = transfer.files;
    element.dispatchEvent(new Event('change', { bubbles: true }));
    await this.beat(300);
    return element;
  }

  /** Spotlight auf ein Element lenken, ohne es zu bedienen. */
  async point(query: ElementQuery, label?: string) {
    const element = await this.waitFor(query, { label });
    await this.movePointerTo(element);
    return element;
  }

  get pointerPosition() {
    return this.pointer;
  }
}
