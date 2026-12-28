// Plan and block definitions, defaults, and strict sanitizing of untrusted input
// (saved state and imported files both pass through sanitizePlan).
// Labels here are English; the panel shows them through t().

import { t } from './i18n.js';

export const LIMITS = {
  blocks: 200,
  plans: 100,
  name: 80,
  note: 200,
  selector: 1000,
  text: 5000,
  data: 1000000,
  datasets: 20,
  dataName: 30,
  runs: 10000,
  // How long a step waits for its element (Settings; one value for all steps).
  timeout: [500, 120000],
  importBytes: 1000000,
};

const selector = (key, label, extra = {}) => ({ key, label, kind: 'selector', default: '', maxLen: LIMITS.selector, ...extra });
const text = (key, label, def, extra = {}) => ({ key, label, kind: 'text', default: def, maxLen: LIMITS.text, ...extra });
const textarea = (key, label, def, extra = {}) => ({ key, label, kind: 'textarea', default: def, maxLen: LIMITS.text, ...extra });
const number = (key, label, def, min, max, extra = {}) => ({ key, label, kind: 'number', default: def, min, max, ...extra });
const bool = (key, label, def, extra = {}) => ({ key, label, kind: 'bool', default: def, ...extra });
const choice = (key, label, options, def, extra = {}) => ({ key, label, kind: 'enum', options, default: def, ...extra });

export const BLOCK_TYPES = {
  click: {
    label: 'Click',
    fields: [
      selector('selector', 'Element', { required: true }),
      choice('button', 'Mouse button', [
        { value: 'left', label: 'Left click' },
        { value: 'right', label: 'Right click' },
        { value: 'double', label: 'Double click' },
      ], 'left'),
      text('fallbackText', 'If not found, click the element with this text', '', {
        maxLen: 200,
        hint: 'A backup for sites that change their element names. Filled in automatically when you record.',
      }),
    ],
  },
  type: {
    label: 'Type text',
    fields: [
      selector('selector', 'Input field', { required: true }),
      textarea('text', 'Text', '', { variable: true, hint: 'Tip: {{index}} inserts the run number' }),
      bool('clear', 'Clear the field first', true),
      bool('enter', 'Press Enter after typing', false),
    ],
  },
  select: {
    label: 'Select / find in list',
    fields: [
      selector('selector', 'Dropdown or scrollable list', { required: true }),
      selector('opener', 'Click this first to open the list (optional)'),
      text('match', 'Value to find', '', { required: true, variable: true }),
      choice('matchMode', 'Match', [
        { value: 'exact', label: 'Exact text' },
        { value: 'contains', label: 'Contains text' },
      ], 'exact'),
      selector('item', 'Item selector (optional)', { hint: 'Leave empty to match any element in the list' }),
      number('maxScrolls', 'Max scroll attempts', 300, 1, 5000),
    ],
  },
  wait: {
    label: 'Wait',
    fields: [
      choice('mode', 'Wait for', [
        { value: 'time', label: 'A fixed time' },
        { value: 'appear', label: 'Element to appear' },
        { value: 'disappear', label: 'Element to disappear' },
      ], 'time'),
      number('ms', 'Duration (ms)', 1000, 0, 600000, { show: (b) => b.mode === 'time' }),
      selector('selector', 'Element', { show: (b) => b.mode !== 'time', required: (b) => b.mode !== 'time' }),
    ],
  },
  scroll: {
    label: 'Scroll',
    fields: [
      choice('mode', 'Action', [
        { value: 'by', label: 'Scroll by pixels' },
        { value: 'into-view', label: 'Bring element into view' },
      ], 'by'),
      selector('selector', 'Element', {
        hint: 'Leave empty to scroll the whole page',
        required: (b) => b.mode === 'into-view',
      }),
      number('amount', 'Pixels (negative scrolls up)', 500, -100000, 100000, { show: (b) => b.mode === 'by' }),
    ],
  },
  // Reads text (or a link) from the page. Later steps of the same run can use
  // it as {{name}}, and every value is listed in the results.
  extract: {
    label: 'Extract text',
    fields: [
      selector('selector', 'Element', { required: true }),
      choice('what', 'What to read', [
        { value: 'text', label: 'Its text or value' },
        { value: 'link', label: 'Its link address' },
      ], 'text'),
      text('name', 'Save as', 'result', {
        required: true, maxLen: LIMITS.dataName, clean: (v) => cleanDataName(v),
        hint: 'Later steps can type it with {{name}}, using the name you give here',
      }),
    ],
  },
  screenshot: {
    label: 'Screenshot',
    fields: [
      selector('selector', 'Element (optional)', { hint: 'Leave empty to capture the visible page' }),
      text('name', 'File name', 'screenshot-{{index}}', { hint: '{{index}} = run number; data sets work too' }),
    ],
  },
  // Runs the steps inside it once for every row of a list or table that
  // passes the rule, e.g. each person whose 3rd column is above 0. Those
  // steps act in the current row. Rows further down are reached by
  // scrolling, which also loads more rows on lazy lists.
  rows: {
    label: 'For each row',
    container: true,
    fields: [
      selector('row', 'A row of the list', { required: true, hint: 'Pick any one row. ClickFlow finds the others like it.' }),
      choice('op', 'Which rows', [
        { value: 'any', label: 'Every row' },
        { value: 'ticked', label: 'Rows that are ticked' },
        { value: 'eq', label: 'Cell equals' },
        { value: 'ne', label: 'Cell does not equal' },
        { value: 'gt', label: 'Cell is greater than' },
        { value: 'lt', label: 'Cell is less than' },
        { value: 'contains', label: 'Cell contains' },
      ], 'any'),
      selector('cell', 'Cell to check', {
        show: (b) => b.op !== 'any' && b.op !== 'ticked',
        required: (b) => b.op !== 'any' && b.op !== 'ticked',
        hint: 'Pick it in any row',
      }),
      selector('checkbox', 'Checkbox (optional)', {
        show: (b) => b.op === 'ticked',
        hint: 'Leave empty to use the first checkbox in each row',
      }),
      text('value', 'Value', '0', { show: (b) => b.op !== 'any' && b.op !== 'ticked', variable: true, maxLen: 200 }),
      number('max', 'At most this many rows', 10, 1, 500),
    ],
  },
};

