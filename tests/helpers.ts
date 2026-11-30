import type { Params } from '../src/sim';

export const BASE: Params = {
  buses: 8,
  stops: 16,
  loopKm: 12,
  speedKmh: 25,
  demand: 1200,
  rush: null,
  boardTime: 3,
  alightTime: 1.5,
  doorTime: 8,
  capacity: 70,
  variability: 0.1,
  lights: 4,
  lightCycle: 80,
  holdThreshold: 0.8,
  maxHold: 120,
  controlEvery: 2,
  slack: 0.1,
  lateThreshold: 1.3,
  boardLimit: 4,
  delay: null,
  seed: 1964,
};

/** No randomness in the running times, so only the riders disturb the line. */
export const CLOCKWORK: Params = { ...BASE, variability: 0, lights: 0 };

export const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
