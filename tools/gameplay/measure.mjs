/** @file Browser-side gameplay timing probes, installed only in an isolated benchmark page. */
export function installProbes() {
  const socket = window.benchSocket;
  const now = () => performance.now();
  const send = socket.send.bind(socket);
  const decoder = new TextDecoder();
  let sample, frame, previous;
  const incoming = new Map();
  const presses = [];
  const marker = /Benchmark (\d+)\./;
  const workerPost = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function(message, ...rest) {
    if (sample && message?.type === 'visit-room') sample.visits++;
    if (sample && message?.type === 'frame' && message.frame?.view) sample.mapFrames++;
    return workerPost.call(this, message, ...rest);
  };

  // --- Input timestamps include browser event queue delay ---
  window.addEventListener('pointerdown', event => {
    if (sample && event.target.closest('.pad-n,.pad-s')) {
      presses.push({ start: event.timeStamp, id: event.pointerId, dir: event.target.closest('.pad-n') ? 'n' : 's' });
      sample.touches++;
    }
  }, true);
  window.addEventListener('pointerup', event => {
    const press = presses.find(p => p.id === event.pointerId);
    if (press) press.up = event.timeStamp;
  }, true);
  socket.send = data => {
    const time = now();
    send(data);
    if (!sample) return;
    const command = (typeof data === 'string' ? data : decoder.decode(data)).trim();
    if (!/^(n|s|north|south)$/i.test(command)) return;
    sample.commands++;
    const press = presses.shift();
    if (press?.dir === command[0].toLowerCase()) {
      sample.input.push(time - press.start);
      if (press.up !== undefined) sample.release.push(time - press.up);
    }
  };

  // --- Socket delivery to first DOM insertion of the tagged line ---
  function received(event) {
    const time = now();
    if (!sample || typeof event.data !== 'string') return;
    const id = marker.exec(event.data)?.[1];
    if (id && Number(id) > sample.base && Number(id) <= sample.last) {
      sample.received++;
      incoming.set(id, time);
    }
  }
  new MutationObserver(records => {
    if (!sample || !incoming.size) return;
    const time = now();
    // A virtualized row can be recycled, or the whole list can remount.
    // Read text once per mutation batch and avoid style/layout reads.
    if (!records.some(record => record.target.parentElement?.closest('.message-log-layout') ||
      record.target.classList?.contains('message-log-layout'))) return;
    for (const log of document.querySelectorAll('.message-log')) {
      const text = log.textContent;
      if (!text?.includes('Benchmark')) continue;
      for (const [,id] of text.matchAll(/Benchmark (\d+)\./g)) {
        if (!incoming.has(id)) continue;
        sample.log.push(time - incoming.get(id));
        if (Number(id) === sample.last) sample.finalRow = time;
        incoming.delete(id);
      }
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true });

  // --- Frame interval, long tasks and end-of-scenario accounting ---
  const recordTasks = entries => {
    if (sample) for (const entry of entries) if (entry.startTime >= sample.start) sample.tasks.push(entry.duration);
  };
  const tasks = new PerformanceObserver(list => recordTasks(list.getEntries()));
  tasks.observe({ type: 'longtask' });
  function tick(time) {
    if (previous !== undefined) sample.frames.push(time - previous);
    previous = time;
    frame = requestAnimationFrame(tick);
  }
  window.gameBench = {
    received,
    start(base = 0, replies = 0) {
      incoming.clear();
      presses.length = 0;
      previous = undefined;
      sample = { start: now(), base, last: base + replies, input: [], release: [], log: [], frames: [],
        tasks: [], touches: 0, commands: 0, received: 0, visits: 0, mapFrames: 0 };
      frame = requestAnimationFrame(tick);
    },
    done() { return !sample || sample.finalRow !== undefined; },
    stop() {
      cancelAnimationFrame(frame);
      recordTasks(tasks.takeRecords());
      const result = { ...sample, elapsed: now() - sample.start };
      sample = null;
      return result;
    },
  };
}

// --- Nearest-rank percentiles. Missing measurements stay null. ---
export function distribution(values) {
  const sorted = [...values].sort((a,b) => a-b);
  const at = q => sorted.length ? +sorted[Math.ceil(sorted.length*q)-1].toFixed(2) : null;
  return { count: sorted.length, median: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
}
