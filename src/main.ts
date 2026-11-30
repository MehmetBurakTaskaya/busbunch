import './styles.css';
import {
  STRATEGIES,
  createLane,
  step,
  summarise,
  type Lane,
  type Params,
  type Strategy,
  type Summary,
  type SweepCell,
  type SweepSetup,
} from './sim';
import { buildControls, type ChangeKind } from './ui/controls';
import { clock as clockText, duration, int, list, min, percent } from './ui/format';
import { LaneView } from './ui/laneview';
import {
  DEFAULT_STATE,
  PRESETS,
  SPEEDS,
  STRATEGY_NAMES,
  STRATEGY_PHRASES,
  cloneState,
  decodeState,
  encodeState,
  nearest,
  normalise,
  paramsOf,
  type AppState,
} from './ui/state';
import { SweepView } from './ui/sweepview';
import { initTheme, readPalette } from './ui/theme';
import { WaitView } from './ui/waitview';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const SWEEP_DEMANDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SWEEP_THRESHOLDS = [0, 0.4, 0.6, 0.8, 1, 1.2, 1.4];
const SWEEP_SECONDS = 3 * 3600;
const SWEEP_WARMUP = 1800;

let state: AppState = decodeState(window.location.search);
let palette = readPalette();
let params: Params = paramsOf(state);
let lanes: Lane[] = [];
let summaries: Summary[] = [];
/** Simulated seconds the lanes should have reached. */
let target = 0;
let playing = false;
let dirty = true;
let lastFrame = 0;
let lastWaits = 0;

const playButton = $<HTMLButtonElement>('play');
const delayButton = $<HTMLButtonElement>('delay-now');
const finishButton = $<HTMLButtonElement>('finish');
const seedInput = $<HTMLInputElement>('seed');
const rateOutput = $('rate');
const clockLine = $('clock');
const sweepCount = $<HTMLSelectElement>('sweep-count');
const sweepStrategy = $<HTMLSelectElement>('sweep-strategy');
const sweepStatus = $('sweep-status');
const sweepSummary = $('sweep-summary');

const laneViews = [0, 1, 2].map(
  (i) =>
    new LaneView(i, (strategy) => {
      state.strategies[i] = strategy;
      controls.sync();
      changed('model');
    }),
);
$('lanes').append(...laneViews.map((view) => view.root));

const waitView = new WaitView($('wait-grid'));

const sweepView = new SweepView($('sweep-grid'), $('sweep-readout'), (done, total, finished) => {
  sweepStatus.textContent = finished
    ? `${int(total * state.sweepRuns)} runs of three hours, seeds from ${state.seed}.`
    : `${int(done)} of ${int(total)} cells…`;
  sweepSummary.textContent = finished ? describeSweep() : '';
});
let sweepSeen = false;
let sweepTimer = 0;

const controls = buildControls($<HTMLFormElement>('settings'), () => state, changed);

const seconds = () => state.hours * 3600;
const now = () => lanes[0].time;

function reset(): void {
  normalise(state);
  params = paramsOf(state);
  lanes = state.strategies.map((strategy) => createLane(params, strategy));
  laneViews.forEach((view, i) => view.setStrategy(state.strategies[i]));
  target = 0;
  lastWaits = 0;
  if (reducedMotion.matches) {
    // Nothing moves by itself: the page shows the finished service.
    playing = false;
    advanceTo(seconds(), Infinity);
    target = seconds();
  } else {
    playing = true;
  }
  dirty = true;
}

/** Advances all three lanes together, giving up for this frame once the budget is spent. */
function advanceTo(time: number, budgetMs: number): void {
  const started = performance.now();
  let steps = 0;
  while (now() < time) {
    for (const lane of lanes) step(lane);
    dirty = true;
    if ((++steps & 15) === 0 && performance.now() - started > budgetMs) break;
  }
}

function changed(kind: ChangeKind): void {
  if (kind === 'model') {
    reset();
    scheduleSweep();
  }
  dirty = true;
  syncChrome();
  scheduleUrl();
}

let urlTimer = 0;
function scheduleUrl(): void {
  window.clearTimeout(urlTimer);
  urlTimer = window.setTimeout(() => {
    const query = encodeState(state);
    const fresh = query === encodeState(DEFAULT_STATE);
    history.replaceState(null, '', fresh ? window.location.pathname : `?${query}`);
  }, 200);
}

