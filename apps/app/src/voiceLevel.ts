// spec/app/setup.md, "Inside a step, Grace follows the voice onboarding script"
export const barWeights = [0.6, 0.9, 1, 0.85, 0.55] as const;
const resting: readonly number[] = barWeights.map(() => 2.5);
let heights = resting;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

export const voiceLevel = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get: () => heights,
  heard: (level: number) => {
    heights = barWeights.map((weight) => Math.min(20, 2.5 + level * weight * 17.5 * (0.75 + Math.random() * 0.5)));
    notify();
  },
  rest: () => {
    heights = resting;
    notify();
  },
};
