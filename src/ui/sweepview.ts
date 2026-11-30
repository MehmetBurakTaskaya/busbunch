import type { SweepCell, SweepSetup } from '../sim';
import type { SweepJob, SweepProgress } from '../worker/sweep.worker';
import { int, min, percent, signed } from './format';
import { fitCanvas, isLight, mix, type Palette } from './theme';

interface MapSpec {
  title: string;
  /** Text printed in a cell. */
  text: (cell: SweepCell) => string;
  /** Position on the colour scale: -1 to 1 for a difference, 0 to 1 for a share. */
  value: (cell: SweepCell, base: SweepCell) => number;
  diverging: boolean;
}

const MAPS: MapSpec[] = [
  {
    title: 'Mean wait at the stop, minutes',
    text: (cell) => min(cell.meanWait),
    value: (cell, base) => (cell.meanWait - base.meanWait) / 60,
    diverging: true,
  },
  {
    title: 'Bunched arrivals',
    text: (cell) => percent(cell.bunched),
    value: (cell) => cell.bunched,
    diverging: false,
  },
  {
    title: 'Door to door, wait plus ride, minutes',
    text: (cell) => min(cell.meanJourney),
    value: (cell, base) => (cell.meanJourney - base.meanJourney) / 60,
    diverging: true,
  },
];

interface Hit {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class SweepView {
  private readonly canvases: HTMLCanvasElement[] = [];
  private worker: Worker | null = null;
  private job = 0;
  private palette: Palette | null = null;
  private hits: Hit[] = [];
  setup: SweepSetup | null = null;
  cells: Array<Array<SweepCell | null>> = [];
  /** Row and column of the cell that matches the settings above, if any. */
  marked: [number, number] | null = null;
  finished = false;

  constructor(
    grid: HTMLElement,
    private readonly readout: HTMLElement,
    private readonly onProgress: (done: number, total: number, finished: boolean) => void,
  ) {
    MAPS.forEach((spec, m) => {
      const figure = document.createElement('figure');
      figure.className = 'sweep-map';
      const caption = document.createElement('figcaption');
      caption.textContent = spec.title;
      const canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `${spec.title}, by riders per hour and holding threshold`);
      figure.append(caption, canvas);
      grid.append(figure);
      this.canvases.push(canvas);

      const show = (event: PointerEvent) => {
        const hit = this.hits[m];
        if (!hit || !this.setup) return;
        const rect = canvas.getBoundingClientRect();
        const column = Math.floor((event.clientX - rect.left - hit.x) / hit.w);
        const fromTop = Math.floor((event.clientY - rect.top - hit.y) / hit.h);
        const row = this.setup.thresholds.length - 1 - fromTop;
        const cell = this.cells[row]?.[column];
        const base = this.cells[0]?.[column];
        if (!cell || !base) {
          this.readout.textContent = '';
          return;
        }
        const how =
          cell.threshold === 0 ? 'no holding' : `threshold × ${cell.threshold.toFixed(1)}`;
        const versus =
          cell.threshold === 0
            ? ''
            : ` (${signed((cell.meanWait - base.meanWait) / 60)} against no holding)`;
        const trip =
          cell.threshold === 0 ? '' : ` (${signed((cell.meanJourney - base.meanJourney) / 60)})`;
        this.readout.textContent =
          `${int(cell.demand)} riders an hour, ${how}: wait ${min(cell.meanWait)} min${versus}, ` +
          `${percent(cell.bunched)} bunched, door to door ${min(cell.meanJourney)} min${trip}, ` +
          `buses at ${cell.speed.toFixed(1)} km/h, headway CV ${cell.headwayCv.toFixed(2)}.`;
      };
      canvas.addEventListener('pointermove', show);
      canvas.addEventListener('pointerdown', show);
      canvas.addEventListener('pointerleave', () => (this.readout.textContent = ''));
    });
  }