function syncChrome(): void {
  const done = now() >= seconds();
  playButton.textContent = done ? 'Replay' : playing ? 'Pause' : 'Play';
  finishButton.disabled = done;
  delayButton.disabled = done;
  delayButton.textContent = `Delay bus ${state.delay.bus} now`;
  rateOutput.textContent = `×${state.speed}`;
  $<HTMLButtonElement>('slower').disabled = state.speed === SPEEDS[0];
  $<HTMLButtonElement>('faster').disabled = state.speed === SPEEDS[SPEEDS.length - 1];
  if (document.activeElement !== seedInput) seedInput.value = String(state.seed);
  sweepCount.value = String(state.sweepRuns);
  sweepStrategy.value = state.sweepStrategy;
  $('sweep-runs-text').textContent = String(state.sweepRuns);
}

function describeLine(): string {
  const parts = [
    `${state.buses} buses`,
    `${state.stops} stops`,
    `${int(state.demand)} riders an hour${state.rush.on ? ' and a rush' : ''}`,
  ];
  const cycle = lanes[0].cycle;
  if (Number.isFinite(cycle) && cycle < 6 * 3600) {
    parts.push(`planned headway ${min(cycle / state.buses)} min`);
  }
  return parts.join(', ');
}

function updateVerdict(): void {
  const t = now();
  const done = t >= seconds();
  const d = params.delay;
  const delayed = d !== null && t >= d.at && t < d.at + d.amount;
  clockLine.innerHTML =
    `<b>${clockText(t)}</b> of ${clockText(seconds())}, ${describeLine()}` +
    (delayed ? `, <b>bus ${d.bus + 1} is standing still</b>` : '');

  if (summaries.some((s) => s.boarded === 0)) {
    $('verdict-line').textContent =
      state.demand === 0
        ? 'Nobody is riding. With an even start and nothing to disturb them, the buses stay where they are.'
        : 'The first riders are still waiting.';
    $('verdict-detail').textContent = '';
    return;
  }

  const waits = summaries.map(
    (s, i) => `${min(s.meanWait)} min ${STRATEGY_PHRASES[lanes[i].strategy]}`,
  );
  const lead = done ? `After ${duration(seconds())}` : `So far, at ${clockText(t)}`;
  $('verdict-line').textContent = `${lead}: an average wait of ${list(waits)}.`;

  const sentences: string[] = [];
  const headway = lanes[0].headway;
  sentences.push(
    `All three lanes ran the same ${state.buses} buses for the same ${int(lanes[0].riders)} riders. Evenly spaced, a bus every ${min(headway)} min would mean a wait of about ${min(headway / 2)}.`,
  );
  const worst = summaries.reduce((a, b) => (b.bunched > a.bunched ? b : a));
  const worstLane = lanes[summaries.indexOf(worst)];
  if (worst.bunched >= 0.005) {
    sentences.push(
      `${STRATEGY_NAMES[worstLane.strategy]}: ${percent(worst.bunched)} of the buses reached a stop within ${int(0.25 * headway)} seconds of the one in front, and the headways varied with a CV of ${worst.headwayCv.toFixed(2)}.`,
    );
  } else {
    sentences.push('No lane has had a bus arrive right behind another yet.');
  }
  const held = lanes
    .map((lane, i) => ({ lane, s: summaries[i] }))
    .filter(({ s }) => s.holdSeconds > 0);
  for (const { lane, s } of held) {
    sentences.push(
      `${STRATEGY_NAMES[lane.strategy]} kept buses waiting for ${int(s.holdSeconds / 60)} minutes in all, ${(s.holdSeconds / Math.max(1, s.headways)).toFixed(0)} seconds per stop passed.`,
    );
  }
  sentences.push(
    `The buses averaged ${list(summaries.map((s) => s.speed.toFixed(1)))} km/h, and a rider's whole trip, wait included, took ${list(summaries.map((s) => min(s.meanJourney)))} min.`,
  );
  $('verdict-detail').textContent = sentences.join(' ');
}

