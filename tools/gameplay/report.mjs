/** @file Standalone local report for a gameplay benchmark and optional baseline. */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// --- Render static content only, including when comparing saved reports ---
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const labels = {
  movement: 'Room travel', rapid: 'Rapid taps', combat: 'Combat', crowd: '24 NPCs',
  combined: 'Travel + combat', history: 'Full history',
};
const stats = [
  ['Down → send','inputMs'], ['Release → send','releaseMs'], ['Socket → log','logMs'], ['Frame interval','framesMs'],
];
const fmt = n => Number.isFinite(n) ? n.toFixed(1) : '—';
function valueCell(current, old) {
  return '<td>'+fmt(current)+(Number.isFinite(old)?'<small>'+fmt(old)+'</small>':'')+'</td>';
}
function table(profile, baseline) {
  let rows = '';
  for (const row of profile.scenarios) {
    const before = baseline?.scenarios.find(r => r.name === row.name && r.complete);
    const data = stats.map(([,key]) => ['median','p95','p99'].map(q =>
      valueCell(row[key]?.[q],before?.[key]?.[q])).join('')).join('');
    const counts = [];
    if (row.expectedTaps) counts.push(row.inputMs.count+'/'+row.expectedTaps+' taps');
    if (row.expectedReplies) counts.push(row.logMs.count+'/'+row.expectedReplies+' rows');
    if (row.received !== row.expectedReplies) counts.push((row.received ?? 0)+' received');
    rows += '<tr><th>'+escape(labels[row.name] ?? row.name)+'<small class="'+(row.complete?'ok':'warn')+'">'+
      escape(counts.join(' · '))+'</small></th>'+data+valueCell(row.actualIntervalMs,before?.actualIntervalMs)+
      valueCell(row.drainMs,before?.drainMs)+valueCell(row.missedPercent,before?.missedPercent)+
      valueCell(row.longTasksMs.count,before?.longTasksMs.count)+valueCell(row.mapFrames,before?.mapFrames)+
      valueCell(row.heapAfterMiB,before?.heapAfterMiB)+'</tr>';
  }
  const incomplete = profile.scenarios.filter(row => !row.complete);
  const warning = incomplete.length ? '<p class="warn">Incomplete samples in '+escape(incomplete.map(r=>r.name).join(', '))+
    '. Percentiles cover observed samples only.</p>' : '';
  const header = stats.map(([label])=>'<th colspan="3">'+label+'</th>').join('');
  return '<section><h2>'+escape(profile.rate)+'× CPU '+(profile.rate===1?'· normal speed':'· throttled')+
    '</h2><p>Chrome '+escape(profile.browser)+' · Idle frame interval '+fmt(profile.frameMs)+' ms</p>'+warning+
    '<div><table><thead><tr><th>Scenario</th>'+header+'<th>Interval</th><th>Drain</th><th>Missed</th><th>Long</th><th>Map</th><th>Heap</th></tr>'+
    '<tr><th>Samples</th>'+stats.map(()=>'<th>p50</th><th>p95</th><th>p99</th>').join('')+
    '<th>ms</th><th>ms</th><th>%</th><th>Tasks</th><th>Posts</th><th>MiB</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>';
}

// --- Save beside the machine-readable measurements ---
export function renderReport(report, baseline) {
  if (baseline && baseline.count !== report.count) throw Error('Compare runs with the same sample count');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>MUME gameplay timings</title>
<style>
*{box-sizing:border-box}body{background:#10191f;color:#edf4f8;font:15px/1.5 system-ui;margin:3vw}
h1,h2,p{margin:6px 0}h1{font-size:clamp(24px,3vw,44px)}h2{font-size:20px}p,small{color:#a7becf}
section{background:#16242e;border:1px solid #344653;border-radius:12px;padding:18px;margin:22px 0}
div{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:14px}
th,td{padding:10px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid #344653}
th:first-child{position:sticky;left:0;background:#16242e;text-align:left}thead th{color:#accadd}
thead tr:first-child th[colspan]{text-align:center;color:#73dfc8}small{display:block;font-weight:400}
td:nth-child(3n+2),td:nth-child(n+14),th[colspan]{border-left:1px solid #344653}
.ok{color:#73dfc8}.warn{color:#ffbe7c}footer{max-width:88ch}tr:hover td{background:#213644}
</style><h1>MUME gameplay timings</h1>
<p>${report.smoke?'Smoke test':'Full run'} · ${escape(report.started)} · 412 × 915 CSS pixels · Latencies in milliseconds</p>
${baseline?'<p>Smaller figures underneath show complete scenarios from '+escape(baseline.started)+'. Compare only matching workloads.</p>':''}
${report.profiles.map(profile=>table(profile,baseline?.profiles.find(p=>p.rate===profile.rate))).join('')}
<footer><p>p50 is the median. p95 and p99 show slower responses. Socket → log ends when the tagged row enters the DOM, before painting. Input times include browser scheduling.</p>
<p>Interval shows actual workload pacing. Drain estimates how long the final tagged row took to appear after the fixture finished dispatching the workload.</p>
<p>Missed frames are estimated from animation intervals. Map posts count frame messages sent to the worker. Heap is the main page’s JavaScript heap at the end of each workload. Garbage collection can move this figure in either direction.</p>
<p>These results come from desktop Chrome with touch emulation. CPU throttling does not reproduce a phone’s GPU or display.</p></footer></html>`;
}

export async function saveReport(file, report, baseline) {
  if (!file.endsWith('.json')) throw Error('Expected a JSON benchmark file');
  await writeFile(file.slice(0,-5)+'.html',renderReport(report,baseline));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , file, previous] = process.argv;
  const read = async path => JSON.parse(await readFile(path,'utf8'));
  await saveReport(file, await read(file), previous ? await read(previous) : undefined);
}
