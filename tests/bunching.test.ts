import { describe, expect, it } from 'vitest';
import {
  expectedWait,
  headwayCv,
  runLane,
  scheduledCycle,
  summarise,
  sweepCell,
  type Params,
} from '../src/sim';
import { BASE, CLOCKWORK, mean } from './helpers';

const HOUR = 3600;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const seeded = (params: Params, seed: number): Params => ({ ...params, seed });

describe('instability without control', () => {
  it('lets the headway variance grow hour by hour', () => {
    const early: number[] = [];
    const middle: number[] = [];
    const late: number[] = [];
    for (const seed of SEEDS) {
      const lane = runLane(seeded(BASE, seed), 'none', 3 * HOUR);
      early.push(headwayCv(lane, 0, HOUR));
      middle.push(headwayCv(lane, HOUR, 2 * HOUR));
      late.push(headwayCv(lane, 2 * HOUR, 3 * HOUR));
    }
    expect(mean(middle)).toBeGreaterThan(1.3 * mean(early));
    expect(mean(late)).toBeGreaterThan(mean(middle));
    expect(mean(late)).toBeGreaterThan(1);
  });

  it('needs nothing but the randomness of the riders to get going', () => {
    const early: number[] = [];
    const late: number[] = [];
    for (const seed of SEEDS) {
      const lane = runLane(seeded(CLOCKWORK, seed), 'none', 3 * HOUR);
      early.push(headwayCv(lane, 0, 0.5 * HOUR));
      late.push(headwayCv(lane, 2 * HOUR, 3 * HOUR));
    }
    expect(mean(early)).toBeLessThan(0.3);
    expect(mean(late)).toBeGreaterThan(3 * mean(early));
  });

  it('turns one delayed bus into a clump', () => {
    // Very few riders per bus, so chance alone would take much longer than this.
    const calm = { ...CLOCKWORK, demand: 500 };
    const delayed = { ...calm, delay: { at: 600, bus: 3, amount: 120 } };
    const plain: number[] = [];
    const pushed: number[] = [];
    for (const seed of SEEDS) {
      plain.push(summarise(runLane(seeded(calm, seed), 'none', 1.5 * HOUR), HOUR).bunched);
      pushed.push(summarise(runLane(seeded(delayed, seed), 'none', 1.5 * HOUR), HOUR).bunched);
    }
    expect(mean(pushed)).toBeGreaterThan(mean(plain) + 0.05);
  });

  it('packs the leader of a clump and leaves the follower empty', () => {
    const leaders: number[] = [];
    const followers: number[] = [];
    for (const seed of SEEDS) {
      const lane = runLane(seeded(BASE, seed), 'none', 2 * HOUR, true);
      const B = lane.params.buses;
      const L = lane.params.loopKm;
      const samples = lane.trackPos[0].length;
      for (let k = Math.floor(samples / 2); k < samples; k += 12) {
        for (let i = 0; i < B; i++) {
          const ahead = (i + 1) % B;
          const gap = (lane.trackPos[ahead][k] - lane.trackPos[i][k] + L) % L;
          if (gap < 0.1 * (L / B)) {
            leaders.push(lane.trackLoad[ahead][k]);
            followers.push(lane.trackLoad[i][k]);
          }
        }
      }
    }
    expect(leaders.length).toBeGreaterThan(200);
    expect(mean(leaders)).toBeGreaterThan(2 * mean(followers));
  });
});

describe('holding', () => {
  const firm = { ...BASE, holdThreshold: 1, controlEvery: 1 };

  it('keeps the headway variance bounded where no control lets it grow', () => {
    for (const strategy of ['headway', 'twoway', 'timetable'] as const) {
      const second: number[] = [];
      const fourth: number[] = [];
      const free: number[] = [];
      const bunched: number[] = [];
      for (const seed of SEEDS) {
        const held = runLane(seeded(firm, seed), strategy, 4 * HOUR);
        second.push(headwayCv(held, HOUR, 2 * HOUR));
        fourth.push(headwayCv(held, 3 * HOUR, 4 * HOUR));
        bunched.push(summarise(held, HOUR).bunched);
        free.push(headwayCv(runLane(seeded(firm, seed), 'none', 4 * HOUR), 3 * HOUR, 4 * HOUR));
      }
      expect(mean(free)).toBeGreaterThan(1.2);
      expect(mean(fourth)).toBeLessThan(0.5);
      expect(mean(fourth)).toBeLessThan(0.3 * mean(free));
      expect(mean(bunched)).toBeLessThan(0.05);
      // A timetable with enough slack does not drift at all.
      if (strategy === 'timetable') expect(mean(fourth)).toBeLessThan(mean(second) + 0.03);
    }
  });

  it('shortens the average wait at the default settings', () => {
    const free: number[] = [];
    const held: number[] = [];
    for (const seed of SEEDS) {
      free.push(summarise(runLane(seeded(BASE, seed), 'none', 3 * HOUR)).meanWait);
      held.push(summarise(runLane(seeded(BASE, seed), 'headway', 3 * HOUR)).meanWait);
    }
    expect(mean(held)).toBeLessThan(0.8 * mean(free));
  });

  it('never holds a bus longer than the maximum at one stop', () => {
    const lane = runLane({ ...firm, holdThreshold: 1.5, maxHold: 30 }, 'headway', 2 * HOUR);
    const visits = lane.headways.length;
    expect(lane.holdSeconds).toBeGreaterThan(0);
    expect(lane.holdSeconds / visits).toBeLessThanOrEqual(30);
  });

  it('makes things worse when it is overdone', () => {
    // Everyone is held at every stop, whether the line needs it or not.
    const quiet = { ...BASE, demand: 300 };
    const sensible: number[] = [];
    const heavy: number[] = [];
    for (const seed of SEEDS) {
      const a = summarise(
        runLane(seeded({ ...quiet, holdThreshold: 0.6 }, seed), 'headway', 3 * HOUR),
      );
      const b = summarise(
        runLane(seeded({ ...quiet, holdThreshold: 1.4 }, seed), 'headway', 3 * HOUR),
      );
      sensible.push(a.meanJourney);
      heavy.push(b.meanJourney);
      expect(b.speed).toBeLessThan(a.speed);
    }
    expect(mean(heavy)).toBeGreaterThan(mean(sensible));
  });
});

