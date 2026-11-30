import { BUNCH_SHARE, commercialSpeed, type Lane } from './model';
import { expectedWait } from './theory';

export interface Summary {
  /** Riders who boarded in the window. */
  boarded: number;
  meanWait: number;
  p95Wait: number;
  /** Headways recorded in the window. */
  headways: number;
  meanHeadway: number;
  headwayCv: number;
  /** Share of headways below a quarter of the scheduled one. */
  bunched: number;
  /** (mean headway / 2) (1 + cv^2) from the headways of the window. */
  formulaWait: number;
  /** Mean ride and door-to-door time of everyone delivered since the start, seconds. */
  meanRide: number;
  meanJourney: number;
  speed: number;
  leftBehind: number;
  holdSeconds: number;
}

function firstAfter(times: number[], from: number): number {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] > from) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Waits of the riders who boarded after `from`, in seconds, unsorted. */
export function waitsSince(lane: Lane, from = 0): number[] {
  return lane.waits.slice(firstAfter(lane.waitTimes, from));
}

export function quantile(sorted: ArrayLike<number>, q: number): number {
  if (sorted.length === 0) return 0;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

/**
 * Departures of one dwell are recorded in order, but riders board in between, so both
 * series are sorted by time and a window is a suffix.
 */
export function summarise(lane: Lane, from = 0): Summary {
  const waits = Float64Array.from(waitsSince(lane, from)).sort();
  let waitSum = 0;
  for (const w of waits) waitSum += w;

  const start = firstAfter(lane.headwayTimes, from);
  const n = lane.headways.length - start;
  let sum = 0;
  let sum2 = 0;
  let bunched = 0;
  for (let i = start; i < lane.headways.length; i++) {
    const h = lane.headways[i];
    sum += h;
    sum2 += h * h;
    if (h < BUNCH_SHARE * lane.headway) bunched++;
  }
  const mean = n ? sum / n : 0;
  const cv = n > 1 && mean > 0 ? Math.sqrt(Math.max(0, sum2 / n - mean * mean)) / mean : 0;

  return {
    boarded: waits.length,
    meanWait: waits.length ? waitSum / waits.length : 0,
    p95Wait: quantile(waits, 0.95),
    headways: n,
    meanHeadway: mean,
    headwayCv: cv,
    bunched: n ? bunched / n : 0,
    formulaWait: expectedWait(mean, cv),
    meanRide: lane.delivered ? lane.sumRide / lane.delivered : 0,
    meanJourney: lane.delivered ? lane.sumJourney / lane.delivered : 0,
    speed: commercialSpeed(lane),
    leftBehind: lane.leftBehind,
    holdSeconds: lane.holdSeconds,
  };
}