// Steps inside a "For each row" block: any type except another row loop.
export const INNER_TYPES = Object.keys(BLOCK_TYPES).filter((type) => !BLOCK_TYPES[type].container);
export const LIMITS_INNER = 50;

// Every step of a plan, those inside "For each row" blocks included.
export function allSteps(blocks) {
  return blocks.flatMap((b) => [b, ...(b.steps || [])]);
}

// "Then wait" after any step: a number of seconds or minutes, under an hour.
export const WAIT_UNITS = { s: 1000, m: 60000 };
export const waitMax = (unit) => (unit === 'm' ? 59 : 3599);
export const waitAfterMs = (b) => (b.waitAfter || 0) * (WAIT_UNITS[b.waitUnit] || 1000);

export const PLAN_FIELDS = {
  onError: ['stop', 'skip'],
  // "auto": one run per value of the shortest data set the steps use.
  runsMode: ['auto', 'fixed'],
  // What a data set gives once a run number is past its last value.
  whenShort: ['cycle', 'empty', 'stop'],
  // "rows": one value per line, blank lines kept, so columns stay aligned.
  split: ['auto', 'lines', 'comma', 'rows'],
};

// Data set names double as {{placeholders}}; "index" is reserved for the run number.
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function cleanDataName(raw) {
  const name = String(raw ?? '').trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^[^A-Za-z_]+/, '')
    .slice(0, LIMITS.dataName);
  return NAME_RE.test(name) && name !== 'index' ? name : '';
}

export function uniqueDataName(base, taken) {
  const name = cleanDataName(base) || 'list';
  if (!taken.includes(name)) return name;
  for (let i = 2; ; i++) if (!taken.includes(`${name}${i}`)) return `${name}${i}`;
}

export function newDataset(name, text = '') {
  return { id: newId(), name, text, split: 'auto' };
}

export function newId() {
  return crypto.randomUUID();
}

export function newBlock(type) {
  const def = BLOCK_TYPES[type];
  if (!def) throw new Error(`Unknown step type: ${type}`);
  const block = { id: newId(), type, enabled: true, collapsed: false, note: '', waitAfter: 0, waitUnit: 's' };
  for (const f of def.fields) block[f.key] = f.default;
  if (def.container) block.steps = [];
  return block;
}

