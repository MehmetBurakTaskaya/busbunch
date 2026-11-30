import {
  BUNCH_SHARE,
  ROLL_STEP,
  SAMPLE,
  STRATEGIES,
  busViews,
  gapsAhead,
  inSystem,
  isControlStop,
  lightStates,
  waitingAt,
  type Lane,
  type Strategy,
  type Summary,
} from '../sim';
import { clock, int, min, percent } from './format';
import { STRATEGY_NAMES } from './state';
import { fitCanvas, mix, withAlpha, type Palette } from './theme';

export interface LaneDrawOptions {
  /** Length of the service being simulated, seconds. */
  seconds: number;
  /** Top of the headway-variation chart, shared by the three lanes. */
  cvMax: number;
  summary: Summary;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const LOAD_CLASSES = 5;

export class LaneView {
  readonly root: HTMLElement;
  private readonly select: HTMLSelectElement;
  private readonly result: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly note: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly layer = document.createElement('canvas');
  private layerLane: Lane | null = null;
  private layerKey = '';
  private layerDone = 0;

  constructor(index: number, onStrategy: (strategy: Strategy) => void) {
    this.root = document.createElement('article');
    this.root.className = 'lane';

    const head = document.createElement('div');
    head.className = 'lane-head';
    const pick = document.createElement('label');
    pick.className = 'lane-pick';
    this.select = document.createElement('select');
    this.select.setAttribute('aria-label', `How lane ${index + 1} is run`);
    for (const strategy of STRATEGIES) {
      this.select.append(new Option(STRATEGY_NAMES[strategy], strategy));
    }
    this.select.addEventListener('change', () => onStrategy(this.select.value as Strategy));
    pick.append(this.select);

    const result = document.createElement('p');
    result.className = 'lane-result';
    this.result = document.createElement('strong');
    this.detail = document.createElement('span');
    result.append(this.result, this.detail);
    head.append(pick, result);

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'lane-canvas';
    this.canvas.setAttribute('role', 'img');
    this.note = document.createElement('p');
    this.note.className = 'lane-note';
    this.root.append(head, this.canvas, this.note);
  }

  setStrategy(strategy: Strategy): void {
    this.select.value = strategy;
  }

  draw(lane: Lane, palette: Palette, options: LaneDrawOptions): void {
    const width = this.canvas.clientWidth;
    if (width === 0) return;
    const wide = width >= 620;
    const height = wide ? 286 : 424;
    const ctx = fitCanvas(this.canvas, width, height);
    ctx.clearRect(0, 0, width, height);
    ctx.font = `500 11px ${palette.fontSans}`;
    ctx.textBaseline = 'middle';

    const ring = wide ? { cx: 100, cy: 100, r: 66 } : { cx: 78, cy: 84, r: 52 };
    const strip: Box = wide
      ? { x: 18, y: 222, w: 164, h: 50 }
      : { x: 168, y: 46, w: width - 168 - 14, h: 60 };
    const plotX = wide ? 240 : 36;
    const plot: Box = wide
      ? { x: plotX, y: 20, w: width - plotX - 14, h: 162 }
      : { x: plotX, y: 186, w: width - plotX - 12, h: 140 };
    const roll: Box = { x: plot.x, y: plot.y + plot.h + 38, w: plot.w, h: 44 };

    this.drawRing(ctx, lane, palette, ring);
    this.drawStrip(ctx, lane, palette, strip);
    this.drawDiagram(ctx, lane, palette, plot, options.seconds);
    this.drawRoll(ctx, lane, palette, roll, options);
    this.describe(lane, options.summary);
  }

  private loadColour(palette: Palette, share: number): string {
    return mix(palette.loadLow, palette.loadHigh, share);
  }

  private drawRing(
    ctx: CanvasRenderingContext2D,
    lane: Lane,
    palette: Palette,
    ring: { cx: number; cy: number; r: number },
  ): void {
    const p = lane.params;
    const { cx, cy, r } = ring;
    const angle = (position: number) => -Math.PI / 2 + (2 * Math.PI * position) / p.loopKm;
    const holding = lane.strategy !== 'none' && lane.strategy !== 'limit';

    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 2 * Math.PI);
    ctx.stroke();

