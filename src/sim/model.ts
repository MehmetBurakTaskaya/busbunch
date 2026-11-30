import { createRng, type Rng } from './rng';
import { scheduledCycle } from './theory';

export type Strategy = 'none' | 'headway' | 'twoway' | 'timetable' | 'limit';

export const STRATEGIES: Strategy[] = ['none', 'headway', 'twoway', 'timetable', 'limit'];

export interface RushPulse {
  /** Demand at the peak, as a multiple of the base rate. */
  factor: number;
  /** Time of the peak, seconds from the start. */
  at: number;
  /** Standard deviation of the bell-shaped pulse, seconds. */
  width: number;
}

export interface Delay {
  /** When the bus stops, seconds from the start. */
  at: number;
  bus: number;
  /** How long it stands still, seconds. */
  amount: number;
}

export interface Params {
  buses: number;
  stops: number;
  loopKm: number;
  speedKmh: number;
  /** Riders per hour over the whole line, before any rush pulse. */
  demand: number;
  rush: RushPulse | null;
  /** Seconds per boarding rider. */
  boardTime: number;
  /** Seconds per alighting rider. */
  alightTime: number;
  /** Seconds lost to slowing down, opening and closing the doors, whenever a bus stops. */
  doorTime: number;
  capacity: number;
  /** Coefficient of variation of the running time between two stops. */
  variability: number;
  lights: number;
  /** Signal cycle in seconds; half of it is green. */
  lightCycle: number;
  /** A bus is held while its headway is below this share of the scheduled one. */
  holdThreshold: number;
  /** Longest hold at one stop, seconds. */
  maxHold: number;
  /** Every n-th stop is a control stop. */
  controlEvery: number;
  /** Extra running time written into the timetable, as a share of the expected lap. */
  slack: number;
  /** A bus counts as late when its headway exceeds this multiple of the scheduled one. */
  lateThreshold: number;
  /** Riders a late bus still takes on per stop; 0 means it only lets people off. */
  boardLimit: number;
  delay: Delay | null;
  seed: number;
}

/** Simulation step in seconds. Events inside a step keep their exact times. */
export const DT = 1;
/** Seconds between two samples of a bus trajectory. */
export const SAMPLE = 5;
/** Seconds between two points of the rolling headway statistics. */
export const ROLL_STEP = 30;
/** Window of the rolling headway statistics, seconds. */
export const ROLL_WINDOW = 900;
/** A headway below this share of the scheduled one counts as a bunched arrival. */
export const BUNCH_SHARE = 0.25;
/** Closest two buses can get, front to front, in kilometres. Nobody overtakes. */
const GAP_KM = 0.015;
const GREEN_SHARE = 0.5;

interface Bus {
  /** Distance travelled since the start plus the starting position, km. Never wraps. */
  odo: number;
  odo0: number;
  /** Count of the next stop ahead, unwrapped: stop index is nextStop mod stops. */
  nextStop: number;
  nextLight: number;
  /** Stop the bus is standing at, or -1 while it is moving. */
  atStop: number;
  /** The bus cannot do anything before this time (red light, breakdown). */
  freeAt: number;
  busyUntil: number;
  alightLeft: number;
  /** Riders it may still take on during this stop. */
  boardLeft: number;
  holdTarget: number;
  holdUntil: number;
  /** Bookkeeping for the riders who boarded during this stop. */
  dwellCount: number;
  dwellArrivals: number;
  /** Running time on the current link, relative to the nominal one. */
  factor: number;
  load: number;
  limited: boolean;
  holding: boolean;
  rng: Rng;
  /** Riders on board by destination stop: when they reached their stop and when they got on. */
  arrived: number[][];
  boarded: number[][];
}

interface Stop {
  /** Waiting riders in order of arrival; entries before head have boarded. */
  arrivals: number[];
  dests: number[];
  head: number;
  nextArrival: number;
  lastDeparture: number;
  rng: Rng;
}

interface Light {
  position: number;
  offset: number;
}