function describeWaits(): string {
  if (summaries.some((s) => s.boarded === 0 || s.headways < 2)) return '';
  const order = summaries
    .map((_, i) => i)
    .sort((a, b) => summaries[b].headwayCv - summaries[a].headwayCv);
  const out: string[] = [];
  const top = summaries[order[0]];
  out.push(
    `${STRATEGY_NAMES[lanes[order[0]].strategy]}: a bus every ${min(top.meanHeadway)} min on average would mean a ${min(top.meanHeadway / 2)} min wait if the buses were even. With a CV of ${top.headwayCv.toFixed(2)} the formula expects ${min(top.formulaWait)} min, and the riders measured ${min(top.meanWait)}.`,
  );
  const low = summaries[order[2]];
  if (lanes[order[2]].strategy !== lanes[order[0]].strategy) {
    out.push(
      `${STRATEGY_NAMES[lanes[order[2]].strategy]}: nearly the same number of buses per hour (one every ${min(low.meanHeadway)} min), a CV of ${low.headwayCv.toFixed(2)}, ${min(low.formulaWait)} min expected and ${min(low.meanWait)} measured.`,
    );
  }
  const left = summaries.filter((s) => s.leftBehind > 0).length;
  out.push(
    left > 0
      ? 'Where the measured wait is above the formula, riders were left at the stop by a full or limiting bus, which the formula does not know about; where it is below, it is because a rider stops waiting on stepping on, not when the bus leaves.'
      : 'The measured wait is a little below the formula because a rider stops waiting on stepping on, not when the bus leaves.',
  );
  return out.join(' ');
}

function draw(): void {
  summaries = lanes.map((lane) => summarise(lane));
  const peak = Math.max(...lanes.map((lane) => Math.max(0, ...lane.rollCv)));
  const cvMax = Math.max(1, Math.ceil(peak * 2) / 2);
  lanes.forEach((lane, i) =>
    laneViews[i].draw(lane, palette, { seconds: seconds(), cvMax, summary: summaries[i] }),
  );
  updateVerdict();
  const stamp = performance.now();
  if (!playing || stamp - lastWaits > 200) {
    lastWaits = stamp;
    waitView.draw(lanes, summaries, palette);
    $('wait-summary').textContent = describeWaits();
  }
}

function frame(stamp: number): void {
  const dt = Math.min(0.1, (stamp - lastFrame) / 1000);
  lastFrame = stamp;
  if (playing) {
    target = Math.min(seconds(), target + dt * state.speed);
    advanceTo(Math.floor(target), 10);
    // If the frame budget ran out, the clock waits for the lanes.
    target = Math.min(target, now() + 1);
    if (now() >= seconds()) {
      playing = false;
      syncChrome();
    }
  }
  if (dirty) {
    dirty = false;
    draw();
  }
  requestAnimationFrame(frame);
}

// Sweep

function sweepSetup(): SweepSetup {
  const base = state.demand > 0 ? state.demand : 600;
  return {
    params: { ...params, delay: null },
    strategy: state.sweepStrategy,
    demands: SWEEP_DEMANDS.map((share) => Math.max(10, Math.round((base * share) / 10) * 10)),
    thresholds: SWEEP_THRESHOLDS,
    seconds: SWEEP_SECONDS,
    warmup: SWEEP_WARMUP,
    replicates: state.sweepRuns,
  };
}

function startSweep(): void {
  window.clearTimeout(sweepTimer);
  const row = SWEEP_THRESHOLDS.indexOf(nearest(SWEEP_THRESHOLDS.slice(1), state.holdThreshold));
  const marked: [number, number] | null = state.demand > 0 ? [row, SWEEP_DEMANDS.indexOf(1)] : null;
  sweepView.start(sweepSetup(), marked, palette);
}

function scheduleSweep(): void {
  if (!sweepSeen) return;
  sweepView.stop();
  sweepStatus.textContent = 'Waiting for the settings to settle…';
  sweepSummary.textContent = '';
  window.clearTimeout(sweepTimer);
  sweepTimer = window.setTimeout(startSweep, 400);
}

