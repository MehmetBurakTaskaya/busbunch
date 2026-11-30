/** 2000 -> "2,000". */
export function int(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

/** Seconds as minutes with one decimal: 187 -> "3.1 min". */
export function minutes(seconds: number, digits = 1): string {
  return Number.isFinite(seconds) ? `${(seconds / 60).toFixed(digits)} min` : '–';
}

/** Seconds as a bare number of minutes. */
export function min(seconds: number, digits = 1): string {
  return Number.isFinite(seconds) ? (seconds / 60).toFixed(digits) : '–';
}

/** Seconds since the start as h:mm. */
export function clock(seconds: number): string {
  const total = Math.floor(seconds / 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** A duration in words: 5400 -> "1 h 30 min". */
export function duration(seconds: number): string {
  const total = Math.round(seconds / 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function percent(share: number, digits = 0): string {
  return `${(share * 100).toFixed(digits)}%`;
}

/** A signed difference with a real minus sign. */
export function signed(value: number, digits = 1): string {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return text;
  return value > 0 ? `+${text}` : `−${text}`;
}

/** "a, b and c". */
export function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
