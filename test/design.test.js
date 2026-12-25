// Guards for the panel's look: readable in both themes, one set of colour
// tokens, no decoration that crept out again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = read('src/sidepanel/panel.css');

const tokens = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const light = tokens(css.match(/^:root \{([\s\S]*?)^\}/m)[1]);
const darkOnly = tokens(css.match(/prefers-color-scheme: dark\) \{\s*:root \{([\s\S]*?)\n\s*\}/)[1]);
const themes = { light, dark: { ...light, ...darkOnly } };

const luminance = (hex) => {
  assert.match(hex, /^#[0-9a-f]{6}$/i, `not a plain hex colour: ${hex}`);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [text, background] pairs the panel actually draws.
const TEXT = [
  ['text', 'bg'], ['text', 'surface'], ['text', 'surface-2'], ['text', 'accent-soft'],
  ['muted', 'bg'], ['muted', 'surface'], ['muted', 'surface-2'], ['muted', 'accent-soft'], ['muted', 'danger-soft'],
  ['ink-text', 'ink'], ['accent', 'surface'], ['accent', 'accent-soft'], ['accent-ink', 'accent'],
  ['danger', 'surface'], ['danger', 'danger-soft'], ['danger-ink', 'danger'],
  ['record-ink', 'record'], ['ok', 'surface'], ['ok-ink', 'ok'], ['warn-ink', 'warn-soft'],
];

for (const [name, theme] of Object.entries(themes)) {
  test(`${name} theme: text contrast is at least 4.5:1`, () => {
    const low = TEXT.map(([fg, bg]) => [fg, bg, contrast(theme[`--${fg}`], theme[`--${bg}`])])
      .filter(([, , ratio]) => ratio < 4.5)
      .map(([fg, bg, ratio]) => `${fg} on ${bg}: ${ratio.toFixed(2)}`);
    assert.deepEqual(low, []);
  });
}

test('the dark theme overrides every colour token', () => {
  const missing = Object.keys(light).filter((k) => /^(#|rgba?\()|rgba\(/.test(light[k]) && !(k in darkOnly));
  assert.deepEqual(missing, []);
});

test('every var() the panel uses is defined', () => {
  const defined = new Set([...css.matchAll(/(--[\w-]+):/g)].map((m) => m[1]));
  const unknown = [...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]).filter((v) => !defined.has(v));
  assert.deepEqual([...new Set(unknown)], []);
});

test('flat design: no gradients, no coloured glows, no purple left behind', () => {
  const files = ['src/sidepanel/panel.css', 'src/content/actions.js', 'src/content/picker.js', 'src/content/recorder.js', 'scripts/make-icons.mjs'];
  for (const f of files) {
    const text = read(f);
    assert.doesNotMatch(text, /(linear|radial|conic)-gradient/, `${f}: gradient`);
    assert.doesNotMatch(text, /#(6366f1|8b5cf6|5b5bf0|7c7cff)|99,\s*102,\s*241/i, `${f}: old purple`);
  }
});

// The rules below follow the unslop design skill (github.com/heydamir/unslop).
const declarations = (property) => [...css.matchAll(new RegExp(`(?<![\\w-])(${property}):\\s*([^;}]+)`, 'g'))].map((m) => [m[1], m[2].trim()]);
const offending = (property, ok) => declarations(property).filter(([, value]) => !ok(value)).map(([p, v]) => `${p}: ${v}`);

test('spacing sits on a 4px grid (1px and 2px nudges allowed)', () => {
  const onGrid = (value) => [...value.matchAll(/(\d*\.?\d+)px/g)].every(([, n]) => +n <= 2 || +n % 4 === 0);
  assert.deepEqual(offending('padding(?:-\\w+)?|margin(?:-\\w+)?|gap', onGrid), []);
});

test('type: weights 400 to 600, no italic, no tight tracking', () => {
  assert.deepEqual(offending('font-weight', (v) => ['400', '500', '600'].includes(v)), []);
  assert.deepEqual(offending('font', (v) => !/\b(italic|[789]\d\d|650)\b/.test(v)), []);
  assert.deepEqual(offending('letter-spacing', (v) => !v.startsWith('-')), []);
});
