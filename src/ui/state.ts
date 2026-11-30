import { type Params, type Strategy, STRATEGIES } from '../sim';

export interface AppState {
  strategies: [Strategy, Strategy, Strategy];
  buses: number;
  stops: number;
  loopKm: number;
  speedKmh: number;
  /** Riders per hour over the whole line. */
  demand: number;
  rush: { on: boolean; factor: number; at: number; width: number };
  boardTime: number;
  capacity: number;
  variability: number;
  lights: number;
  lightCycle: number;
  holdThreshold: number;
  maxHold: number;
  controlEvery: number;
  slack: number;
  lateThreshold: number;
  boardLimit: number;
  /** One bus, numbered from 1, standing still for `amount` seconds from minute `at`. */
  delay: { on: boolean; at: number; bus: number; amount: number };
  /** Hours of service to simulate. */
  hours: number;
  /** Simulated seconds per second on screen. */
  speed: number;
  seed: number;
  sweepRuns: number;
  sweepStrategy: 'headway' | 'twoway';
}

export const SPEEDS = [30, 60, 120, 240, 480, 960] as const;
export const HOURS = [1, 2, 3, 4, 6] as const;
export const CONTROL_EVERY = [1, 2, 4, 8] as const;
export const SWEEP_RUNS = [2, 4, 8] as const;

/** Seconds per alighting rider and per stop made; fixed, to keep the panel readable. */
export const ALIGHT_TIME = 1.5;
export const DOOR_TIME = 8;

export const LIMITS = {
  buses: [2, 20],
  stops: [4, 30],
  loopKm: [4, 30],
  speedKmh: [12, 40],
  demand: [0, 3000],
  rushFactor: [1.25, 3],
  rushWidth: [5, 30],
  boardTime: [1, 6],
  capacity: [20, 150],
  variability: [0, 0.4],
  lights: [0, 12],
  lightCycle: [40, 120],
  holdThreshold: [0.4, 1.4],
  maxHold: [15, 300],
  slack: [0, 0.3],
  lateThreshold: [1.1, 2],
  boardLimit: [0, 10],
  delayAmount: [30, 600],
} as const;

export const DEFAULT_STATE: AppState = {
  strategies: ['none', 'headway', 'limit'],
  buses: 8,
  stops: 16,
  loopKm: 12,
  speedKmh: 25,
  demand: 1200,
  rush: { on: false, factor: 2, at: 45, width: 12 },
  boardTime: 3,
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
  delay: { on: false, at: 10, bus: 3, amount: 120 },
  hours: 2,
  speed: 120,
  // The year of Newell and Potts's paper on buses pairing up.
  seed: 1964,
  sweepRuns: 4,
  sweepStrategy: 'headway',
};