  stop(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  start(setup: SweepSetup, marked: [number, number] | null, palette: Palette): void {
    this.stop();
    this.setup = setup;
    this.marked = marked;
    this.finished = false;
    this.cells = setup.thresholds.map(() => setup.demands.map(() => null));
    this.redraw(palette);
    const total = setup.thresholds.length * setup.demands.length;
    this.onProgress(0, total, false);

    const id = ++this.job;
    this.worker = new Worker(new URL('../worker/sweep.worker.ts', import.meta.url), {
      type: 'module',
    });
    let done = 0;
    this.worker.onmessage = (event: MessageEvent<SweepProgress>) => {
      const message = event.data;
      if (message.id !== this.job) return;
      this.cells[message.row][message.column] = message.cell;
      done++;
      this.finished = message.finished;
      this.redraw();
      if (message.finished) this.stop();
      this.onProgress(done, total, message.finished);
    };
    const job: SweepJob = { id, setup };
    this.worker.postMessage(job);
  }

  redraw(palette?: Palette): void {
    if (palette) this.palette = palette;
    const setup = this.setup;
    const p = this.palette;
    if (!setup || !p) return;
    const rows = setup.thresholds.length;
    const columns = setup.demands.length;

    MAPS.forEach((spec, m) => {
      const canvas = this.canvases[m];
      const width = canvas.clientWidth;
      if (width === 0) return;
      const left = 44;
      const cellW = (width - left - 2) / columns;
      const cellH = 30;
      const top = 4;
      const height = top + rows * cellH + 40;
      const ctx = fitCanvas(canvas, width, height);
      ctx.clearRect(0, 0, width, height);
      this.hits[m] = { x: left, y: top, w: cellW, h: cellH };
      ctx.textBaseline = 'middle';

      // A difference map is scaled by its largest improvement, so one disastrous cell
      // saturates instead of washing out everything that got better.
      let gain = 0;
      let loss = 0;
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const cell = this.cells[row][column];
          const base = this.cells[0][column];
          if (!cell || !base) continue;
          const v = spec.value(cell, base);
          gain = Math.max(gain, -v);
          loss = Math.max(loss, v);
        }
      }
      const extent = spec.diverging ? Math.max(0.5, gain > 0 ? gain : loss) : Math.max(0.1, loss);

      for (let row = 0; row < rows; row++) {
        const y = top + (rows - 1 - row) * cellH;
        ctx.fillStyle = p.muted;
        ctx.font = `500 11px ${p.fontSans}`;
        ctx.textAlign = 'right';
        const threshold = setup.thresholds[row];
        ctx.fillText(
          threshold === 0 ? 'none' : `× ${threshold.toFixed(1)}`,
          left - 6,
          y + cellH / 2,
        );
        for (let column = 0; column < columns; column++) {
          const x = left + column * cellW;
          const cell = this.cells[row][column];
          const base = this.cells[0][column];
          let fill = p.surface;
          if (cell && base) {
            const v = Math.max(-1, Math.min(1, spec.value(cell, base) / extent));
            fill = spec.diverging
              ? v < 0
                ? mix(p.neutral, p.better, -v)
                : mix(p.neutral, p.worse, v)
              : mix(p.neutral, p.worse, v);
          }
          ctx.fillStyle = fill;
          ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
          if (cell) {
            const colour = fill.startsWith('rgb') ? fill : 'rgb(128,128,128)';
            ctx.fillStyle = isLight(colour) ? '#161c24' : '#f5f6f7';
            ctx.font = `600 ${cellW < 40 ? 10.5 : 12}px ${p.fontSans}`;
            ctx.textAlign = 'center';
            ctx.fillText(spec.text(cell), x + cellW / 2, y + cellH / 2 + 0.5);
          }
        }
      }

      if (this.marked) {
        const [row, column] = this.marked;
        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 2;
        ctx.strokeRect(
          left + column * cellW + 1,
          top + (rows - 1 - row) * cellH + 1,
          cellW - 2,
          cellH - 2,
        );
      }

      ctx.fillStyle = p.muted;
      ctx.font = `500 11px ${p.fontSans}`;
      ctx.textAlign = 'center';
      const every = cellW < 38 ? 2 : 1;
      setup.demands.forEach((demand, column) => {
        if (column % every === every - 1 || every === 1) {
          ctx.fillText(int(demand), left + (column + 0.5) * cellW, top + rows * cellH + 12);
        }
      });
      ctx.fillText('riders per hour', left + (columns * cellW) / 2, top + rows * cellH + 29);
    });
  }
}
