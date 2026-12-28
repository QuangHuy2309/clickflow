// Keeps the panels of several windows from overwriting each other's plans.

import { sanitizePlan } from './schema.js';

// Plans compare by content: stored and in-memory objects differ in key order.
const key = (plan) => JSON.stringify(sanitizePlan(plan).plan);

export const samePlans = (a, b) => a.length === b.length && a.every((p, i) => key(p) === key(b[i]));

// Three-way merge by plan id. `base` is what storage held before, `local` is
// this panel's list, `incoming` what another panel just saved. A plan this
// panel changed, added or deleted stays that way; everything else follows
// `incoming`. Unchanged plans keep their local objects.
export function mergePlans(base, local, incoming) {
  const before = new Map(base.map((p) => [p.id, key(p)]));
  const mine = new Map(local.map((p) => [p.id, p]));
  const changed = (p) => before.get(p.id) !== key(p);
  const merged = [];
  for (const theirs of incoming) {
    const own = mine.get(theirs.id);
    if (own) merged.push(changed(own) || key(own) === key(theirs) ? own : theirs);
    else if (!before.has(theirs.id)) merged.push(theirs);
  }
  const ids = new Set(incoming.map((p) => p.id));
  return [...merged, ...local.filter((p) => !ids.has(p.id) && changed(p))];
}