export function cloneState(state: AppState): AppState {
  return {
    ...state,
    strategies: [...state.strategies] as AppState['strategies'],
    rush: { ...state.rush },
    delay: { ...state.delay },
  };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function nearest(stops: readonly number[], value: number): number {
  return stops.reduce((best, x) => (Math.abs(x - value) < Math.abs(best - value) ? x : best));
}

const trim = (value: number) => String(Number(value.toPrecision(6)));

export function encodeState(state: AppState): string {
  const params = new URLSearchParams({
    run: state.strategies.join('-'),
    buses: String(state.buses),
    stops: String(state.stops),
    km: trim(state.loopKm),
    kmh: trim(state.speedKmh),
    riders: String(state.demand),
    rush: state.rush.on ? '1' : '0',
    rx: trim(state.rush.factor),
    rt: String(state.rush.at),
    rw: String(state.rush.width),
    board: trim(state.boardTime),
    cap: String(state.capacity),
    cv: trim(state.variability),
    lights: String(state.lights),
    cycle: String(state.lightCycle),
    hold: trim(state.holdThreshold),
    max: String(state.maxHold),
    every: String(state.controlEvery),
    slack: trim(state.slack),
    late: trim(state.lateThreshold),
    limit: String(state.boardLimit),
    delay: state.delay.on ? '1' : '0',
    dt: trim(state.delay.at),
    db: String(state.delay.bus),
    ds: String(state.delay.amount),
    hours: String(state.hours),
    speed: String(state.speed),
    seed: String(state.seed),
    runs: String(state.sweepRuns),
    sweep: state.sweepStrategy,
  });
  return params.toString();
}

export function decodeState(query: string): AppState {
  const params = new URLSearchParams(query);
  const d = DEFAULT_STATE;
  const state = cloneState(d);

  const number = (key: string, fallback: number, [min, max]: readonly [number, number]) => {
    const raw = params.get(key);
    if (raw === null || raw.trim() === '') return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? clamp(value, min, max) : fallback;
  };
  const whole = (key: string, fallback: number, range: readonly [number, number]) =>
    Math.round(number(key, fallback, range));
  const flag = (key: string, fallback: boolean) =>
    params.get(key) === null ? fallback : params.get(key) === '1';

  (params.get('run') ?? '').split('-').forEach((raw, i) => {
    if (i < 3 && (STRATEGIES as string[]).includes(raw)) state.strategies[i] = raw as Strategy;
  });
  state.buses = whole('buses', d.buses, LIMITS.buses);
  state.stops = whole('stops', d.stops, LIMITS.stops);
  state.loopKm = number('km', d.loopKm, LIMITS.loopKm);
  state.speedKmh = number('kmh', d.speedKmh, LIMITS.speedKmh);
  state.demand = whole('riders', d.demand, LIMITS.demand);
  state.hours = nearest(HOURS, number('hours', d.hours, [1, 6]));
  state.rush = {
    on: flag('rush', d.rush.on),
    factor: number('rx', d.rush.factor, LIMITS.rushFactor),
    at: whole('rt', d.rush.at, [0, state.hours * 60]),
    width: whole('rw', d.rush.width, LIMITS.rushWidth),
  };
  state.boardTime = number('board', d.boardTime, LIMITS.boardTime);
  state.capacity = whole('cap', d.capacity, LIMITS.capacity);
  state.variability = number('cv', d.variability, LIMITS.variability);
  state.lights = Math.min(state.stops, whole('lights', d.lights, LIMITS.lights));
  state.lightCycle = whole('cycle', d.lightCycle, LIMITS.lightCycle);
  state.holdThreshold = number('hold', d.holdThreshold, LIMITS.holdThreshold);
  state.maxHold = whole('max', d.maxHold, LIMITS.maxHold);
  state.controlEvery = nearest(CONTROL_EVERY, number('every', d.controlEvery, [1, 8]));
  state.slack = number('slack', d.slack, LIMITS.slack);
  state.lateThreshold = number('late', d.lateThreshold, LIMITS.lateThreshold);
  state.boardLimit = whole('limit', d.boardLimit, LIMITS.boardLimit);
  state.delay = {
    on: flag('delay', d.delay.on),
    at: number('dt', d.delay.at, [0, state.hours * 60]),
    bus: whole('db', d.delay.bus, [1, state.buses]),
    amount: whole('ds', d.delay.amount, LIMITS.delayAmount),
  };
  state.speed = nearest(SPEEDS, number('speed', d.speed, [SPEEDS[0], SPEEDS[SPEEDS.length - 1]]));
  state.seed = whole('seed', d.seed, [0, 999999]);
  state.sweepRuns = nearest(SWEEP_RUNS, number('runs', d.sweepRuns, [2, 8]));
  state.sweepStrategy = params.get('sweep') === 'twoway' ? 'twoway' : 'headway';
  return state;
}

/** Settings that depend on others are pulled back into range after any change. */
export function normalise(state: AppState): void {
  state.lights = Math.min(state.lights, state.stops);
  state.delay.bus = Math.min(state.delay.bus, state.buses);
  state.delay.at = Math.min(state.delay.at, state.hours * 60);
  state.rush.at = Math.min(state.rush.at, state.hours * 60);
}

/** The parameters every lane shares. */
export function paramsOf(state: AppState): Params {
  return {
    buses: state.buses,
    stops: state.stops,
    loopKm: state.loopKm,
    speedKmh: state.speedKmh,
    demand: state.demand,
    rush: state.rush.on
      ? { factor: state.rush.factor, at: state.rush.at * 60, width: state.rush.width * 60 }
      : null,
    boardTime: state.boardTime,
    alightTime: ALIGHT_TIME,
    doorTime: DOOR_TIME,
    capacity: state.capacity,
    variability: state.variability,
    lights: state.lights,
    lightCycle: state.lightCycle,
    holdThreshold: state.holdThreshold,
    maxHold: state.maxHold,
    controlEvery: state.controlEvery,
    slack: state.slack,
    lateThreshold: state.lateThreshold,
    boardLimit: state.boardLimit,
    delay: state.delay.on
      ? { at: state.delay.at * 60, bus: state.delay.bus - 1, amount: state.delay.amount }
      : null,
    seed: state.seed,
  };
}

export const STRATEGY_NAMES: Record<Strategy, string> = {
  none: 'No control',
  headway: 'Hold to a headway',
  twoway: 'Hold for the bus behind',
  timetable: 'Hold to a timetable',
  limit: 'Boarding limits',
};

/** How a lane is referred to in the middle of a sentence. */
export const STRATEGY_PHRASES: Record<Strategy, string> = {
  none: 'with no control',
  headway: 'holding to a headway',
  twoway: 'holding for the bus behind',
  timetable: 'holding to a timetable',
  limit: 'with boarding limits',
};

export const PRESETS: Record<string, (state: AppState) => void> = {
  default: () => {},
  late: (state) => {
    state.variability = 0;
    state.lights = 0;
    state.demand = 500;
    state.delay = { on: true, at: 10, bus: 3, amount: 120 };
    state.hours = 1;
    state.speed = 60;
  },
  rush: (state) => {
    state.demand = 700;
    state.rush = { on: true, factor: 2.5, at: 45, width: 12 };
  },
  holds: (state) => {
    state.strategies = ['headway', 'twoway', 'timetable'];
    state.hours = 4;
    state.speed = 240;
  },
  overdone: (state) => {
    state.strategies = ['none', 'headway', 'timetable'];
    state.demand = 300;
    state.holdThreshold = 1.4;
    state.slack = 0.3;
    state.controlEvery = 1;
  },
  small: (state) => {
    state.capacity = 30;
    state.strategies = ['none', 'headway', 'limit'];
  },
  lights: (state) => {
    state.variability = 0;
    state.lights = 8;
    state.demand = 600;
  },
  long: (state) => {
    state.hours = 6;
    state.speed = 480;
  },
};
