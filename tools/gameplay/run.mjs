/** @file Production gameplay benchmark. Run after npm run build. */
import { setTimeout as wait } from 'node:timers/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { session, gmcp, room } from './session.mjs';
import { distribution, installProbes } from './measure.mjs';
import { saveReport } from './report.mjs';

// --- Same workload at normal speed and with Chrome main-thread throttling ---
const smoke = process.argv.includes('--smoke');
const only = process.argv.find(s => s.startsWith('--only='))?.slice(7);
const speed = process.argv.find(s => s.startsWith('--rate='))?.slice(7);
const count = smoke ? 8 : 100;
const scenarios = [
  { name: 'movement', taps: true, travel: true, gap: 120 },
  { name: 'rapid', taps: true, gap: 65 },
  { name: 'combat', combat: true, gap: 70 },
  { name: 'crowd', crowd: true, gap: 130 },
  { name: 'combined', taps: true, travel: true, combat: true, gap: 100 },
  { name: 'history', gap: 90 },
];
if (only && !scenarios.some(s => s.name===only)) throw Error('Unknown scenario');
if (speed && !['1','4'].includes(speed)) throw Error('Use --rate=1 or --rate=4');
const markerBase = scenario => 1000*(1+scenarios.indexOf(scenario));
function deliver(socket, scenario, step) {
  const lines = [];
  if (scenario.travel || scenario.crowd) {
    const next = room(step);
    socket.send(gmcp('Room.Info', next));
    lines.push('<room><name>'+next.name+'</name></room>');
  }
  if (scenario.crowd) {
    const chars = Array.from({length: 24}, (_,i) => ({ id: i+1, type: 'npc', name: 'a guard '+(i+1) }));
    socket.send(gmcp('Room.Chars', chars));
    lines.push(...chars.map(c => c.name+' is standing here.'));
  }
  if (scenario.combat) {
    socket.send(gmcp('Char.Vitals', { hp: 450-step, maxhp: 450, move: 100, maxmove: 100 }));
    for (let i=0; i<5; i++) lines.push('You hit a green orc hard.', 'A green orc hits your left arm.');
  }
  lines.push('Benchmark '+(markerBase(scenario)+step)+'.');
  socket.send(lines.join('\n')+'\n\n> ');
}

async function coordinates(page) {
  return page.evaluate(() => ['n','s'].map(dir => {
    const button = [...document.querySelectorAll('.movement-pad-cell.pad-'+dir)].find(el => el.offsetWidth);
    if (!button) throw Error('Missing mobile direction '+dir);
    const box = button.getBoundingClientRect();
    return [box.x+box.width/2,box.y+box.height/2];
  }));
}

// --- Pace from actual dispatch times. Never inject catch-up bursts. ---
async function measure(page, socket, cdp, scenario, frameMs) {
  const buttons = await coordinates(page);
  const replies = scenario.name === 'rapid' ? 0 : count;
  let sent = 0;
  const onCommand = data => {
    if (/^(n|s|north|south)$/i.test(data.toString().trim()) && scenario.travel) {
      deliver(socket, scenario, ++sent);
    }
  };
  socket.on('message', onCommand);
  const heap = async () => (await cdp.send('Runtime.getHeapUsage')).usedSize;
  const before = await heap();
  await page.evaluate(([base,n]) => window.gameBench.start(base,n), [markerBase(scenario),replies]);
  const start = performance.now();
  for (let i=0; i<count; i++) {
    const t = performance.now();
    if (scenario.taps) await page.touchscreen.tap(...buttons[i%2]);
    else deliver(socket, scenario, ++sent);
    if (i+1 < count) await wait(Math.max(0, scenario.gap-(performance.now()-t)));
  }
  const feedMs = performance.now()-start;
  const pace = feedMs/(count-1);
  if (replies) await page.waitForFunction(() => window.gameBench.done(), undefined, {timeout:120000}).catch(e => {
    if (e.name !== 'TimeoutError') throw e;
  });
  else await wait(100);
  socket.off('message', onCommand);
  const data = await page.evaluate(() => window.gameBench.stop());
  if (replies && data.log.length !== replies) console.warn('Unobserved markers', await page.evaluate(() =>
    [...document.querySelectorAll('.message-log')].map(el => ({
      connected: el.isConnected, history: !!el.closest('.reading-history'),
      bottomGap: el.scrollHeight-el.clientHeight-el.scrollTop, tail: el.textContent.slice(-130),
    }))));
  const after = await heap();
  const dropped = data.frames.reduce((sum,ms) => sum+Math.max(0,Math.round(ms/frameMs)-1),0);
  const taps = scenario.taps ? count : 0;
  return {
    name: scenario.name, expectedTaps: taps, expectedReplies: replies,
    complete: data.commands===taps && data.input.length===taps && data.touches===taps &&
      sent===replies && data.received===replies && data.log.length===replies,
    actualIntervalMs: +pace.toFixed(1), drainMs: data.finalRow === undefined ? null :
      Math.max(0,Math.round(data.finalRow-data.start-feedMs)), touches: data.touches, commands: data.commands,
    sent, received: data.received, mapVisits: data.visits, mapFrames: data.mapFrames,
    inputMs: distribution(data.input), releaseMs: distribution(data.release), logMs: distribution(data.log),
    framesMs: distribution(data.frames), estimatedMissedFrames: dropped,
    missedPercent: +(100*dropped/Math.max(1,dropped+data.frames.length)).toFixed(1),
    longTasksMs: distribution(data.tasks), heapBeforeMiB: +(before/1048576).toFixed(1),
    heapAfterMiB: +(after/1048576).toFixed(1), elapsedMs: Math.round(data.elapsed),
  };
}

// --- Warm up map and measure idle refresh cadence before throttling ---
const report = { smoke, count, started: new Date().toISOString(), profiles: [] };
await mkdir('diagnostics',{recursive:true});
const file = 'diagnostics/gameplay-'+(smoke?'smoke-':'')+report.started.replace(/:/g,'-')+'.json';
console.log(file);
for (const rate of speed ? [Number(speed)] : [1,4]) {
  await session(async (page,socket) => {
    await page.locator('.is-mobile canvas.map-canvas[data-map-loaded=true]').first().waitFor({timeout:45000});
    await page.evaluate(installProbes);
    await page.evaluate(() => window.gameBench.start());
    await wait(1000);
    const idle = await page.evaluate(() => window.gameBench.stop());
    const frameMs = distribution(idle.frames).median;
    if (!frameMs) throw Error('Missing animation frames');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', {rate});
    const profile = { rate, frameMs, browser: page.context().browser().version(), scenarios: [] };
    report.profiles.push(profile);
    for (const scenario of scenarios) {
      if (only && scenario.name!==only) continue;
      if (scenario.name==='history') {
        for (let i=0; i<20; i++) {
          socket.send(Array.from({length:30},(_,j)=>'The wind blows past tree '+(30*i+j)+'.').join('\n')+'\n');
          await wait(60);
        }
        await wait(500);
      }
      await wait(350);
      const row = await measure(page,socket,cdp,scenario,frameMs);
      profile.scenarios.push(row);
      await writeFile(file, JSON.stringify(report,null,2)+'\n');
      await saveReport(file,report);
      console.log(rate+'x',row.name, 'input',row.inputMs,'log',row.logMs,'visits',row.mapVisits,'missed%',row.missedPercent,
        'long tasks',row.longTasksMs.count, row.complete?'OK':'INCOMPLETE');
      if (!row.complete) process.exitCode = 1;
    }
  });
}