export interface Lane {
  params: Params;
  strategy: Strategy;
  time: number;
  /** Scheduled headway and lap time from the timetable formula, seconds. */
  headway: number;
  cycle: number;
  buses: Bus[];
  stops: Stop[];
  lights: Light[];
  riders: number;
  delivered: number;
  onBoard: number;
  /** One entry per rider who has boarded: when, and how long they stood at the stop. */
  waitTimes: number[];
  waits: number[];
  /** Total wait counted to the moment the bus pulled out instead, and the riders in it. */
  waitToDeparture: number;
  departed: number;
  sumRide: number;
  sumJourney: number;
  /** One entry per bus leaving or passing a stop after another one. */
  headwayTimes: number[];
  headways: number[];
  /** Times a rider was still standing at the stop when a bus pulled out. */
  leftBehind: number;
  holdSeconds: number;
  record: boolean;
  /** Per bus, position on the loop (km) and load every SAMPLE seconds. */
  trackPos: number[][];
  trackLoad: number[][];
  /** Rolling coefficient of variation of the headways every ROLL_STEP seconds. */
  rollCv: number[];
}

function gaussian(rng: Rng): number {
  const u = 1 - rng.next();
  const v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** A lognormal factor with mean 1, so variability changes the spread and not the average. */
function linkFactor(rng: Rng, cv: number): number {
  if (cv <= 0) return 1;
  const sigma2 = Math.log(1 + cv * cv);
  return Math.exp(-sigma2 / 2 + Math.sqrt(sigma2) * gaussian(rng));
}

export function demandAt(params: Params, time: number): number {
  const r = params.rush;
  if (!r) return params.demand;
  const z = (time - r.at) / r.width;
  return params.demand * (1 + (r.factor - 1) * Math.exp(-0.5 * z * z));
}

export function isControlStop(params: Params, stop: number): boolean {
  return stop % Math.max(1, params.controlEvery) === 0;
}

export function createLane(params: Params, strategy: Strategy, record = true): Lane {
  const { buses: B, stops: S, loopKm: L } = params;
  const spacing = L / S;
  // An overloaded line has no finite plan; the rules then work from a generous guess.
  const running = (L / params.speedKmh) * 3600;
  const cycle = Math.min(scheduledCycle(params), 4 * running);

  // Riders and running times get streams of their own, keyed by stop and by bus, so every
  // lane sees the same people at the same moments whatever its buses do.
  const stops: Stop[] = [];
  for (let s = 0; s < S; s++) {
    stops.push({
      arrivals: [],
      dests: [],
      head: 0,
      nextArrival: 0,
      lastDeparture: NaN,
      rng: createRng(params.seed, 1000 + s),
    });
  }

  const lightRng = createRng(params.seed, 3000);
  const lights: Light[] = [];
  const n = Math.min(params.lights, S);
  for (let k = 0; k < n; k++) {
    const link = Math.floor(((k + 0.5) * S) / n);
    lights.push({
      position: (link + 0.5) * spacing,
      offset: lightRng.next() * params.lightCycle,
    });
  }

  const buses: Bus[] = [];
  for (let i = 0; i < B; i++) {
    const odo = (i * L) / B;
    const rng = createRng(params.seed, 2000 + i);
    let nextLight = 0;
    while (nextLight < lights.length && lights[nextLight].position <= odo) nextLight++;
    buses.push({
      odo,
      odo0: odo,
      nextStop: Math.floor(odo / spacing + 1e-9) + 1,
      nextLight,
      atStop: -1,
      freeAt: 0,
      busyUntil: 0,
      alightLeft: 0,
      boardLeft: 0,
      holdTarget: 0,
      holdUntil: NaN,
      dwellCount: 0,
      dwellArrivals: 0,
      factor: linkFactor(rng, params.variability),
      load: 0,
      limited: false,
      holding: false,
      rng,
      arrived: Array.from({ length: S }, () => []),
      boarded: Array.from({ length: S }, () => []),
    });
  }

  const lane: Lane = {
    params,
    strategy,
    time: 0,
    headway: cycle / B,
    cycle,
    buses,
    stops,
    lights,
    riders: 0,
    delivered: 0,
    onBoard: 0,
    waitTimes: [],
    waits: [],
    waitToDeparture: 0,
    departed: 0,
    sumRide: 0,
    sumJourney: 0,
    headwayTimes: [],
    headways: [],
    leftBehind: 0,
    holdSeconds: 0,
    record,
    trackPos: buses.map(() => []),
    trackLoad: buses.map(() => []),
    rollCv: [],
  };
  for (const stop of stops) scheduleArrival(lane, stop, 0);
  if (record) sample(lane);
  return lane;
}

function peakRate(params: Params): number {
  const peak = params.rush ? Math.max(1, params.rush.factor) : 1;
  return (params.demand * peak) / 3600 / params.stops;
}

function scheduleArrival(lane: Lane, stop: Stop, from: number): void {
  const rate = peakRate(lane.params);
  stop.nextArrival = rate > 0 ? from - Math.log(1 - stop.rng.next()) / rate : Infinity;
}

/** Puts every rider who turns up before `until` into the queue of their stop. */
function arrive(lane: Lane, until: number): void {
  const p = lane.params;
  const S = p.stops;
  const maxHops = Math.max(1, Math.floor(S / 2));
  const peak = p.rush ? p.demand * Math.max(1, p.rush.factor) : p.demand;
  for (let s = 0; s < S; s++) {
    const stop = lane.stops[s];
    while (stop.nextArrival < until) {
      const at = stop.nextArrival;
      // Candidates come at the peak rate and are thinned down to the rate of the moment.
      const keep = p.rush ? stop.rng.next() < demandAt(p, at) / peak : true;
      const hops = 1 + Math.floor(stop.rng.next() * maxHops);
      if (keep) {
        stop.arrivals.push(at);
        stop.dests.push((s + hops) % S);
        lane.riders++;
      }
      scheduleArrival(lane, stop, at);
    }
  }
}

function lightPosition(lane: Lane, count: number): number {
  const n = lane.lights.length;
  if (n === 0) return Infinity;
  return Math.floor(count / n) * lane.params.loopKm + lane.lights[count % n].position;
}

/** Time a bus reaching the light at `now` has to wait for green. */
function redFor(lane: Lane, count: number, now: number): number {
  const light = lane.lights[count % lane.lights.length];
  const cycle = lane.params.lightCycle;
  const phase = (((now + light.offset) % cycle) + cycle) % cycle;
  return phase < GREEN_SHARE * cycle ? 0 : cycle - phase;
}

function holds(strategy: Strategy): boolean {
  return strategy === 'headway' || strategy === 'twoway' || strategy === 'timetable';
}

/** Riders standing at the stop at this moment. */
export function waitingAt(lane: Lane, stopIndex: number, now = lane.time): number {
  const stop = lane.stops[stopIndex];
  let count = 0;
  for (let i = stop.head; i < stop.arrivals.length && stop.arrivals[i] <= now; i++) count++;
  return count;
}

function service(lane: Lane, stop: Stop, now: number): void {
  if (!Number.isNaN(stop.lastDeparture)) {
    lane.headwayTimes.push(now);
    lane.headways.push(now - stop.lastDeparture);
  }
  stop.lastDeparture = now;
}

function leaveLink(lane: Lane, bus: Bus): void {
  bus.nextStop++;
  bus.factor = linkFactor(bus.rng, lane.params.variability);
}

function reachStop(lane: Lane, index: number, now: number): void {
  const p = lane.params;
  const bus = lane.buses[index];
  const s = bus.nextStop % p.stops;
  const stop = lane.stops[s];
  const known = !Number.isNaN(stop.lastDeparture);
  const sinceLast = known ? now - stop.lastDeparture : lane.headway;

  const behind = lane.buses[(index + p.buses - 1) % p.buses];
  const gapBehind = p.buses > 1 ? bus.odo - behind.odo + (index === 0 ? p.loopKm : 0) : p.loopKm;

  let boardLeft = Infinity;
  bus.limited = false;
  if (lane.strategy === 'limit' && sinceLast > p.lateThreshold * lane.headway) {
    // Turning riders away only helps if the next bus is close enough to pick them up.
    if (gapBehind < (0.5 * p.loopKm) / p.buses) {
      boardLeft = p.boardLimit;
      bus.limited = true;
    }
  }

  let holdTarget = -Infinity;
  if (holds(lane.strategy) && isControlStop(p, s)) {
    if (lane.strategy === 'timetable') {
      const share = (bus.nextStop * (p.loopKm / p.stops) - bus.odo0) / p.loopKm;
      holdTarget = share * lane.cycle * (1 + p.slack);
    } else if (known && lane.strategy === 'headway') {
      holdTarget = stop.lastDeparture + p.holdThreshold * lane.headway;
    } else if (known && p.buses > 1) {
      // The dispatcher sees where the next bus is and turns the distance into minutes at
      // the timetable's pace. The bus aims for the middle of the two gaps.
      const back = (gapBehind / p.loopKm) * lane.cycle;
      holdTarget = stop.lastDeparture + (p.holdThreshold * (sinceLast + back)) / 2;
    }
  }

  const alighting = bus.arrived[s].length;
  const someoneWaiting = stop.head < stop.arrivals.length && stop.arrivals[stop.head] <= now;
  const room = bus.load - alighting < p.capacity;
  if (alighting === 0 && !(someoneWaiting && room && boardLeft > 0) && holdTarget <= now) {
    // Nobody to drop, nobody it can take, no reason to wait: the bus drives past.
    if (someoneWaiting) lane.leftBehind += waitingAt(lane, s, now);
    service(lane, stop, now);
    leaveLink(lane, bus);
    return;
  }

  bus.atStop = s;
  bus.busyUntil = now + p.doorTime;
  bus.alightLeft = alighting;
  bus.boardLeft = boardLeft;
  bus.holdTarget = holdTarget;
  bus.holdUntil = NaN;
  bus.dwellCount = 0;
  bus.dwellArrivals = 0;
}

function depart(lane: Lane, bus: Bus, now: number): void {
  const stop = lane.stops[bus.atStop];
  lane.leftBehind += waitingAt(lane, bus.atStop, now);
  lane.waitToDeparture += bus.dwellCount * now - bus.dwellArrivals;
  lane.departed += bus.dwellCount;
  service(lane, stop, now);
  bus.atStop = -1;
  bus.holding = false;
  bus.limited = false;
  leaveLink(lane, bus);
}

/** One step of the stop routine. Returns the time the bus is next due to do something. */
function dwell(lane: Lane, bus: Bus, now: number, end: number): number {
  const p = lane.params;
  if (now < bus.busyUntil) return Math.min(end, bus.busyUntil);
  const s = bus.atStop;
  const stop = lane.stops[s];

  if (bus.alightLeft > 0) {
    const arrivedAt = bus.arrived[s].pop()!;
    const boardedAt = bus.boarded[s].pop()!;
    bus.alightLeft--;
    bus.load--;
    lane.onBoard--;
    lane.delivered++;
    lane.sumRide += now - boardedAt;
    lane.sumJourney += now - arrivedAt;
    bus.busyUntil = now + p.alightTime;
    return now;
  }

  const next = stop.head < stop.arrivals.length ? stop.arrivals[stop.head] : Infinity;
  if (next <= now && bus.load < p.capacity && bus.boardLeft > 0) {
    const dest = stop.dests[stop.head];
    stop.head++;
    bus.arrived[dest].push(next);
    bus.boarded[dest].push(now);
    bus.load++;
    bus.boardLeft--;
    bus.dwellCount++;
    bus.dwellArrivals += next;
    lane.onBoard++;
    lane.waitTimes.push(now);
    lane.waits.push(now - next);
    bus.busyUntil = now + p.boardTime;
    return now;
  }

  // The hold is measured from the moment the bus could have left.
  if (Number.isNaN(bus.holdUntil)) bus.holdUntil = Math.min(bus.holdTarget, now + p.maxHold);
  if (now < bus.holdUntil) {
    bus.holding = true;
    // The doors stay open: someone who turns up during the hold still gets on.
    const wake = Math.min(end, bus.holdUntil, next > now ? next : Infinity);
    lane.holdSeconds += wake - now;
    return wake;
  }

  depart(lane, bus, now);
  return now;
}

function advanceBus(lane: Lane, index: number, start: number, end: number, limit: number): void {
  const p = lane.params;
  const bus = lane.buses[index];
  const spacing = p.loopKm / p.stops;
  let now = start;
  // Each pass either moves time forward or changes the state, so this always terminates;
  // the counter is a guard against a mistake turning into a frozen page.
  for (let guard = 0; now < end && guard < 10000; guard++) {
    if (bus.freeAt > now) {
      now = Math.min(end, bus.freeAt);
      continue;
    }
    if (bus.atStop >= 0) {
      now = dwell(lane, bus, now, end);
      continue;
    }
    const stopAt = bus.nextStop * spacing;
    const lightAt = lightPosition(lane, bus.nextLight);
    const target = Math.min(stopAt, lightAt);
    const cap = Math.min(target, limit);
    if (cap <= bus.odo && cap < target) return;
    const speed = p.speedKmh / 3600 / bus.factor;
    const reach = bus.odo + speed * (end - now);
    if (reach < cap) {
      bus.odo = reach;
      return;
    }
    now += Math.max(0, cap - bus.odo) / speed;
    bus.odo = cap;
    if (cap < target) return;
    if (lightAt < stopAt) {
      bus.freeAt = now + redFor(lane, bus.nextLight, now);
      bus.nextLight++;
    } else {
      reachStop(lane, index, now);
    }
  }
}

function sample(lane: Lane): void {
  const L = lane.params.loopKm;
  lane.buses.forEach((bus, i) => {
    lane.trackPos[i].push(bus.odo % L);
    lane.trackLoad[i].push(bus.load);
  });
}

/** Coefficient of variation of the headways recorded in (from, to]. */
export function headwayCv(lane: Lane, from: number, to: number): number {
  let n = 0;
  let sum = 0;
  let sum2 = 0;
  for (let i = lane.headways.length - 1; i >= 0 && lane.headwayTimes[i] > from; i--) {
    if (lane.headwayTimes[i] > to) continue;
    const h = lane.headways[i];
    n++;
    sum += h;
    sum2 += h * h;
  }
  if (n < 2) return 0;
  const mean = sum / n;
  return Math.sqrt(Math.max(0, sum2 / n - mean * mean)) / mean;
}

/** Advances the lane by one step of DT seconds. */
export function step(lane: Lane): void {
  const p = lane.params;
  const B = p.buses;
  const start = lane.time;
  const end = start + DT;
  arrive(lane, end);

  const d = p.delay;
  if (d && d.at >= start && d.at < end && d.bus >= 0 && d.bus < B) {
    const bus = lane.buses[d.bus];
    bus.freeAt = Math.max(bus.freeAt, d.at) + d.amount;
  }

  // Every bus is limited by where the one ahead stood at the start of the step, so the
  // order in which the buses are moved does not matter.
  const limits = lane.buses.map((_, i) => {
    if (B === 1) return Infinity;
    const ahead = lane.buses[(i + 1) % B];
    return ahead.odo + (i === B - 1 ? p.loopKm : 0) - GAP_KM;
  });
  for (let i = 0; i < B; i++) advanceBus(lane, i, start, end, limits[i]);

  lane.time = end;
  const tick = Math.round(end / DT);
  if (lane.record && tick % Math.round(SAMPLE / DT) === 0) sample(lane);
  if (tick % Math.round(ROLL_STEP / DT) === 0) {
    lane.rollCv.push(headwayCv(lane, end - ROLL_WINDOW, end));
  }
}

export function runLane(params: Params, strategy: Strategy, seconds: number, record = false): Lane {
  const lane = createLane(params, strategy, record);
  while (lane.time < seconds) step(lane);
  return lane;
}

/** Gap from each bus to the one ahead, as a distance in km. */
export function gapsAhead(lane: Lane): number[] {
  const B = lane.params.buses;
  return lane.buses.map((bus, i) => {
    if (B === 1) return lane.params.loopKm;
    const ahead = lane.buses[(i + 1) % B];
    return ahead.odo + (i === B - 1 ? lane.params.loopKm : 0) - bus.odo;
  });
}

export interface BusView {
  position: number;
  load: number;
  atStop: boolean;
  holding: boolean;
  limited: boolean;
  stuck: boolean;
}

export function busViews(lane: Lane): BusView[] {
  const L = lane.params.loopKm;
  return lane.buses.map((bus) => ({
    position: bus.odo % L,
    load: bus.load,
    atStop: bus.atStop >= 0,
    holding: bus.holding,
    limited: bus.limited,
    stuck: bus.atStop < 0 && bus.freeAt > lane.time,
  }));
}

export function lightStates(lane: Lane): Array<{ position: number; green: boolean }> {
  return lane.lights.map((light, k) => ({
    position: light.position,
    green: redFor(lane, k, lane.time) === 0,
  }));
}

/** Riders anywhere in the system: at a stop or on a bus. */
export function inSystem(lane: Lane): { waiting: number; riding: number } {
  let waiting = 0;
  for (const stop of lane.stops) waiting += stop.arrivals.length - stop.head;
  return { waiting, riding: lane.onBoard };
}

/** Kilometres per hour the buses have averaged, stops and holds included. */
export function commercialSpeed(lane: Lane): number {
  if (lane.time === 0) return 0;
  let km = 0;
  for (const bus of lane.buses) km += bus.odo - bus.odo0;
  return km / lane.buses.length / (lane.time / 3600);
}
