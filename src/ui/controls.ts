import { plannedLoad, scheduledCycle } from '../sim';
import { duration, int, minutes, percent } from './format';
import { CONTROL_EVERY, HOURS, LIMITS, paramsOf, type AppState } from './state';

/** 'model' changes need a new run; 'display' changes only a redraw. */
export type ChangeKind = 'model' | 'display';

interface FieldBase {
  id: string;
  label: string;
  hint?: (state: AppState) => string;
  disabled?: (state: AppState) => boolean;
  kind?: ChangeKind;
}

interface RangeField extends FieldBase {
  type: 'range';
  min: number;
  max: number | ((state: AppState) => number);
  step: number;
  get: (state: AppState) => number;
  set: (state: AppState, value: number) => void;
  format: (value: number, state: AppState) => string;
}

interface StopsField extends FieldBase {
  type: 'stops';
  stops: readonly number[];
  get: (state: AppState) => number;
  set: (state: AppState, value: number) => void;
  format: (value: number, state: AppState) => string;
}

interface ToggleField extends FieldBase {
  type: 'toggle';
  get: (state: AppState) => boolean;
  set: (state: AppState, value: boolean) => void;
}

type Field = RangeField | StopsField | ToggleField;

interface Group {
  legend: string;
  note?: string;
  fields: Field[];
}

const uses = (state: AppState, ...names: string[]) =>
  state.strategies.some((strategy) => names.includes(strategy));

function planHint(state: AppState): string {
  const cycle = scheduledCycle(paramsOf(state));
  if (!Number.isFinite(cycle) || cycle > 6 * 3600) {
    return 'More riders than these buses can carry: the planned lap never closes.';
  }
  return `Planned lap ${minutes(cycle, 0)}, a bus every ${minutes(cycle / state.buses)}.`;
}

