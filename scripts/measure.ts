/**
 * Prints the figures quoted in the README.
 * Usage: npm run measure -- [seeds per case]
 */
import {
  headwayCv,
  runLane,
  scheduledCycle,
  summarise,
  type Lane,
  type Params,
  type Strategy,
} from '../src/sim';

const seeds = Number(process.argv[2] ?? 20);
const HOUR = 3600;

const DEFAULTS: Params = {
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

const title = (text: string) => console.log(`\n${text}\n${'-'.repeat(text.length)}`);
const pad = (text: string | number, width: number) => String(text).padStart(width);
const f = (x: number, digits = 2) => x.toFixed(digits);
const m = (secondsValue: number, digits = 2) => (secondsValue / 60).toFixed(digits);

/** Mean of a measure over the seeds 1964, 1965, ... */
function over(
  params: Params,
  strategy: Strategy,
  hours: number,
  measure: (lane: Lane) => number[],
) {
  const sums: number[] = [];
  for (let k = 0; k < seeds; k++) {
    const lane = runLane({ ...params, seed: params.seed + k }, strategy, hours * HOUR, true);
    measure(lane).forEach((value, i) => (sums[i] = (sums[i] ?? 0) + value / seeds));
  }
  return sums;
}

const plan = scheduledCycle(DEFAULTS);
title(`0. The plan at the defaults (${seeds} seeds per case from 1964)`);
console.log(
  `lap ${m(plan)} min, headway ${m(plan / DEFAULTS.buses)} min, even wait ${m(plan / 16)} min`,
);

title('1. No control: headway CV and bunched share, hour by hour');
console.log(
  'case                    hour 1  hour 2  hour 3  hour 4   bunched h4   wait h1   wait h4',
);
for (const [name, params] of [
  ['defaults', DEFAULTS],
  ['riders only (no lights, cv 0)', { ...DEFAULTS, variability: 0, lights: 0 }],
  ['600 riders an hour', { ...DEFAULTS, demand: 600 }],
] as Array<[string, Params]>) {
  const r = over(params, 'none', 4, (lane) => {
    const hourly = (h: number, pick: 'bunched' | 'meanWait') => {
      // Riders and headways of one clock hour only.
      const from = (h - 1) * HOUR;
      const to = h * HOUR;
      if (pick === 'meanWait') {
        let sum = 0;
        let n = 0;
        lane.waitTimes.forEach((t, i) => {
          if (t > from && t <= to) {
            sum += lane.waits[i];
            n++;
          }
        });
        return n ? sum / n : 0;
      }
      let close = 0;
      let n = 0;
      lane.headwayTimes.forEach((t, i) => {
        if (t > from && t <= to) {
          n++;
          if (lane.headways[i] < 0.25 * lane.headway) close++;
        }
      });
      return n ? close / n : 0;
    };
    return [
      ...[1, 2, 3, 4].map((h) => headwayCv(lane, (h - 1) * HOUR, h * HOUR)),
      hourly(4, 'bunched'),
      hourly(1, 'meanWait'),
      hourly(4, 'meanWait'),
    ];
  });
  console.log(
    `${name.padEnd(30)} ${r
      .slice(0, 4)
      .map((x) => f(x))
      .join('    ')}   ${f(r[4] * 100, 0)}%   ${m(r[5])}   ${m(r[6])}`,
  );
}

title('2. The default three and the other two rules, two hours and six hours');
console.log(
  'rule         hours   wait    p95   formula   CV    bunched  km/h   door-to-door  left behind',
);
for (const hours of [2, 6]) {
  for (const strategy of ['none', 'headway', 'twoway', 'timetable', 'limit'] as Strategy[]) {
    const r = over(DEFAULTS, strategy, hours, (lane) => {
      const s = summarise(lane);
      return [
        s.meanWait,
        s.p95Wait,
        s.formulaWait,
        s.headwayCv,
        s.bunched,
        s.speed,
        s.meanJourney,
        s.leftBehind,
      ];
    });
    console.log(
      `${strategy.padEnd(12)} ${pad(hours, 3)}   ${m(r[0])}  ${pad(m(r[1], 1), 5)}   ${m(r[2])}    ${f(r[3])}   ${pad(f(r[4] * 100, 0), 3)}%   ${f(r[5], 1)}   ${pad(m(r[6], 1), 6)}       ${pad(f(r[7], 0), 5)}`,
    );
  }
}

title('3. The waiting-time formula, large buses so nobody is left behind (4 h)');
console.log('rule         mean H   CV     formula   wait to departure   wait to boarding');
for (const strategy of ['none', 'headway', 'twoway', 'timetable'] as Strategy[]) {
  const r = over({ ...DEFAULTS, capacity: 1000 }, strategy, 4, (lane) => {
    const s = summarise(lane);
    return [
      s.meanHeadway,
      s.headwayCv,
      s.formulaWait,
      lane.waitToDeparture / lane.departed,
      s.meanWait,
    ];
  });
  console.log(
    `${strategy.padEnd(12)} ${m(r[0])}   ${f(r[1])}   ${m(r[2])}      ${m(r[3])}               ${m(r[4])}`,
  );
}

title('4. Leader and follower of a pair less than a tenth of an even gap apart (no control, 2 h)');
{
  let leaders = 0;
  let followers = 0;
  let pairs = 0;
  for (let k = 0; k < seeds; k++) {
    const lane = runLane({ ...DEFAULTS, seed: DEFAULTS.seed + k }, 'none', 2 * HOUR, true);
    const B = DEFAULTS.buses;
    const L = DEFAULTS.loopKm;
    const samples = lane.trackPos[0].length;
    for (let s = 0; s < samples; s += 12) {
      for (let i = 0; i < B; i++) {
        const ahead = (i + 1) % B;
        const gap = (lane.trackPos[ahead][s] - lane.trackPos[i][s] + L) % L;
        if (gap < 0.1 * (L / B)) {
          leaders += lane.trackLoad[ahead][s];
          followers += lane.trackLoad[i][s];
          pairs++;
        }
      }
    }
  }
  console.log(
    `${pairs} pair-minutes: leader ${f(leaders / pairs, 1)} on board, follower ${f(followers / pairs, 1)}, capacity ${DEFAULTS.capacity}`,
  );
}

title('5. Holding threshold against demand, 3 h with the first half hour left out');
for (const strategy of ['headway', 'twoway'] as Strategy[]) {
  for (const demand of [300, 1200, 2400]) {
    console.log(`${strategy}, ${demand} riders an hour`);
    console.log('  threshold   wait   bunched   km/h   ride    door-to-door');
    for (const threshold of [0, 0.6, 0.8, 1, 1.2, 1.4]) {
      const params = { ...DEFAULTS, demand, holdThreshold: threshold };
      const r = over(params, threshold === 0 ? 'none' : strategy, 3, (lane) => {
        const s = summarise(lane, 1800);
        return [s.meanWait, s.bunched, s.speed, s.meanRide, s.meanJourney];
      });
      console.log(
        `  ${threshold === 0 ? 'none' : `x ${f(threshold, 1)}`}      ${pad(m(r[0]), 6)}   ${pad(f(r[1] * 100, 0), 3)}%    ${f(r[2], 1)}   ${m(r[3], 1)}   ${pad(m(r[4], 1), 6)}`,
      );
    }
  }
}

title('6. Timetable slack (3 h, first half hour left out)');
console.log('slack   wait    CV     km/h   door-to-door');
for (const slack of [0, 0.02, 0.05, 0.1, 0.2, 0.3]) {
  const r = over({ ...DEFAULTS, slack }, 'timetable', 3, (lane) => {
    const s = summarise(lane, 1800);
    return [s.meanWait, s.headwayCv, s.speed, s.meanJourney];
  });
  console.log(
    `${pad(f(slack * 100, 0), 3)}%   ${m(r[0])}   ${f(r[1])}   ${f(r[2], 1)}   ${m(r[3], 1)}`,
  );
}

title(
  '7. One bus delayed by two minutes at minute 10, no lights, no variability, 900 riders an hour',
);
console.log('rule         bunched in the second hour, with and without the delay');
for (const strategy of ['none', 'headway', 'twoway'] as Strategy[]) {
  const calm = { ...DEFAULTS, variability: 0, lights: 0, demand: 900 };
  const second = (lane: Lane) => {
    let close = 0;
    let n = 0;
    lane.headwayTimes.forEach((t, i) => {
      if (t > HOUR) {
        n++;
        if (lane.headways[i] < 0.25 * lane.headway) close++;
      }
    });
    return [n ? close / n : 0, headwayCv(lane, HOUR, 2 * HOUR)];
  };
  const a = over({ ...calm, delay: { at: 600, bus: 2, amount: 120 } }, strategy, 2, second);
  const b = over(calm, strategy, 2, second);
  console.log(
    `${strategy.padEnd(12)} ${f(a[0] * 100, 0)}% (CV ${f(a[1])}) with, ${f(b[0] * 100, 0)}% (CV ${f(b[1])}) without`,
  );
}

title('8. How many come together? Buses by the size of their group (no control)');
console.log('A group is a run of buses each less than a quarter of an even gap behind the next.');
console.log('window      alone   in a pair   in a three   in a four or more');
for (const [from, to] of [
  [0, 1],
  [1, 2],
  [3, 4],
  [5, 6],
]) {
  const share = [0, 0, 0, 0];
  let total = 0;
  for (let k = 0; k < seeds; k++) {
    const lane = runLane({ ...DEFAULTS, seed: DEFAULTS.seed + k }, 'none', to * HOUR, true);
    const B = DEFAULTS.buses;
    const L = DEFAULTS.loopKm;
    for (let s = (from * HOUR) / 5; s < (to * HOUR) / 5; s += 12) {
      const close = Array.from({ length: B }, (_, i) => {
        const gap = (lane.trackPos[(i + 1) % B][s] - lane.trackPos[i][s] + L) % L;
        return gap < 0.25 * (L / B);
      });
      // Walk each group from its last bus forward.
      for (let i = 0; i < B; i++) {
        if (close[(i + B - 1) % B] && !close.every(Boolean)) continue;
        let size = 1;
        for (let j = i; close[j % B] && size < B; j++) size++;
        share[Math.min(3, size - 1)] += size;
        total += size;
        if (close.every(Boolean)) break;
      }
    }
  }
  console.log(
    `hour ${to}      ${share.map((x) => pad(f((x / total) * 100, 0) + '%', 6)).join('      ')}`,
  );
}
