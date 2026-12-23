/** @file Benchmark accounting and presentation checks. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distribution } from './measure.mjs';
import { renderReport } from './report.mjs';

// --- Percentiles and missing samples ---
test('reports nearest ranks without treating a missing measurement as zero', () => {
  const values = Array.from({ length: 100 }, (_, i) => 100-i);
  assert.deepEqual(distribution(values), { count: 100, median: 50, p95: 95, p99: 99, max: 100 });
  assert.equal(values[0], 100);
  assert.equal(distribution([]).median, null);
  assert.equal(distribution([0]).median, 0);
});

// --- Reports should surface missing rows instead of hiding slow responses ---
test('flags incomplete scenarios and rejects mismatched comparison sizes', () => {
  const row = { name: 'combat', complete: false, expectedReplies: 100,
    logMs: distribution([5]), longTasksMs: distribution([]) };
  const report = { count: 100, profiles: [{ rate: 1, scenarios: [row] }] };
  const html = renderReport(report);
  assert.match(html, /1\/100 rows/);
  assert.match(html, /Incomplete samples in combat/);
  assert.throws(() => renderReport(report, { count: 8 }), /same sample count/);
});
