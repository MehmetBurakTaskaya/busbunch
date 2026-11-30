import { describe, expect, it } from 'vitest';
import {
  STRATEGIES,
  commercialSpeed,
  createLane,
  gapsAhead,
  inSystem,
  runLane,
  scheduledCycle,
  step,
  summarise,
  type Lane,
} from '../src/sim';
import { BASE, CLOCKWORK } from './helpers';

const HOUR = 3600;

describe('determinism', () => {
  it('gives the same run for the same seed', () => {
    for (const strategy of STRATEGIES) {
      const a = runLane(BASE, strategy, HOUR, true);
      const b = runLane(BASE, strategy, HOUR, true);
      expect(a.waits).toEqual(b.waits);
      expect(a.headways).toEqual(b.headways);
      expect(a.trackPos).toEqual(b.trackPos);
    }
  });

  it('gives a different run for a different seed', () => {
    const a = runLane(BASE, 'none', HOUR);
    const b = runLane({ ...BASE, seed: BASE.seed + 1 }, 'none', HOUR);
    expect(a.waits).not.toEqual(b.waits);
  });

  it('sends the same riders to the same stops at the same times in every lane', () => {
    const lanes = STRATEGIES.map((strategy) => runLane(BASE, strategy, HOUR));
    for (const lane of lanes) {
      expect(lane.riders).toBe(lanes[0].riders);
      lane.stops.forEach((stop, s) => {
        expect(stop.arrivals).toEqual(lanes[0].stops[s].arrivals);
        expect(stop.dests).toEqual(lanes[0].stops[s].dests);
      });
    }
  });

  it('keeps the riders the same when a rush pulse is on, too', () => {
    const rush = { ...BASE, rush: { factor: 2.5, at: 1800, width: 600 } };
    const a = runLane(rush, 'none', HOUR);
    const b = runLane(rush, 'headway', HOUR);
    expect(a.riders).toBe(b.riders);
    expect(a.riders).toBeGreaterThan(runLane(BASE, 'none', HOUR).riders);
  });
});

describe('conservation', () => {
  const conserved = (lane: Lane) => {
    const { waiting, riding } = inSystem(lane);
    expect(waiting + riding + lane.delivered).toBe(lane.riders);
    expect(lane.buses.reduce((sum, bus) => sum + bus.load, 0)).toBe(riding);
    expect(lane.waits.length).toBe(riding + lane.delivered);
  };

  it('accounts for every rider at every moment', () => {
    for (const strategy of STRATEGIES) {
      const lane = createLane({ ...BASE, capacity: 30 }, strategy, false);
      for (let minute = 0; minute < 120; minute++) {
        for (let s = 0; s < 60; s++) step(lane);
        conserved(lane);
      }
      expect(lane.riders).toBeGreaterThan(2000);
    }
  });

  it('never loads a bus beyond its capacity', () => {
    const lane = createLane({ ...BASE, capacity: 25, demand: 2000 }, 'none', false);
    let fullest = 0;
    for (let s = 0; s < 2 * HOUR; s++) {
      step(lane);
      for (const bus of lane.buses) fullest = Math.max(fullest, bus.load);
    }
    expect(fullest).toBe(25);
    expect(lane.leftBehind).toBeGreaterThan(0);
  });

  it('never lets one bus pass another', () => {
    for (const strategy of STRATEGIES) {
      const lane = createLane(BASE, strategy, false);
      for (let s = 0; s < 2 * HOUR; s++) {
        step(lane);
        for (const gap of gapsAhead(lane)) expect(gap).toBeGreaterThan(0.0149);
      }
    }
  });
});

describe('an empty line', () => {
  const empty = { ...CLOCKWORK, demand: 0 };

  it('keeps perfectly even headways with no riders and no variability', () => {
    const even = ((empty.loopKm / empty.buses / empty.speedKmh) * HOUR) as number;
    for (const strategy of ['none', 'headway', 'twoway', 'limit'] as const) {
      const lane = runLane(empty, strategy, 3 * HOUR);
      expect(lane.headways.length).toBeGreaterThan(700);
      for (const h of lane.headways) expect(Math.abs(h - even)).toBeLessThan(1e-6);
      expect(commercialSpeed(lane)).toBeCloseTo(empty.speedKmh, 9);
      expect(lane.holdSeconds).toBe(0);
    }
  });

  it('runs to the padded timetable when holding to one', () => {
    const lane = runLane(empty, 'timetable', 3 * HOUR);
    const s = summarise(lane, HOUR);
    expect(s.headwayCv).toBeLessThan(1e-9);
    expect(s.meanHeadway).toBeCloseTo((scheduledCycle(empty) * (1 + empty.slack)) / empty.buses, 6);
  });

  it('plans a lap of exactly the running time when nobody rides', () => {
    expect(scheduledCycle(empty)).toBeCloseTo((empty.loopKm / empty.speedKmh) * HOUR, 9);
  });

  it('loses a quarter of a red phase per signal on average', () => {
    // Half the cycle is red; a bus meets red half the time and then waits half of it.
    const lit = { ...empty, lights: 8, lightCycle: 90, variability: 0.2 };
    const lane = runLane(lit, 'none', 20 * HOUR);
    const lapSeconds = (lit.loopKm / commercialSpeed(lane)) * HOUR;
    const expected = (lit.loopKm / lit.speedKmh) * HOUR + 8 * 0.5 * (45 / 2);
    expect(lapSeconds / expected).toBeGreaterThan(0.97);
    expect(lapSeconds / expected).toBeLessThan(1.03);
    expect(scheduledCycle(lit)).toBeCloseTo(expected, 9);
  });

  it('holds one bus back by exactly the delay it is given', () => {
    const delayed = { ...empty, delay: { at: 600, bus: 3, amount: 90 } };
    const a = runLane(empty, 'none', 1200);
    const b = runLane(delayed, 'none', 1200);
    a.buses.forEach((bus, i) => {
      const lag = (bus.odo - b.buses[i].odo) / (empty.speedKmh / HOUR);
      expect(lag).toBeCloseTo(i === 3 ? 90 : 0, 6);
    });
  });
});
