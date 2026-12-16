// SPDX-License-Identifier: GPL-3.0-only
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

async function test() {
  const { start } = await import('../src/entry.mjs');
  const target = { exports: {} };
  start(target);
  const bundled = require('../flowlyrics.js');
  assert.deepEqual(Object.keys(target.exports).sort(), Object.keys(bundled).sort());

  const sample = api => {
    const lines = ['Moon', 'I love you', '归潮', 'Stars'].map((text, i) => ({ t: i * 3, text }));
    const beats = Array.from({ length: 24 }, (_, i) => ({ time: i / 2, strength: .9 }));
    const score = api.plan(lines, '', '', 12, { duet: true, symbols: true }, beats);
    return [0, 2.95, 3.1, 6, 8.5, 1].map(t => {
      const view = api.present(score, api.camera(score, t), t, null);
      return [view, api.visibleTrail(score.cues, view.head), api.visibleTrail(score.cues, view.echo, true)];
    });
  };
  assert.deepEqual(sample(target.exports), sample(bundled));

  // Boot the installed classic script without a DOM, Node or the video encoder.
  const messages = [];
  const self = { postMessage: message => messages.push(message) };
  const context = { self, OffscreenCanvas: class { getContext() { return {}; } } };
  const code = readFileSync(require.resolve('../flowlyrics.js'), 'utf8');
  assert.match(code, /import\(["']\.\/flowlyrics-media\.js["']\)/);
  vm.runInNewContext(code, context);
  assert.equal(messages[0].ready, true);
  assert.equal(messages[0].codecs, false);
  assert.equal(context.flowLyricsEntry, undefined);
  await self.onmessage({ data: { analyse: new Float32Array(48000), rate: 48000 } });
  assert.equal(messages[1].pulses.length, 0);
  console.log('PASS source and bundle parity, isolated worker startup and audio analysis');
}
test().catch(error => { console.error(error); process.exitCode = 1; });
