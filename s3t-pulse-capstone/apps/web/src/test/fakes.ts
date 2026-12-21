import { vi } from 'vitest';

// jsdom has no <dialog> methods and no IntersectionObserver.
export function polyfillDialog() {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

export class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly targets: Element[] = [];
  readonly callback: IntersectionObserverCallback;
  readonly options?: IntersectionObserverInit;
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
    FakeIntersectionObserver.instances.push(this);
  }
  observe(target: Element) {
    this.targets.push(target);
  }
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
  /** Reports every observed target as (not) intersecting. */
  fire(isIntersecting: boolean) {
    this.callback(
      this.targets.map((target) => ({ target, isIntersecting }) as IntersectionObserverEntry),
      this as unknown as IntersectionObserver
    );
  }
}

/** Captures `subscribePulse(event, handler)` calls of the realtime module. */
export function createPulseFake() {
  const handlers = new Map<string, (data: unknown) => void>();
  const unsubscribe = vi.fn();
  const subscribePulse = vi.fn((event: string, handler: (data: unknown) => void) => {
    handlers.set(event, handler);
    return () => {
      unsubscribe(event);
      handlers.delete(event);
    };
  });
  const emit = (event: string, data: unknown) => handlers.get(event)?.(data);
  return { subscribePulse, unsubscribe, emit, handlers };
}
