// Usage: node capture.mjs <outDir> <fps> <duration> [t1,t2,... for stills]
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(new URL(import.meta.url).pathname);
const [outDir, fpsS, durS, stills] = process.argv.slice(2);
const fps = +fpsS, dur = +durS;
fs.mkdirSync(outDir, { recursive: true });
const types = { '.html':'text/html', '.css':'text/css', '.woff2':'font/woff2', '.png':'image/png', '.jpg':'image/jpeg' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const port = server.address().port;
const chrome = process.env.CHROME;
const proc = spawn(chrome, ['--headless', '--remote-debugging-port=0', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1920,1080', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise(r => { let b=''; proc.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const v = await (await fetch(wsUrl.replace('ws://','http://').replace(/\/devtools.*/, '/json/list'))).json();
const page = v.find(x => x.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params={}) => new Promise((r, j) => { const i = ++id; pend.set(i, m => m.error ? j(new Error(JSON.stringify(m.error))) : r(m.result)); ws.send(JSON.stringify({ id:i, method, params })); });
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width:1920, height:1080, deviceScaleFactor:1, mobile:false });
await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
await new Promise(r => setTimeout(r, 800));
await send('Runtime.evaluate', { expression: 'window.ready', awaitPromise: true });
const START = +(process.env.START_FRAME || 0);
const times = stills ? stills.split(',').map(Number) : Array.from({ length: Math.round(fps*dur) - START }, (_, i) => (i + START) / fps);
for (let i = 0; i < times.length; i++) {
  const t = times[i];
  await send('Runtime.evaluate', { expression: `render(${t}); new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`, awaitPromise: true });
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport:false });
  const name = stills ? `still_${t.toFixed(2)}.png` : `f_${String(i + START).padStart(5,'0')}.png`;
  fs.writeFileSync(path.join(outDir, name), Buffer.from(data, 'base64'));
}
ws.close(); proc.kill(); server.close();
console.log('captured', times.length);