const GROUPS: Group[] = [
  {
    legend: 'The line',
    fields: [
      {
        type: 'range',
        id: 'buses',
        label: 'Buses',
        min: LIMITS.buses[0],
        max: LIMITS.buses[1],
        step: 1,
        get: (s) => s.buses,
        set: (s, v) => (s.buses = v),
        format: (v) => int(v),
        hint: planHint,
      },
      {
        type: 'range',
        id: 'stops',
        label: 'Stops',
        min: LIMITS.stops[0],
        max: LIMITS.stops[1],
        step: 1,
        get: (s) => s.stops,
        set: (s, v) => (s.stops = v),
        format: (v) => int(v),
      },
      {
        type: 'range',
        id: 'km',
        label: 'Loop length',
        min: LIMITS.loopKm[0],
        max: LIMITS.loopKm[1],
        step: 1,
        get: (s) => s.loopKm,
        set: (s, v) => (s.loopKm = v),
        format: (v) => `${v} km`,
      },
      {
        type: 'range',
        id: 'kmh',
        label: 'Speed between stops',
        min: LIMITS.speedKmh[0],
        max: LIMITS.speedKmh[1],
        step: 1,
        get: (s) => s.speedKmh,
        set: (s, v) => (s.speedKmh = v),
        format: (v) => `${v} km/h`,
      },
      {
        type: 'stops',
        id: 'hours',
        label: 'Service simulated',
        stops: HOURS,
        get: (s) => s.hours,
        set: (s, v) => (s.hours = v),
        format: (v) => `${v} h`,
      },
    ],
  },
  {
    legend: 'Riders',
    fields: [
      {
        type: 'range',
        id: 'riders',
        label: 'Riders per hour',
        min: LIMITS.demand[0],
        max: LIMITS.demand[1],
        step: 50,
        get: (s) => s.demand,
        set: (s, v) => (s.demand = v),
        format: (v) => int(v),
        hint: (s) =>
          s.demand === 0
            ? 'Nobody rides. Nothing disturbs the buses except the road.'
            : `About ${plannedLoad(paramsOf(s)).toFixed(0)} on board each bus if the line ran to plan.`,
      },
      {
        type: 'range',
        id: 'board',
        label: 'Boarding time per rider',
        min: LIMITS.boardTime[0],
        max: LIMITS.boardTime[1],
        step: 0.5,
        get: (s) => s.boardTime,
        set: (s, v) => (s.boardTime = v),
        format: (v) => `${v.toFixed(1)} s`,
      },
      {
        type: 'range',
        id: 'cap',
        label: 'Bus capacity',
        min: LIMITS.capacity[0],
        max: LIMITS.capacity[1],
        step: 5,
        get: (s) => s.capacity,
        set: (s, v) => (s.capacity = v),
        format: (v) => int(v),
      },
      {
        type: 'toggle',
        id: 'rush',
        label: 'Rush-hour pulse',
        get: (s) => s.rush.on,
        set: (s, v) => (s.rush.on = v),
      },
      {
        type: 'range',
        id: 'rx',
        label: 'Peak demand',
        min: LIMITS.rushFactor[0],
        max: LIMITS.rushFactor[1],
        step: 0.25,
        get: (s) => s.rush.factor,
        set: (s, v) => (s.rush.factor = v),
        format: (v) => `× ${v.toFixed(2)}`,
        disabled: (s) => !s.rush.on,
      },
      {
        type: 'range',
        id: 'rt',
        label: 'Peak at',
        min: 0,
        max: (s) => s.hours * 60,
        step: 5,
        get: (s) => s.rush.at,
        set: (s, v) => (s.rush.at = v),
        format: (v) => duration(v * 60),
        disabled: (s) => !s.rush.on,
      },
      {
        type: 'range',
        id: 'rw',
        label: 'Width of the pulse',
        min: LIMITS.rushWidth[0],
        max: LIMITS.rushWidth[1],
        step: 1,
        get: (s) => s.rush.width,
        set: (s, v) => (s.rush.width = v),
        format: (v) => `± ${v} min`,
        disabled: (s) => !s.rush.on,
      },
    ],
  },
  {
    legend: 'The road',
    fields: [
      {
        type: 'range',
        id: 'cv',
        label: 'Travel-time variability',
        min: LIMITS.variability[0],
        max: LIMITS.variability[1],
        step: 0.02,
        get: (s) => s.variability,
        set: (s, v) => (s.variability = v),
        format: (v) => percent(v),
        hint: (s) =>
          s.variability === 0
            ? 'Every run between two stops takes exactly the same time.'
            : 'Spread of the running time between two stops, around the same average.',
      },
      {
        type: 'range',
        id: 'lights',
        label: 'Traffic lights',
        min: LIMITS.lights[0],
        max: (s) => Math.min(LIMITS.lights[1], s.stops),
        step: 1,
        get: (s) => s.lights,
        set: (s, v) => (s.lights = v),
        format: (v) => int(v),
      },
      {
        type: 'range',
        id: 'cycle',
        label: 'Signal cycle',
        min: LIMITS.lightCycle[0],
        max: LIMITS.lightCycle[1],
        step: 10,
        get: (s) => s.lightCycle,
        set: (s, v) => (s.lightCycle = v),
        format: (v) => `${v} s`,
        disabled: (s) => s.lights === 0,
      },
    ],
  },
  {
    legend: 'Holding',
    note: 'A held bus waits at a control stop with its doors open.',
    fields: [
      {
        type: 'range',
        id: 'hold',
        label: 'Holding threshold',
        min: LIMITS.holdThreshold[0],
        max: LIMITS.holdThreshold[1],
        step: 0.05,
        get: (s) => s.holdThreshold,
        set: (s, v) => (s.holdThreshold = v),
        format: (v) => `× ${v.toFixed(2)}`,
        disabled: (s) => !uses(s, 'headway', 'twoway'),
        hint: (s) => {
          const headway = scheduledCycle(paramsOf(s)) / s.buses;
          return Number.isFinite(headway) && headway < 3600
            ? `Hold to a headway: wait until ${minutes(s.holdThreshold * headway)} after the bus in front left.`
            : '';
        },
      },
      {
        type: 'range',
        id: 'max',
        label: 'Longest hold',
        min: LIMITS.maxHold[0],
        max: LIMITS.maxHold[1],
        step: 15,
        get: (s) => s.maxHold,
        set: (s, v) => (s.maxHold = v),
        format: (v) => `${v} s`,
        disabled: (s) => !uses(s, 'headway', 'twoway', 'timetable'),
      },
      {
        type: 'stops',
        id: 'every',
        label: 'Control stops',
        stops: CONTROL_EVERY,
        get: (s) => s.controlEvery,
        set: (s, v) => (s.controlEvery = v),
        format: (v) => (v === 1 ? 'every stop' : v === 2 ? 'every 2nd' : `every ${v}th`),
        disabled: (s) => !uses(s, 'headway', 'twoway', 'timetable'),
      },
      {
        type: 'range',
        id: 'slack',
        label: 'Timetable slack',
        min: LIMITS.slack[0],
        max: LIMITS.slack[1],
        step: 0.01,
        get: (s) => s.slack,
        set: (s, v) => (s.slack = v),
        format: (v) => percent(v),
        disabled: (s) => !uses(s, 'timetable'),
        hint: (s) => (uses(s, 'timetable') ? 'Padding on top of the planned lap time.' : ''),
      },
    ],
  },
  {
    legend: 'Boarding limits',
    note: 'A late bus with another close behind leaves riders for that one.',
    fields: [
      {
        type: 'range',
        id: 'late',
        label: 'Late above',
        min: LIMITS.lateThreshold[0],
        max: LIMITS.lateThreshold[1],
        step: 0.05,
        get: (s) => s.lateThreshold,
        set: (s, v) => (s.lateThreshold = v),
        format: (v) => `× ${v.toFixed(2)}`,
        disabled: (s) => !uses(s, 'limit'),
      },
      {
        type: 'range',
        id: 'limit',
        label: 'Riders a late bus takes per stop',
        min: LIMITS.boardLimit[0],
        max: LIMITS.boardLimit[1],
        step: 1,
        get: (s) => s.boardLimit,
        set: (s, v) => (s.boardLimit = v),
        format: (v) => (v === 0 ? 'none' : int(v)),
        disabled: (s) => !uses(s, 'limit'),
        hint: (s) => (s.boardLimit === 0 ? 'It only lets people off.' : ''),
      },
    ],
  },
  {
    legend: 'Delay one bus',
    note: 'The same bus stands still in all three lanes.',
    fields: [
      {
        type: 'toggle',
        id: 'delay',
        label: 'Scheduled',
        get: (s) => s.delay.on,
        set: (s, v) => (s.delay.on = v),
      },
      {
        type: 'range',
        id: 'db',
        label: 'Bus',
        min: 1,
        max: (s) => s.buses,
        step: 1,
        get: (s) => s.delay.bus,
        set: (s, v) => (s.delay.bus = v),
        format: (v) => `no. ${v}`,
      },
      {
        type: 'range',
        id: 'ds',
        label: 'Stands still for',
        min: LIMITS.delayAmount[0],
        max: LIMITS.delayAmount[1],
        step: 30,
        get: (s) => s.delay.amount,
        set: (s, v) => (s.delay.amount = v),
        format: (v) => duration(v),
      },
      {
        type: 'range',
        id: 'dt',
        label: 'From',
        min: 0,
        max: (s) => s.hours * 60,
        step: 1,
        get: (s) => Math.round(s.delay.at),
        set: (s, v) => (s.delay.at = v),
        format: (v) => duration(v * 60),
        disabled: (s) => !s.delay.on,
      },
    ],
  },
];