export function newPlan(name = 'Untitled plan') {
  return {
    id: newId(),
    name,
    blocks: [],
    datasets: [],
    runsMode: 'auto',
    runs: 1,
    whenShort: 'cycle',
    stepDelay: 100,
    runDelay: 300,
    timeout: 5000,
    retries: 1,
    onError: 'stop',
  };
}

const isRequired = (f, b) => (typeof f.required === 'function' ? f.required(b) : Boolean(f.required));
export const isShown = (f, b) => !f.show || f.show(b);

// Returns a human-readable problem with the block, or null when it can run.
export function validateBlock(b) {
  const def = BLOCK_TYPES[b.type];
  if (!def) return t('Unknown step type.');
  for (const f of def.fields) {
    if (isShown(f, b) && isRequired(f, b) && !String(b[f.key] ?? '').trim()) return t('"{field}" is required.', { field: t(f.label) });
  }
  if (def.container && !(b.steps || []).some((x) => x.enabled)) return t('Add at least one step inside it.');
  return null;
}

function cleanString(v, max, def = '') {
  return typeof v === 'string' ? v.slice(0, max) : def;
}

function cleanNumber(v, min, max, def) {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cleanEnum(v, allowed, def) {
  return allowed.includes(v) ? v : def;
}

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export function sanitizeBlock(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const def = BLOCK_TYPES[raw.type];
  if (!def) return null;
  const block = {
    id: typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : newId(),
    type: raw.type,
    enabled: raw.enabled !== false,
    collapsed: raw.collapsed === true,
    note: cleanString(raw.note, LIMITS.note),
    waitUnit: cleanEnum(raw.waitUnit, Object.keys(WAIT_UNITS), 's'),
  };
  block.waitAfter = cleanNumber(raw.waitAfter, 0, waitMax(block.waitUnit), 0);
  for (const f of def.fields) {
    const v = raw[f.key];
    switch (f.kind) {
      case 'selector':
      case 'text':
      case 'textarea':
        block[f.key] = cleanString(v, f.maxLen, f.default);
        if (f.clean) block[f.key] = f.clean(block[f.key]);
        break;
      case 'number':
        block[f.key] = cleanNumber(v, f.min, f.max, f.default);
        break;
      case 'bool':
        block[f.key] = typeof v === 'boolean' ? v : f.default;
        break;
      case 'enum':
        block[f.key] = cleanEnum(v, f.options.map((o) => o.value), f.default);
        break;
    }
  }
  // Steps inside a row loop: one level deep, never another row loop.
  if (def.container) {
    block.steps = (Array.isArray(raw.steps) ? raw.steps : []).slice(0, LIMITS_INNER)
      .map((x) => (x && BLOCK_TYPES[x.type] && !BLOCK_TYPES[x.type].container ? sanitizeBlock(x) : null))
      .filter(Boolean);
  }
  return block;
}

// Values in a data set: "auto" splits by lines when the text has more than
// one line, else by commas.
export function splitValues(text, split = 'auto') {
  if (typeof text !== 'string') return [];
  if (split === 'rows') return text ? text.split(/\r?\n/).map((s) => s.trim()) : [];
  if (!text.trim()) return [];
  const mode = split === 'auto' ? (/\r?\n/.test(text.trim()) ? 'lines' : 'comma') : split;
  return text.split(mode === 'lines' ? /\r?\n/ : ',').map((s) => s.trim()).filter(Boolean);
}

const splitCount = (d) => splitValues(d.text, d.split).length;

// Data sets: unique valid names, text capped in total by LIMITS.data.
// Older plans are migrated: a single `data` list (v1.0) becomes a set named
// "value"; a `columns`/`rows` table becomes one set per column.
function sanitizeDatasets(raw) {
  let source = Array.isArray(raw.datasets) ? raw.datasets : null;
  if (!source && Array.isArray(raw.columns) && Array.isArray(raw.rows)) {
    source = raw.columns.map((name, i) => ({
      name,
      text: raw.rows.map((r) => (Array.isArray(r) && typeof r[i] === 'string' ? r[i].trim() : '')).filter(Boolean).join('\n'),
      split: 'lines',
    }));
  }
  if (!source && typeof raw.data === 'string' && raw.data.trim()) {
    source = [{ name: 'value', text: raw.data, split: raw.splitMode }];
  }

  const datasets = [];
  let size = 0;
  for (const d of (source || []).slice(0, LIMITS.datasets)) {
    if (!d || typeof d !== 'object') continue;
    const name = cleanDataName(d.name);
    if (!name || datasets.some((x) => x.name === name)) continue;
    const text = cleanString(d.text, LIMITS.data - size);
    size += text.length;
    datasets.push({
      id: typeof d.id === 'string' && ID_RE.test(d.id) ? d.id : newId(),
      name,
      text,
      split: cleanEnum(d.split, PLAN_FIELDS.split, 'auto'),
    });
  }
  return datasets;
}

// Steps used to have their own timeout (v1.1 and older). Keep the one most
// steps used, preferring the longer on a tie.
function legacyTimeout(rawBlocks) {
  const counts = new Map();
  for (const b of rawBlocks) {
    const t = Number(b?.timeout);
    if (Number.isFinite(t) && t > 0) counts.set(t, (counts.get(t) || 0) + 1);
  }
  let best;
  for (const [t, n] of counts) if (best === undefined || n > counts.get(best) || (n === counts.get(best) && t > best)) best = t;
  return best;
}

// Accepts a bare plan or an export wrapper ({ format, plan }). Throws on a
// malformed root; silently drops unknown keys and counts unusable blocks.
// `fresh` regenerates every id so an import never collides with saved data.
export function sanitizePlan(raw, { fresh = false } = {}) {
  if (raw && typeof raw === 'object' && raw.format === 'clickflow-plan') raw = raw.plan;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(t('This is not a ClickFlow plan.'));
  if (raw.blocks !== undefined && !Array.isArray(raw.blocks)) throw new Error(t('This plan has an invalid step list.'));

  const base = newPlan();
  const rawBlocks = raw.blocks || [];
  const blocks = [];
  let dropped = Math.max(0, rawBlocks.length - LIMITS.blocks);
  const ids = new Set();
  const uniqueId = (b) => {
    if (fresh || ids.has(b.id)) b.id = newId();
    ids.add(b.id);
  };
  let total = 0;
  for (const rb of rawBlocks.slice(0, LIMITS.blocks)) {
    const b = sanitizeBlock(rb);
    if (!b) { dropped++; continue; }
    // LIMITS.blocks counts the steps inside row loops too.
    if (b.steps) {
      const room = Math.max(0, LIMITS.blocks - total - 1);
      dropped += Math.max(0, (Array.isArray(rb.steps) ? rb.steps.length : 0) - Math.min(b.steps.length, room));
      b.steps = b.steps.slice(0, room);
      b.steps.forEach(uniqueId);
    }
    if (total + 1 + (b.steps?.length || 0) > LIMITS.blocks) { dropped++; continue; }
    total += 1 + (b.steps?.length || 0);
    uniqueId(b);
    blocks.push(b);
  }

  const datasets = sanitizeDatasets(raw);
  if (fresh) datasets.forEach((d) => { d.id = newId(); });
  // Older plans had no run count: they ran once per data row, or `repeat` times.
  const legacyRuns = Array.isArray(raw.rows) ? raw.rows.length
    : typeof raw.data === 'string' && raw.data.trim() ? Math.max(...datasets.map((d) => splitCount(d)), 1)
      : raw.repeat;
  const plan = {
    id: !fresh && typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : base.id,
    name: cleanString(raw.name, LIMITS.name).trim() || base.name,
    blocks,
    datasets,
    runsMode: cleanEnum(raw.runsMode, PLAN_FIELDS.runsMode, base.runsMode),
    runs: cleanNumber(raw.runs ?? legacyRuns, 1, LIMITS.runs, base.runs),
    whenShort: cleanEnum(raw.whenShort, PLAN_FIELDS.whenShort, base.whenShort),
    stepDelay: cleanNumber(raw.stepDelay, 0, 60000, base.stepDelay),
    runDelay: cleanNumber(raw.runDelay, 0, 600000, base.runDelay),
    timeout: cleanNumber(raw.timeout ?? legacyTimeout(rawBlocks), ...LIMITS.timeout, base.timeout),
    retries: cleanNumber(raw.retries, 0, 3, base.retries),
    onError: cleanEnum(raw.onError, PLAN_FIELDS.onError, base.onError),
  };
  return { plan, dropped };
}