    const maxQueue = r > 60 ? 24 : 18;
    for (let s = 0; s < p.stops; s++) {
      const a = angle((s * p.loopKm) / p.stops);
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const control = holding && isControlStop(p, s);
      ctx.strokeStyle = control ? palette.hold : palette.muted;
      ctx.lineWidth = control ? 2.5 : 1.25;
      ctx.beginPath();
      ctx.moveTo(cx + cos * (r - 5), cy + sin * (r - 5));
      ctx.lineTo(cx + cos * (r + 5), cy + sin * (r + 5));
      ctx.stroke();

      const waiting = waitingAt(lane, s);
      if (waiting > 0) {
        // The square root keeps a queue of sixty from running off the canvas.
        const length = Math.min(maxQueue, 2.4 * Math.sqrt(waiting));
        ctx.strokeStyle = palette.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + cos * (r + 9), cy + sin * (r + 9));
        ctx.lineTo(cx + cos * (r + 9 + length), cy + sin * (r + 9 + length));
        ctx.stroke();
      }
    }

    for (const light of lightStates(lane)) {
      const a = angle(light.position);
      const x = cx + Math.cos(a) * (r - 11);
      const y = cy + Math.sin(a) * (r - 11);
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, 2 * Math.PI);
      if (light.green) {
        ctx.strokeStyle = palette.muted;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillStyle = palette.accent;
        ctx.fill();
      }
    }

    const size = r > 60 ? 6.5 : 5.5;
    for (const bus of busViews(lane)) {
      const a = angle(bus.position);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (bus.holding || bus.stuck || bus.limited) {
        ctx.strokeStyle = bus.holding ? palette.hold : palette.accent;
        ctx.lineWidth = 2;
        ctx.setLineDash(bus.limited ? [3, 2] : []);
        ctx.beginPath();
        ctx.arc(x, y, size + 3.5, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.arc(x, y, size, 0, 2 * Math.PI);
      ctx.fillStyle = this.loadColour(palette, bus.load / p.capacity);
      ctx.fill();
      ctx.strokeStyle = palette.surface;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const waiting = inSystem(lane).waiting;
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.ink;
    ctx.font = `700 ${r > 60 ? 24 : 20}px ${palette.fontSans}`;
    ctx.fillText(int(waiting), cx, cy - 5);
    ctx.fillStyle = palette.muted;
    ctx.font = `500 11px ${palette.fontSans}`;
    ctx.fillText('waiting', cx, cy + 13);
  }

  /** The loop cut open at bus 1: where each bus is relative to it, and how full. */
  private drawStrip(ctx: CanvasRenderingContext2D, lane: Lane, palette: Palette, box: Box): void {
    const p = lane.params;
    const gaps = gapsAhead(lane);
    const base = box.y + box.h - 9;
    const tall = box.h - 26;
    const even = p.loopKm / p.buses;

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.muted;
    ctx.font = `500 11px ${palette.fontSans}`;
    ctx.fillText('Gaps and loads, bus by bus', box.x, box.y - 12);

    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k <= p.buses; k++) {
      const x = Math.round(box.x + (k / p.buses) * box.w) + 0.5;
      ctx.moveTo(x, base + 6);
      ctx.lineTo(x, base + 10);
    }
    ctx.stroke();

    const bar = Math.max(2.5, Math.min(5, (box.w / p.buses) * 0.4));
    let along = 0;
    for (let i = 0; i <= p.buses; i++) {
      const bus = lane.buses[i % p.buses];
      const x = box.x + (along / p.loopKm) * box.w;
      if (i < p.buses) {
        const next = box.x + ((along + gaps[i]) / p.loopKm) * box.w;
        const close = gaps[i] < BUNCH_SHARE * even;
        ctx.strokeStyle = close ? palette.accent : palette.muted;
        ctx.lineWidth = close ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(x, base + 2.5);
        ctx.lineTo(Math.max(next, x + (close ? 3 : 0)), base + 2.5);
        ctx.stroke();
        along += gaps[i];
      }
      const share = bus.load / p.capacity;
      const h = 3 + (tall - 3) * share;
      // The first bus closes the loop on the right, drawn faintly the second time.
      ctx.globalAlpha = i === p.buses ? 0.4 : 1;
      ctx.fillStyle = this.loadColour(palette, share);
      ctx.fillRect(x - bar / 2, base - h, bar, h);
      ctx.strokeStyle = withAlpha(palette.ink, 0.5);
      ctx.lineWidth = 0.75;
      ctx.strokeRect(x - bar / 2, base - h, bar, h);
      ctx.globalAlpha = 1;
    }
  }

  /**
   * The bus lines are kept on a canvas of their own and only the new piece is added each
   * frame; redrawing six hours of twenty buses sixty times a second is too much.
   */
  private extendLines(lane: Lane, palette: Palette, box: Box, seconds: number): void {
    const p = lane.params;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const key = `${box.w}/${box.h}/${ratio}/${seconds}/${palette.loadLow}/${palette.loadHigh}`;
    if (lane !== this.layerLane || key !== this.layerKey) {
      this.layerLane = lane;
      this.layerKey = key;
      this.layerDone = 0;
      this.layer.width = Math.max(1, Math.round(box.w * ratio));
      this.layer.height = Math.max(1, Math.round(box.h * ratio));
    }
    const samples = lane.trackPos[0]?.length ?? 0;
    // More than two points per pixel adds work and no detail.
    const stride = Math.max(1, Math.floor(((seconds / SAMPLE) * 0.5) / Math.max(1, box.w)));
    const last = Math.floor((samples - 1) / stride) * stride;
    if (last <= this.layerDone) return;

    const ctx = this.layer.getContext('2d')!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const paths = Array.from({ length: LOAD_CLASSES }, () => new Path2D());
    const xOf = (k: number) => ((k * SAMPLE) / seconds) * box.w;
    const yOf = (position: number) => box.h - (position / p.loopKm) * box.h;
    for (let i = 0; i < p.buses; i++) {
      const positions = lane.trackPos[i];
      const loads = lane.trackLoad[i];
      for (let k = this.layerDone + stride; k <= last; k += stride) {
        const a = positions[k - stride];
        const b = positions[k];
        // A bus that has gone round starts again at the bottom; the jump is not drawn.
        if (b < a) continue;
        const share = Math.max(loads[k - stride], loads[k]) / p.capacity;
        const path = paths[Math.min(LOAD_CLASSES - 1, Math.floor(share * LOAD_CLASSES))];
        path.moveTo(xOf(k - stride), yOf(a));
        path.lineTo(xOf(k), yOf(b));
      }
    }
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    paths.forEach((path, c) => {
      ctx.strokeStyle = this.loadColour(palette, (c + 0.5) / LOAD_CLASSES);
      ctx.stroke(path);
    });
    this.layerDone = last;
  }

  private timeAxis(
    ctx: CanvasRenderingContext2D,
    palette: Palette,
    box: Box,
    seconds: number,
    labels: boolean,
  ): void {
    const stepMinutes = seconds > 4 * 3600 ? 60 : seconds > 3600 || box.w < 420 ? 30 : 15;
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1;
    ctx.fillStyle = palette.muted;
    ctx.font = `500 11px ${palette.fontSans}`;
    ctx.textAlign = 'center';
    ctx.beginPath();
    for (let t = 0; t <= seconds + 1; t += stepMinutes * 60) {
      const x = Math.round(box.x + (t / seconds) * box.w) + 0.5;
      ctx.moveTo(x, box.y);
      ctx.lineTo(x, box.y + box.h);
      if (labels) {
        ctx.textAlign = t === 0 ? 'left' : t >= seconds ? 'right' : 'center';
        ctx.fillText(clock(t), t === 0 ? box.x : Math.min(x, box.x + box.w), box.y + box.h + 11);
      }
    }
    ctx.stroke();
  }

  /** Position against time, one line per bus. Lines that meet are buses that have bunched. */
  private drawDiagram(
    ctx: CanvasRenderingContext2D,
    lane: Lane,
    palette: Palette,
    box: Box,
    seconds: number,
  ): void {
    const p = lane.params;
    const L = p.loopKm;
    this.timeAxis(ctx, palette, box, seconds, true);

    ctx.strokeStyle = palette.muted;
    ctx.lineWidth = 1;
    ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w, box.h);
    ctx.fillStyle = palette.muted;
    ctx.textAlign = 'right';
    ctx.fillText(`${L} km`, box.x - 5, box.y + 5);
    ctx.fillText('0', box.x - 5, box.y + box.h - 4);

    const r = p.rush;
    if (r) {
      const from = Math.max(0, r.at - r.width);
      const to = Math.min(seconds, r.at + r.width);
      if (to > from) {
        ctx.fillStyle = withAlpha(palette.ink, 0.08);
        const x = box.x + (from / seconds) * box.w;
        ctx.fillRect(x, box.y, ((to - from) / seconds) * box.w, box.h);
        ctx.fillStyle = palette.muted;
        ctx.textAlign = 'left';
        ctx.fillText('rush', x + 3, box.y - 8);
      }
    }

    const samples = lane.trackPos[0]?.length ?? 0;
    const xOf = (k: number) => box.x + ((k * SAMPLE) / seconds) * box.w;
    const yOf = (position: number) => box.y + box.h - (position / L) * box.h;
    this.extendLines(lane, palette, box, seconds);
    ctx.drawImage(this.layer, box.x, box.y, box.w, box.h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
    const d = p.delay;
    if (d && d.at <= lane.time) {
      const k = Math.min(samples - 1, Math.round(d.at / SAMPLE));
      const x = xOf(k);
      const y = yOf(lane.trackPos[d.bus][k]);
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = palette.surface;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();

    if (lane.time < seconds) {
      const x = Math.round(box.x + (lane.time / seconds) * box.w) + 0.5;
      ctx.strokeStyle = palette.ink;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, box.y);
      ctx.lineTo(x, box.y + box.h);
      ctx.stroke();
    }
  }

  /** How uneven the headways of the last quarter of an hour were, over time. */
  private drawRoll(
    ctx: CanvasRenderingContext2D,
    lane: Lane,
    palette: Palette,
    box: Box,
    options: LaneDrawOptions,
  ): void {
    const { seconds, cvMax } = options;
    this.timeAxis(ctx, palette, box, seconds, false);
    ctx.strokeStyle = palette.muted;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(box.x, box.y + box.h + 0.5);
    ctx.lineTo(box.x + box.w, box.y + box.h + 0.5);
    ctx.stroke();

    ctx.fillStyle = palette.muted;
    ctx.textAlign = 'left';
    ctx.fillText('Headway variation (CV), last 15 min', box.x, box.y - 10);
    ctx.textAlign = 'right';
    ctx.fillText(cvMax.toFixed(1), box.x - 5, box.y + 4);
    ctx.fillText('0', box.x - 5, box.y + box.h - 3);

    const series = lane.rollCv;
    if (series.length === 0) return;
    const xOf = (k: number) => box.x + (((k + 1) * ROLL_STEP) / seconds) * box.w;
    const yOf = (cv: number) => box.y + box.h - Math.min(1, cv / cvMax) * box.h;
    ctx.beginPath();
    ctx.moveTo(box.x, box.y + box.h);
    for (let k = 0; k < series.length; k++) ctx.lineTo(xOf(k), yOf(series[k]));
    ctx.lineTo(xOf(series.length - 1), box.y + box.h);
    ctx.closePath();
    ctx.fillStyle = withAlpha(palette.ink, 0.1);
    ctx.fill();
    ctx.beginPath();
    for (let k = 0; k < series.length; k++) {
      if (k === 0) ctx.moveTo(xOf(k), yOf(series[k]));
      else ctx.lineTo(xOf(k), yOf(series[k]));
    }
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  private describe(lane: Lane, summary: Summary): void {
    const p = lane.params;
    if (summary.boarded === 0) {
      this.result.textContent = 'No riders yet';
      this.result.dataset.state = 'idle';
    } else {
      this.result.textContent = `${min(summary.meanWait)} min wait`;
      this.result.dataset.state = 'running';
    }
    this.detail.textContent =
      summary.headways < 2
        ? ''
        : `headway CV ${summary.headwayCv.toFixed(2)}, ${percent(summary.bunched)} bunched, ${summary.speed.toFixed(1)} km/h`;

    const buses = busViews(lane);
    const loads = buses.map((bus) => bus.load);
    const parts = [
      `fullest bus ${Math.max(...loads)} of ${p.capacity}, emptiest ${Math.min(...loads)}`,
    ];
    const holding = buses.filter((bus) => bus.holding).length;
    const limited = buses.filter((bus) => bus.limited).length;
    if (holding > 0) parts.push(`${holding} held`);
    if (limited > 0) parts.push(`${limited} limiting`);
    if (lane.leftBehind > 0) parts.push(`${int(lane.leftBehind)} left at a stop so far`);
    this.note.textContent = parts.join(', ');
    this.canvas.setAttribute(
      'aria-label',
      `${STRATEGY_NAMES[lane.strategy]} at ${clock(lane.time)}: ${this.result.textContent}, ${this.detail.textContent}`,
    );
  }
}
