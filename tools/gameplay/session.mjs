/** @file Local production client with a loopback-only game fixture. */
import { preview } from 'vite';
import { WebSocketServer } from 'ws';
import { chromium } from '@playwright/test';
import { once } from 'node:events';

// --- Synthetic login and GMCP ---
export function gmcp(name, data) {
  return Buffer.concat([Buffer.from([255,250,201]), Buffer.from(name+' '+JSON.stringify(data)), Buffer.from([255,240])]);
}

export function room(index) {
  return index % 2
    ? { num: 8855258, name: "Trader's Way", terrain: 'CITY', exits: { s: { target: '16076004' } } }
    : { num: 16076004, name: 'Gabil Tumundum', terrain: 'CAVERN', exits: { n: { target: '8855258' } } };
}

function login(socket) {
  socket.send('\nWelcome to MUME! (LOCAL TEST)\nBy what name do you wish to be known? \n');
  socket.on('message', data => {
    const command = data.toString().trim().toLowerCase();
    if (command === 'tester') socket.send('Account Password: \n');
    if (command !== 'fixture') return;
    socket.send('\nWelcome to the land of Middle-earth!\nNow entering the game as Tester...\n\n');
    socket.send(gmcp('Char.Name', { name: 'Tester' }));
    socket.send(gmcp('Char.Vitals', { hp: 450, maxhp: 450, mana: 120, maxmana: 120, move: 100, maxmove: 100 }));
    socket.send(gmcp('Room.Info', room(0)));
    socket.send('<room><name>Gabil Tumundum</name></room>\nIt is cold and quiet here.\nExits: North\n\n> ');
  });
}

// --- No external connections or persistent user profile ---
export async function session(run) {
  const host = '127.0.0.1';
  const app = await preview({ configFile: false, build: { outDir: 'diagnostics/gameplay-dist' },
    preview: { host, port: 0 }, logLevel: 'error' });
  const server = new WebSocketServer({ host, port: 0 });
  let browser;
  try {
    await once(server, 'listening');
    server.on('connection', login);
    browser = await chromium.launch({ channel: process.env.BENCH_BROWSER || 'chrome' });
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true,
      hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' });
    const url = 'http://'+host+':'+app.httpServer.address().port;
    await page.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
    await page.addInitScript(endpoint => {
      localStorage.setItem('mume-settings-storage', JSON.stringify({ version: 46, state: {
        connectionUrl: endpoint, autoConnect: true, retroMobileTerminalDeck: true, theme: 'dark',
      }}));
      window.WebSocket = class extends WebSocket {
        constructor() {
          super(endpoint);
          window.benchSocket = this;
          // Register before the client. A later listener can run after React's
          // microtasks have already committed the row on this same socket event.
          this.addEventListener('message', event => window.gameBench?.received(event));
        }
      };
    }, 'ws://'+host+':'+server.address().port);
    page.on('pageerror', error => console.error(error.message.slice(0,240)));
    await page.goto(url);
    const input = page.locator('input:visible:not([type=checkbox]),textarea:visible').first();
    try {
      for (const [prompt, value] of [['By what name','Tester'],['Account Password','fixture']]) {
        await page.locator('body').filter({hasText: prompt}).waitFor({timeout:10000});
        await input.fill(value);
        await page.keyboard.press('Enter');
      }
      await page.waitForTimeout(2500);
      await run(page, [...server.clients][0]);
    } catch (e) {
      console.error((await page.locator('body').innerText()).slice(-650));
      throw e;
    }
  } finally {
    await browser?.close();
    for (const socket of server.clients) socket.terminate();
    server.close();
    app.httpServer.close();
  }
}