function describeSweep(): string {
  const setup = sweepView.setup;
  if (!setup || !sweepView.finished) return '';
  const cells = sweepView.cells as SweepCell[][];
  const rows = setup.thresholds.length;
  const columns = setup.demands.length;
  const out: string[] = [];
  const at = (x: number) => (x === 0 ? 'no holding' : `× ${x.toFixed(1)}`);

  const column = sweepView.marked ? sweepView.marked[1] : Math.floor(columns / 2);
  const base = cells[0][column];
  let best = base;
  for (let row = 1; row < rows; row++) {
    if (cells[row][column].meanWait < best.meanWait) best = cells[row][column];
  }
  out.push(
    best === base
      ? `At ${int(base.demand)} riders an hour no threshold beats doing nothing: the wait is ${min(base.meanWait)} min without holding.`
      : `At ${int(base.demand)} riders an hour the shortest wait comes with a threshold of ${at(best.threshold)}: ${min(best.meanWait)} min against ${min(base.meanWait)} with no holding, with bunched arrivals down from ${percent(base.bunched)} to ${percent(best.bunched)}.`,
  );
  if (best !== base) {
    const faster = best.speed > base.speed;
    out.push(
      `The held buses averaged ${best.speed.toFixed(1)} km/h and the free ones ${base.speed.toFixed(1)}: ${
        faster
          ? 'holding did not slow the line down here, because buses stuck in a clump are slower still.'
          : 'that is the price of the hold.'
      }`,
    );
  }

  // Where holding made the whole trip longer than leaving the line alone.
  const worse: SweepCell[] = [];
  let total = 0;
  for (let row = 1; row < rows; row++) {
    for (let c = 0; c < columns; c++) {
      total++;
      if (cells[row][c].meanJourney > cells[0][c].meanJourney) worse.push(cells[row][c]);
    }
  }
  if (worse.length === 0) {
    out.push('Holding shortened the door-to-door trip in every cell of the grid.');
  } else {
    const hardest = worse.reduce((a, b) => {
      const da = a.meanJourney - cells[0][setup.demands.indexOf(a.demand)].meanJourney;
      const db = b.meanJourney - cells[0][setup.demands.indexOf(b.demand)].meanJourney;
      return db > da ? b : a;
    });
    const loss = hardest.meanJourney - cells[0][setup.demands.indexOf(hardest.demand)].meanJourney;
    const waitedLonger =
      hardest.meanWait > cells[0][setup.demands.indexOf(hardest.demand)].meanWait;
    out.push(
      `Holding made the door-to-door trip longer than no holding in ${worse.length} of ${total} cells, most of all at ${int(hardest.demand)} riders an hour with a threshold of ${at(hardest.threshold)}, by ${min(loss)} min: ${
        waitedLonger
          ? 'the buses stand at so many stops that the line can no longer carry its riders, and the wait grows as well.'
          : 'the riders wait a little less at the stop and then sit on a bus that is standing still.'
      }`,
    );
  }
  return out.join(' ');
}

// Wiring

function togglePlay(): void {
  if (now() >= seconds()) {
    const reduced = reducedMotion.matches;
    reset();
    if (reduced) {
      // An explicit replay is a request for motion.
      lanes = state.strategies.map((strategy) => createLane(params, strategy));
      target = 0;
      playing = true;
    }
  } else {
    playing = !playing;
  }
  dirty = true;
  syncChrome();
}

function restart(): void {
  reset();
  syncChrome();
}

function finish(): void {
  advanceTo(seconds(), Infinity);
  target = seconds();
  playing = false;
  dirty = true;
  syncChrome();
}

function stepOnce(): void {
  playing = false;
  advanceTo(Math.min(seconds(), now() + 60), Infinity);
  target = now();
  dirty = true;
  syncChrome();
}

function changeSpeed(direction: number): void {
  const index = SPEEDS.indexOf(state.speed as (typeof SPEEDS)[number]);
  state.speed = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, index + direction))];
  changed('display');
}

function delayNow(): void {
  if (now() >= seconds()) return;
  // The time already simulated is untouched, so the run does not start over, and the link
  // reproduces it because the moment of the delay goes into the settings.
  state.delay = { ...state.delay, on: true, at: now() / 60 };
  params.delay = paramsOf(state).delay;
  controls.sync();
  dirty = true;
  scheduleUrl();
}

function cycleStrategy(lane: number): void {
  const index = STRATEGIES.indexOf(state.strategies[lane]);
  state.strategies[lane] = STRATEGIES[(index + 1) % STRATEGIES.length] as Strategy;
  controls.sync();
  changed('model');
}

function newSeed(): void {
  state.seed = Math.floor(Math.random() * 1000000);
  changed('model');
}

function runSweepNow(): void {
  sweepSeen = true;
  startSweep();
}