export interface Controls {
  /** Brings every input in line with the state, after a preset or a reset. */
  sync(): void;
}

export function buildControls(
  form: HTMLFormElement,
  state: () => AppState,
  onChange: (kind: ChangeKind) => void,
): Controls {
  const syncers: Array<() => void> = [];

  for (const group of GROUPS) {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = group.legend;
    fieldset.append(legend);
    if (group.note) {
      const note = document.createElement('p');
      note.className = 'group-note';
      note.textContent = group.note;
      fieldset.append(note);
    }

    for (const field of group.fields) {
      const wrap = document.createElement('div');
      wrap.className = field.type === 'toggle' ? 'field field-toggle' : 'field';
      const id = `set-${field.id}`;
      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = field.label;
      const fire = () => {
        onChange(field.kind ?? 'model');
        syncAll();
      };

      if (field.type === 'toggle') {
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = id;
        input.addEventListener('change', () => {
          field.set(state(), input.checked);
          fire();
        });
        wrap.append(input, label);
        syncers.push(() => {
          input.checked = field.get(state());
          input.disabled = field.disabled?.(state()) ?? false;
        });
      } else {
        const output = document.createElement('output');
        output.htmlFor.add(id);
        const input = document.createElement('input');
        input.type = 'range';
        input.id = id;
        const stops = field.type === 'stops' ? field.stops : null;
        const read = () => (stops ? stops[Number(input.value)] : Number(input.value));
        input.addEventListener('input', () => {
          field.set(state(), read());
          fire();
        });
        wrap.append(label, output, input);
        syncers.push(() => {
          const s = state();
          const value = field.get(s);
          if (stops) {
            input.min = '0';
            input.max = String(stops.length - 1);
            input.step = '1';
            input.value = String(Math.max(0, stops.indexOf(value)));
          } else if (field.type === 'range') {
            input.min = String(field.min);
            input.max = String(typeof field.max === 'function' ? field.max(s) : field.max);
            input.step = String(field.step);
            input.value = String(value);
          }
          input.disabled = field.disabled?.(s) ?? false;
          output.textContent = field.format(value, s);
          input.setAttribute('aria-valuetext', output.textContent);
        });
      }

      if (field.hint) {
        const hint = document.createElement('p');
        hint.className = 'hint';
        wrap.append(hint);
        syncers.push(() => {
          hint.textContent = field.hint!(state());
          hint.hidden = hint.textContent === '';
        });
      }
      fieldset.append(wrap);
    }
    form.append(fieldset);
  }

  function syncAll() {
    for (const sync of syncers) sync();
  }
  syncAll();
  return { sync: syncAll };
}
