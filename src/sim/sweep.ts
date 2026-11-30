import { runLane, type Params, type Strategy } from './model';
import { summarise } from './stats';

export interface SweepSetup {
  params: Params;
  strategy: Strategy;
  /** Riders per hour, one column each. */
  demands: number[];
  /** Holding thresholds, one row each; 0 is no holding at all. */
  thresholds: number[];
  /** Simulated service per run and the part of it left out of the averages, seconds. */
  seconds: number;
  warmup: number;
  replicates: number;
}

export interface SweepCell {
  demand: number;
  threshold: number;
  runs: number;
  meanWait: number;
  bunched: number;
  headwayCv: number;
  meanJourney: number;
  meanRide: number;
  speed: number;
  leftBehind: number;
}

/** One cell of the sweep: the same replicates for every threshold, so columns are paired. */
export function sweepCell(setup: SweepSetup, demand: number, threshold: number): SweepCell {
  const cell: SweepCell = {
    demand,
    threshold,
    runs: setup.replicates,
    meanWait: 0,
    bunched: 0,
    headwayCv: 0,
    meanJourney: 0,
    meanRide: 0,
    speed: 0,
    leftBehind: 0,
  };
  for (let r = 0; r < setup.replicates; r++) {
    const params: Params = {
      ...setup.params,
      demand,
      holdThreshold: threshold,
      delay: null,
      seed: setup.params.seed + 7919 * (r + 1),
    };
    const strategy: Strategy = threshold === 0 ? 'none' : setup.strategy;
    const lane = runLane(params, strategy, setup.seconds);
    const s = summarise(lane, setup.warmup);
    cell.meanWait += s.meanWait / setup.replicates;
    cell.bunched += s.bunched / setup.replicates;
    cell.headwayCv += s.headwayCv / setup.replicates;
    cell.meanJourney += s.meanJourney / setup.replicates;
    cell.meanRide += s.meanRide / setup.replicates;
    cell.speed += s.speed / setup.replicates;
    cell.leftBehind += s.leftBehind / setup.replicates;
  }
  return cell;
}
