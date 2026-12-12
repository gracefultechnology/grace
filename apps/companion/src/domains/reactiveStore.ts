// spec/companion/index.md, "Story: Send photos, stations and shows to Margaret"; spec/companion/servicesHub.md, "Story: OK what Margaret asked for from my phone, and see only what really happened"
export interface ReactiveStore<T> {
  /** @throws {never} */
  readonly get: () => T;
  /** @throws {never} */
  readonly set: (next: T) => void;
  /** @throws {never} */
  readonly update: (fn: (current: T) => T) => T;
  /** @throws {never} */
  readonly subscribe: (listener: () => void) => () => void;
}

/** @throws {never} */
export function createReactiveStore<T>(initial: T): ReactiveStore<T> {
  let current = initial;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    get: () => current,
    set: (next) => {
      if (Object.is(current, next)) return;
      current = next;
      emit();
    },
    update: (fn) => {
      const next = fn(current);
      if (!Object.is(current, next)) {
        current = next;
        emit();
      }
      return current;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
