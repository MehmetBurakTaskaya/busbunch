import { quantile, waitsSince, type Lane, type Summary } from '../sim';
import { int, min, minutes, percent } from './format';
import { STRATEGY_NAMES } from './state';
import { fitCanvas, withAlpha, type Palette } from './theme';

const BINS = 24;

interface LaneDom {
  title: HTMLElement;
  canvas: HTMLCanvasElement;
  readout: HTMLElement;
  cells: Record<string, HTMLElement>;
}

interface Drawn {
  counts: number[];
  total: number;
  binSeconds: number;
  left: number;
  width: number;
}

const ROWS: Array<[key: string, label: string]> = [
  ['boarded', 'Riders boarded'],
  ['mean', 'Mean wait'],
  ['p95', '95th percentile'],
  ['formula', 'Formula, ½ H (1 + CV²)'],
  ['even', 'If the buses were even, ½ H'],
  ['left', 'Left at a stop'],
];

/** Three histograms of how long riders stood at their stop, on shared axes. */
export class WaitView {
  private readonly dom: LaneDom[] = [];
  private drawn: Array<Drawn | null> = [null, null, null];

  constructor(grid: HTMLElement) {
    for (let i = 0; i < 3; i++) {
      const root = document.createElement('article');
      root.className = 'wait-lane';
      const title = document.createElement('h3');
      const canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      const readout = document.createElement('p');
      readout.className = 'wait-readout';
      const list = document.createElement('dl');
      list.className = 'stats';
      const cells: Record<string, HTMLElement> = {};
      for (const [key, label] of ROWS) {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        dt.textContent = label;
        const dd = document.createElement('dd');
        cells[key] = dd;
        row.append(dt, dd);
        list.append(row);
      }
      root.append(title, canvas, readout, list);
      grid.append(root);
      this.dom.push({ title, canvas, readout, cells });

      const show = (event: PointerEvent) => {
        const d = this.drawn[i];
        if (!d || d.total === 0) return;
        const x = event.clientX - canvas.getBoundingClientRect().left - d.left;
        const bin = Math.min(BINS - 1, Math.max(0, Math.floor((x / d.width) * BINS)));
        const from = (bin * d.binSeconds) / 60;
        const to = ((bin + 1) * d.binSeconds) / 60;
        const range =
          bin === BINS - 1
            ? `${from.toFixed(1)} min or more`
            : `${from.toFixed(1)} to ${to.toFixed(1)} min`;
        readout.textContent = `${range}: ${int(d.counts[bin])} riders, ${percent(d.counts[bin] / d.total, 1)}`;
      };
      canvas.addEventListener('pointermove', show);
      canvas.addEventListener('pointerdown', show);
      canvas.addEventListener('pointerleave', () => (readout.textContent = ''));
    }
  }

  draw(lanes: Lane[], summaries: Summary[], palette: Palette): void {
    const waits = lanes.map((lane) => Float64Array.from(waitsSince(lane)).sort());
    // One horizontal scale for all three, long enough for the worst lane's 95th percentile.
    const longest = Math.max(240, ...waits.map((w) => quantile(w, 0.95) * 1.25));
    const span = Math.ceil(longest / 120) * 120;
    const binSeconds = span / BINS;
    const histograms = waits.map((w) => {
      const counts = new Array<number>(BINS).fill(0);
      for (const value of w) counts[Math.min(BINS - 1, Math.floor(value / binSeconds))]++;
      return counts;
    });
    const top = Math.max(
      0.05,
      ...histograms.map((counts, i) => Math.max(...counts) / Math.max(1, waits[i].length)),
    );

    lanes.forEach((lane, i) => {
      const dom = this.dom[i];
      const s = summaries[i];
      dom.title.textContent = STRATEGY_NAMES[lane.strategy];
      const width = dom.canvas.clientWidth;
      if (width === 0) return;
      const height = 150;
      const ctx = fitCanvas(dom.canvas, width, height);
      ctx.clearRect(0, 0, width, height);
      const box = { x: 8, y: 22, w: width - 16, h: height - 46 };
      this.drawn[i] = {
        counts: histograms[i],
        total: waits[i].length,
        binSeconds,
        left: box.x,
        width: box.w,
      };
      const xOf = (seconds: number) => box.x + Math.min(1, seconds / span) * box.w;

      ctx.fillStyle = withAlpha(palette.ink, 0.72);
      const total = Math.max(1, waits[i].length);
      const barWidth = box.w / BINS;
      histograms[i].forEach((count, b) => {
        if (count === 0) return;
        const h = Math.max(1, (count / total / top) * box.h);
        ctx.fillRect(box.x + b * barWidth + 1, box.y + box.h - h, barWidth - 2, h);
      });

      ctx.strokeStyle = palette.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x, box.y + box.h + 0.5);
      ctx.lineTo(box.x + box.w, box.y + box.h + 0.5);
      ctx.stroke();

      ctx.font = `500 11px ${palette.fontSans}`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = palette.muted;
      const ticks = span / 60 > 16 ? 4 : 2;
      for (let m = 0; m <= span / 60; m += ticks) {
        ctx.textAlign = m === 0 ? 'left' : m === span / 60 ? 'right' : 'center';
        ctx.fillText(m === span / 60 ? `${m}+ min` : String(m), xOf(m * 60), box.y + box.h + 12);
      }

      if (s.boarded > 0) {
        const marks: Array<[number, string, number[]]> = [
          [s.meanWait, 'mean', []],
          [s.p95Wait, '95%', [4, 3]],
        ];
        let lastLabel = -Infinity;
        for (const [value, label, dash] of marks) {
          const x = Math.round(xOf(value)) + 0.5;
          ctx.strokeStyle = palette.accent;
          ctx.lineWidth = 2;
          ctx.setLineDash(dash);
          ctx.beginPath();
          ctx.moveTo(x, box.y - 4);
          ctx.lineTo(x, box.y + box.h);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = palette.ink;
          const half = ctx.measureText(label).width / 2;
          const at = Math.max(
            lastLabel + half + 6,
            Math.min(width - half - 2, Math.max(half + 2, x)),
          );
          ctx.textAlign = 'center';
          ctx.fillText(label, at, box.y - 12);
          lastLabel = at + half;
        }
        // The formula's value sits on the axis, so it can be compared with the mean line.
        const fx = xOf(s.formulaWait);
        ctx.fillStyle = palette.hold;
        ctx.beginPath();
        ctx.moveTo(fx, box.y + box.h - 1);
        ctx.lineTo(fx - 5, box.y + box.h + 7);
        ctx.lineTo(fx + 5, box.y + box.h + 7);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = palette.surface;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      dom.canvas.setAttribute(
        'aria-label',
        `Waiting times, ${STRATEGY_NAMES[lane.strategy]}: mean ${minutes(s.meanWait)}, 95th percentile ${minutes(s.p95Wait)}`,
      );
      const c = dom.cells;
      c.boarded.textContent = int(s.boarded);
      c.mean.textContent = s.boarded ? minutes(s.meanWait, 2) : '–';
      c.p95.textContent = s.boarded ? minutes(s.p95Wait) : '–';
      c.formula.innerHTML =
        s.headways > 1
          ? `${minutes(s.formulaWait, 2)}<small>H = ${min(s.meanHeadway, 2)} min, CV = ${s.headwayCv.toFixed(2)}</small>`
          : '–';
      c.even.textContent = s.headways > 1 ? minutes(s.meanHeadway / 2, 2) : '–';
      c.left.textContent = `${int(s.leftBehind)} times`;
    });
  }
}
