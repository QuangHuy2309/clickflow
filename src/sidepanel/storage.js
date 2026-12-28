// Plans persist only in chrome.storage.local on this device.

import { LANGS, t } from '../shared/i18n.js';
import { LIMITS, newPlan, sanitizePlan } from '../shared/schema.js';
import { mergePlans, samePlans } from '../shared/sync.js';

// Each window has its own panel. `writer` tells this panel's saves from the
// others', and `base` is the plan list as storage last had it.
const INSTANCE = crypto.randomUUID();
let writes = 0;
let base = [];
let onSaveError = () => {};
let failing = false;

function readPlans(raw) {
  const plans = [];
  for (const p of Array.isArray(raw) ? raw.slice(0, LIMITS.plans) : []) {
    try { plans.push(sanitizePlan(p).plan); } catch { /* skip corrupt entry */ }
  }
  return plans;
}

export async function loadState() {
  const raw = await chrome.storage.local.get(['plans', 'currentPlanId', 'lang']);
  const plans = readPlans(raw.plans);
  base = structuredClone(plans);
  if (!plans.length) plans.push(newPlan('My first plan'));
  const currentId = plans.some((p) => p.id === raw.currentPlanId) ? raw.currentPlanId : plans[0].id;
  // Language: the saved choice, else Vietnamese for a Vietnamese Chrome.
  const lang = Object.hasOwn(LANGS, raw.lang) ? raw.lang : (/^vi/i.test(chrome.i18n.getUILanguage()) ? 'vi' : 'en');
  return { plans, currentId, lang };
}

// Called once per run of failed saves, so typing doesn't stack up errors.
export function watchSaveErrors(fn) {
  onSaveError = fn;
}

function store(items) {
  return chrome.storage.local.set(items).then(() => { failing = false; }, (e) => {
    if (!failing) onSaveError(e);
    failing = true;
    return false;
  });
}

export function saveLang(lang) {
  store({ lang });
}

// Another panel saved: take its changes, but keep what this one hasn't saved.
export function watchPlans(state, onChange) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.plans || changes.writer?.newValue?.startsWith(INSTANCE)) return;
    const before = state.plans.find((p) => p.id === state.currentId);
    const incoming = readPlans(changes.plans.newValue);
    const merged = mergePlans(base, state.plans, incoming);
    base = structuredClone(incoming);
    if (!merged.length) return;
    state.plans = merged;
    if (!merged.some((p) => p.id === state.currentId)) state.currentId = merged[0].id;
    // Anything kept from here still has to reach storage, and a save already
    // queued must not write the old list back.
    if (pending || !samePlans(merged, incoming)) saveState(state);
    onChange(before);
  });
}

let timer = null;
let pending = null;

export function saveState(state) {
  pending = { plans: state.plans, currentPlanId: state.currentId };
  clearTimeout(timer);
  timer = setTimeout(flushState, 250);
}

export function flushState() {
  clearTimeout(timer);
  if (!pending) return;
  const saved = structuredClone(pending.plans);
  const before = base;
  base = saved;
  store({ ...pending, writer: `${INSTANCE}:${++writes}` }).then((ok) => {
    // Not stored: these plans still count as unsaved.
    if (ok === false && base === saved) base = before;
  });
  pending = null;
}

export function exportPlan(plan) {
  const { id, ...rest } = plan;
  const json = JSON.stringify({ format: 'clickflow-plan', version: 1, plan: rest }, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const slug = plan.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'plan';
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.clickflow.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readImportFile(file) {
  if (file.size > LIMITS.importBytes) throw new Error(t('That file is too large to be a ClickFlow plan.'));
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error(t('That file is not valid JSON.'));
  }
  return sanitizePlan(data, { fresh: true });
}