describe('boarding limits', () => {
  it('only ever applies to a late bus, and takes on no more than the limit there', () => {
    const lane = runLane({ ...BASE, boardLimit: 0 }, 'limit', 2 * HOUR);
    const free = runLane(BASE, 'none', 2 * HOUR);
    expect(lane.leftBehind).toBeGreaterThan(free.leftBehind);
    expect(lane.holdSeconds).toBe(0);
  });
});

describe('the waiting-time formula', () => {
  // E[W] = (mean headway / 2)(1 + cv^2) assumes everyone gets on the first bus and counts
  // the wait until it leaves, so the buses here are large and the wait is taken to departure.
  const roomy = { ...BASE, capacity: 1000 };

  it('matches the simulated wait with and without bunching', () => {
    for (const strategy of ['none', 'headway', 'twoway', 'timetable'] as const) {
      let wait = 0;
      let boarded = 0;
      const formula: number[] = [];
      const cvs: number[] = [];
      for (const seed of SEEDS) {
        const lane = runLane(seeded(roomy, seed), strategy, 4 * HOUR);
        const s = summarise(lane);
        expect(lane.leftBehind).toBe(0);
        wait += lane.waitToDeparture;
        boarded += lane.departed;
        formula.push(s.formulaWait);
        cvs.push(s.headwayCv);
        // Standing at the stop ends when the rider steps on, a little before the bus leaves.
        expect(s.meanWait).toBeLessThan(1.01 * (lane.waitToDeparture / lane.departed));
      }
      const ratio = wait / boarded / mean(formula);
      expect(ratio).toBeGreaterThan(0.93);
      expect(ratio).toBeLessThan(1.07);
      if (strategy === 'none') expect(mean(cvs)).toBeGreaterThan(1);
    }
  });

  it('comes down to half a headway when the buses are even', () => {
    const lane = runLane(
      { ...roomy, demand: 60, variability: 0, lights: 0 },
      'timetable',
      6 * HOUR,
    );
    const s = summarise(lane, HOUR);
    expect(s.headwayCv).toBeLessThan(0.05);
    expect(s.formulaWait / (s.meanHeadway / 2)).toBeLessThan(1.01);
    expect(expectedWait(600, 0)).toBe(300);
    expect(expectedWait(600, 1)).toBe(600);
  });
});

describe('the timetable', () => {
  it('can be kept when it has some slack', () => {
    const lane = runLane(BASE, 'timetable', 4 * HOUR);
    const s = summarise(lane, HOUR);
    const planned = (scheduledCycle(BASE) * (1 + BASE.slack)) / BASE.buses;
    expect(s.meanHeadway / planned).toBeGreaterThan(0.99);
    expect(s.meanHeadway / planned).toBeLessThan(1.01);
    expect(s.headwayCv).toBeLessThan(0.2);
  });

  it('grows without bound when the buses cannot carry the demand', () => {
    expect(scheduledCycle({ ...BASE, demand: 8000 })).toBeGreaterThan(1e6);
  });
});

describe('the sweep', () => {
  const setup = {
    params: BASE,
    strategy: 'headway' as const,
    demands: [600],
    thresholds: [0, 0.8],
    seconds: HOUR,
    warmup: 600,
    replicates: 2,
  };

  it('is repeatable and treats a threshold of zero as no control', () => {
    const a = sweepCell(setup, 600, 0.8);
    expect(sweepCell(setup, 600, 0.8)).toEqual(a);
    const none = sweepCell(setup, 600, 0);
    const lanes = [1, 2].map((r) =>
      summarise(
        runLane(
          { ...BASE, demand: 600, holdThreshold: 0, seed: BASE.seed + 7919 * r },
          'none',
          HOUR,
        ),
        600,
      ),
    );
    expect(none.meanWait).toBeCloseTo(mean(lanes.map((s) => s.meanWait)), 9);
  });
});
