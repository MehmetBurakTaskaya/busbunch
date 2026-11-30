import type { Params } from './model';

/**
 * Lap time a planner would write down: running time, the average red light, and the stops,
 * with dwell time that depends on how many riders a lap collects, which depends on the lap
 * time. Solved by iteration; diverges when the buses cannot keep up with demand.
 */
export function scheduledCycle(params: Params): number {
  const { buses: B, stops: S } = params;
  const running = (params.loopKm / params.speedKmh) * 3600;
  const red = params.lightCycle / 2;
  const lights = Math.min(params.lights, S) * 0.5 * (red / 2);
  const rate = params.demand / 3600;
  const perRider = params.boardTime + params.alightTime;
  let cycle = running + lights;
  for (let i = 0; i < 200; i++) {
    // Riders one bus picks up per stop, and as many get off.
    const perStop = (rate * cycle) / B / S;
    const stopping = 1 - Math.exp(-2 * perStop);
    const next = running + lights + S * stopping * params.doorTime + (rate * cycle * perRider) / B;
    if (!Number.isFinite(next) || next > 1e6) return next;
    if (Math.abs(next - cycle) < 1e-9) return next;
    cycle = next;
  }
  return cycle;
}

/**
 * Mean wait of a rider who turns up at a random moment, when everyone boards the first bus:
 * E[W] = E[H^2] / (2 E[H]) = (mean / 2) (1 + cv^2).
 */
export function expectedWait(meanHeadway: number, cv: number): number {
  return (meanHeadway / 2) * (1 + cv * cv);
}

/** Riders on one bus if the line ran exactly to plan. */
export function plannedLoad(params: Params): number {
  const cycle = scheduledCycle(params);
  const perStop = ((params.demand / 3600) * cycle) / params.buses / params.stops;
  const maxHops = Math.max(1, Math.floor(params.stops / 2));
  return (perStop * (maxHops + 1)) / 2;
}
