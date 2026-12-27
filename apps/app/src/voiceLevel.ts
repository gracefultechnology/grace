// spec/app/setup.md, "Inside a step, Grace follows the voice onboarding script"
export const barWeights = [0.6, 0.9, 1, 0.85, 0.55] as const;
const resting: readonly number[] = barWeights.map(() => 2.5);
let heights = resting;
let step = 0;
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
    step += 1;
    heights = barWeights.map((weight, index) => {
      const wave = 0.75 + 0.25 * (1 + Math.sin(step * 0.9 + index * 1.3));
      return Math.min(20, 2.5 + level * weight * 17.5 * wave);
    });
    notify();
  },
  rest: () => {
    heights = resting;
    notify();
  },
};