playButton.addEventListener('click', togglePlay);
$('restart').addEventListener('click', restart);
finishButton.addEventListener('click', finish);
$('slower').addEventListener('click', () => changeSpeed(-1));
$('faster').addEventListener('click', () => changeSpeed(1));
delayButton.addEventListener('click', delayNow);
$('reseed').addEventListener('click', newSeed);
$('sweep-run').addEventListener('click', runSweepNow);

seedInput.addEventListener('change', () => {
  const value = Math.round(Number(seedInput.value));
  if (Number.isFinite(value)) {
    state.seed = Math.min(999999, Math.max(0, value));
    changed('model');
  }
});

sweepCount.addEventListener('change', () => {
  state.sweepRuns = Number(sweepCount.value);
  syncChrome();
  scheduleUrl();
  runSweepNow();
});

sweepStrategy.addEventListener('change', () => {
  state.sweepStrategy = sweepStrategy.value === 'twoway' ? 'twoway' : 'headway';
  syncChrome();
  scheduleUrl();
  runSweepNow();
});

document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((button) => {
  button.addEventListener('click', () => {
    const next = cloneState(DEFAULT_STATE);
    next.sweepRuns = state.sweepRuns;
    next.sweepStrategy = state.sweepStrategy;
    PRESETS[button.dataset.preset!]?.(next);
    state = next;
    controls.sync();
    changed('model');
  });
});

$('reset').addEventListener('click', () => {
  state = cloneState(DEFAULT_STATE);
  controls.sync();
  changed('model');
});

const copyButton = $<HTMLButtonElement>('copy-link');
copyButton.addEventListener('click', async () => {
  const query = encodeState(state);
  const url = `${window.location.origin}${window.location.pathname}?${query}`;
  try {
    await navigator.clipboard.writeText(url);
    copyButton.textContent = 'Link copied';
  } catch {
    // Without clipboard access the link is still in the address bar.
    history.replaceState(null, '', `?${query}`);
    copyButton.textContent = 'Link is in the address bar';
  }
  window.setTimeout(() => (copyButton.textContent = 'Copy link to this setup'), 1800);
});

const shortcuts = $<HTMLDialogElement>('shortcuts');
$('shortcuts-open').addEventListener('click', () => shortcuts.showModal());

const toggleTheme = initTheme(() => {
  palette = readPalette();
  $('theme-label').textContent =
    document.documentElement.dataset.theme === 'dark' ? 'Light' : 'Dark';
  dirty = true;
  lastWaits = 0;
  if (lanes.length > 0) sweepView.redraw(palette);
});
$('theme-toggle').addEventListener('click', toggleTheme);

document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || shortcuts.open) return;
  const targetElement = event.target as HTMLElement;
  if (targetElement.closest('input, select, textarea')) return;
  // A focused button already acts on Space.
  if (event.key === ' ' && targetElement.closest('button, summary, a')) return;
  const actions: Record<string, () => void> = {
    ' ': togglePlay,
    '[': () => changeSpeed(-1),
    ']': () => changeSpeed(1),
    '.': stepOnce,
    r: restart,
    s: finish,
    d: delayNow,
    n: newSeed,
    m: runSweepNow,
    t: toggleTheme,
    '1': () => cycleStrategy(0),
    '2': () => cycleStrategy(1),
    '3': () => cycleStrategy(2),
    '?': () => shortcuts.showModal(),
  };
  const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!action) return;
  event.preventDefault();
  action();
});

// The settings are a rail on wide screens and a folded section on narrow ones.
const wide = window.matchMedia('(min-width: 62rem)');
const details = $<HTMLDetailsElement>('settings-details');
details.open = wide.matches;
wide.addEventListener('change', (event) => (details.open = event.matches));

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches && playing) finish();
});

new ResizeObserver(() => {
  dirty = true;
  lastWaits = 0;
  sweepView.redraw(palette);
}).observe($('lanes'));

// The sweep costs a few hundred runs of three hours each; it waits until someone looks.
new IntersectionObserver(
  (entries, observer) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect();
      if (!sweepSeen) runSweepNow();
    }
  },
  { rootMargin: '0px 0px -15% 0px' },
).observe($('sweep-grid'));

reset();
syncChrome();
document.fonts.ready.then(() => {
  dirty = true;
  lastWaits = 0;
  sweepView.redraw(palette);
});
lastFrame = performance.now();
requestAnimationFrame(frame);
