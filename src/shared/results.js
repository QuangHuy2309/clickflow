// What Extract steps read during a run: a table with one row per run, or one
// per list row when the step sits inside a "For each row" loop.

export class Results {
  constructor() {
    this.columns = [];
    this.runs = new Map(); // run → { values, rows: Map(row → values) }
  }

  // `row` is the 1-based row number inside a loop, or null outside one.
  // `loop` tells the loops of a plan apart, as each counts its rows from 1.
  add({ run, row = null, loop = '', name, value }) {
    if (!this.columns.includes(name)) this.columns.push(name);
    if (!this.runs.has(run)) this.runs.set(run, { values: {}, rows: new Map() });
    const entry = this.runs.get(run);
    if (row == null) {
      entry.values[name] = value;
      return;
    }
    const key = `${loop}/${row}`;
    if (!entry.rows.has(key)) entry.rows.set(key, { row, values: {} });
    entry.rows.get(key).values[name] = value;
  }

  // Values read outside a loop repeat on each of that run's rows.
  rows() {
    return [...this.runs].flatMap(([run, { values, rows }]) => (rows.size
      ? [...rows.values()].map((r) => ({ run: run + 1, row: r.row, values: { ...values, ...r.values } }))
      : [{ run: run + 1, row: null, values }]));
  }

  get size() {
    return this.rows().length;
  }

  // A header and one line per row, for CSV.
  table() {
    const rows = this.rows();
    const looped = rows.some((r) => r.row != null);
    return [
      ['run', ...(looped ? ['row'] : []), ...this.columns],
      ...rows.map((r) => [r.run, ...(looped ? [r.row ?? ''] : []), ...this.columns.map((c) => r.values[c] ?? '')]),
    ];
  }

  // One list per column, lined up by row; "" where a row has no value.
  lists() {
    const rows = this.rows();
    return this.columns.map((name) => ({ name, values: rows.map((r) => r.values[name] ?? '') }));
  }
}
