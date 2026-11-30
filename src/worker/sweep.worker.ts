import { sweepCell, type SweepCell, type SweepSetup } from '../sim';

export interface SweepJob {
  id: number;
  setup: SweepSetup;
}

export interface SweepProgress {
  id: number;
  row: number;
  column: number;
  cell: SweepCell;
  finished: boolean;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SweepJob>) => void) | null;
  postMessage(message: SweepProgress): void;
};

scope.onmessage = (event) => {
  const { id, setup } = event.data;
  const rows = setup.thresholds.length;
  const columns = setup.demands.length;
  // The uncontrolled row comes first: every other cell is coloured by its difference from it.
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const cell = sweepCell(setup, setup.demands[column], setup.thresholds[row]);
      const finished = row === rows - 1 && column === columns - 1;
      scope.postMessage({ id, row, column, cell, finished });
    }
  }
};
