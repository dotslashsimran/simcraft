// Render a motion-graphics page to MP4, frame by frame, with sound effects (built-in cues or your own files) and an optional music track.
//
// usage:
//   node render.mjs video.html --preview              480p draft, fast (show this to a person first)
//   node render.mjs video.html                        1080p final
//   node render.mjs video.html --snap=1.5,6,12        full-size stills only, written to out/snap-<t>.png
//   node render.mjs video.html --size=1080x1920       vertical (also 1080x1080, 1080x1350)
//   node render.mjs video.html --music=bed.mp3 --music-start=12.2 --music-gain=0.6 --sfx-gain=1.0
//
// The page must expose: window.DURATION (s), window.FPS, window.CUES ([{t, k}] or [{t, file, gain}]), window.seek(t)
// (sync or async), and optionally window.boot() that sets window.READY = true when assets are loaded.
// The element captured is #stage. Output goes to out/ next to the page.
import { chromium } from 'playwright';
import http from 'node:http';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const args = process.argv.slice(2);
const PAGE = args.find(a => !a.startsWith('--'));
if (!PAGE) { console.error('usage: node render.mjs video.html [--preview] [--snap=t1,t2] [--size=WxH] [--music=file]'); process.exit(1); }
const opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const PREVIEW = !!opt.preview;
const [W, H] = String(opt.size || '1920x1080').split('x').map(Number);
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const [PFILE, PQ] = PAGE.split('?');
const root = path.dirname(path.resolve(PFILE));
const out = path.join(root, 'out'); mkdirSync(out, { recursive: true });
const frames = path.join(out, 'frames');

// A local server, so ES modules (three.js), fonts and fetches load the same way they do in a browser.
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.json': 'application/json', '.mp4': 'video/mp4' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(readFileSync(p));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port;

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: PREVIEW ? 480 / H : 1 });
page.on('pageerror', e => console.log('pageerror:', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('page error:', m.text()); });
await page.goto(`${ORIGIN}/${path.basename(PFILE)}?render&w=${W}&h=${H}${PQ ? '&' + PQ : ''}`);
await page.evaluate(async () => { if (typeof window.boot === 'function') await window.boot(); });
await page.waitForFunction(() => window.READY === undefined || window.READY === true, null, { timeout: 60000 });
await page.evaluate(() => document.fonts && document.fonts.ready);
const { DURATION, FPS, CUES } = await page.evaluate(() => ({ DURATION: window.DURATION, FPS: window.FPS || 60, CUES: window.CUES || [] }));
if (!DURATION || (await page.evaluate(() => typeof window.seek)) !== 'function') throw new Error('page must set window.DURATION and window.seek(t)');
const stage = page.locator('#stage');

if (opt.snap) {
  for (const t of String(opt.snap).split(',').map(Number)) {
    await page.evaluate(t => window.seek(t), t);
    await stage.screenshot({ path: path.join(out, `snap-${t}.png`) });
    console.log('still →', path.join(out, `snap-${t}.png`));
  }
  await browser.close(); server.close();
  // One contact sheet of all stills, labelled with their times, so they can be judged side by side.
  const ts = String(opt.snap).split(',').map(Number), cols = Math.min(3, ts.length), rows = Math.ceil(ts.length / cols), n = cols * rows;
  const cw = 960, ch = Math.round(960 * H / W / 2) * 2, extra = n - ts.length;
  const ins = ts.flatMap(t => ['-i', path.join(out, `snap-${t}.png`)]);
  let fg = ts.map((t, i) => `[${i}:v]scale=${cw}:${ch}${label(`${t}s`)}[v${i}]`).join(';');
  if (extra) fg += `;color=black:s=${cw}x${ch}:d=1${extra > 1 ? `,split=${extra}` : ''}${Array.from({ length: extra }, (_, i) => `[p${i}]`).join('')}`;
  const cells = [...ts.map((_, i) => `[v${i}]`), ...Array.from({ length: extra }, (_, i) => `[p${i}]`)].join('');
  fg += n > 1 ? `;${cells}xstack=inputs=${n}:layout=${layout(cols, rows)}[o]` : `;${cells}null[o]`;
  try { execFileSync(FFMPEG, ['-y', '-loglevel', 'error', ...ins, '-filter_complex', fg, '-map', '[o]', '-frames:v', '1', path.join(out, 'stills-sheet.jpg')]); console.log('sheet →', path.join(out, 'stills-sheet.jpg')); } catch (e) { console.log('(no contact sheet:', String(e.message).split('\n')[0], ')'); }
  process.exit(0);
}

function layout(c, r) { const L = []; for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) L.push(`${x ? Array.from({ length: x }, () => 'w0').join('+') : 0}_${y ? Array.from({ length: y }, () => 'h0').join('+') : 0}`); return L.join('|'); }
function label(text) { const fonts = ['/System/Library/Fonts/Supplemental/Arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'C:/Windows/Fonts/arial.ttf']; const f = fonts.find(existsSync); return f ? `,drawtext=fontfile='${f}':text='${text.replace(/[:']/g, '')}':x=12:y=10:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6` : ''; }

rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
const fps = PREVIEW ? Math.min(FPS, 30) : FPS;
const total = Math.round(DURATION * fps);
const t0 = Date.now();
for (let f = 0; f < total; f++) {
  await page.evaluate(t => window.seek(t), f / fps);
  await stage.screenshot({ path: path.join(frames, `f${String(f).padStart(5, '0')}.${PREVIEW ? 'jpg' : 'png'}`), ...(PREVIEW ? { type: 'jpeg', quality: 90 } : {}) });
  if (f % 60 === 0 && f) { const el = (Date.now() - t0) / 1000; console.log(`frame ${f}/${total}  ${el.toFixed(0)} s elapsed, about ${(el / f * (total - f)).toFixed(0)} s left`); }
}
await browser.close(); server.close();

// ---- Sound: built-in cues are synthesized; cues with a `file` mix in your own recording at that time. ----
const SR = 44100, N = Math.ceil(SR * DURATION), buf = new Float32Array(N), TAU = 2 * Math.PI;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const add = (t0, len, fn) => { const s = Math.floor(t0 * SR); for (let i = 0; i < len * SR && s + i < N; i++) if (s + i >= 0) buf[s + i] += fn(i / SR); };
const noise = (len, hp, lp) => { const o = new Float32Array(Math.floor(len * SR)); let l = 0, h = 0, px = 0; for (let i = 0; i < o.length; i++) { const x = rnd() * 2 - 1; l += lp * (x - l); h = hp ? (h + l - px) * (1 - hp) : l; px = l; o[i] = h; } return o; };
const hit = (t0, arr, env, g) => { const s = Math.floor(t0 * SR); for (let i = 0; i < arr.length && s + i < N; i++) if (s + i >= 0) buf[s + i] += arr[i] * env(i / SR) * g; };
const SOUNDS = {
  click: t => { hit(t, noise(.012, .55, .9), x => Math.exp(-x * 900), .32); hit(t + .011, noise(.01, .6, .9), x => Math.exp(-x * 1100), .14); },
  tap: t => { hit(t, noise(.02, .3, .7), x => Math.exp(-x * 500), .25); add(t, .05, x => Math.sin(TAU * 220 * x) * .06 * Math.exp(-x * 80)); },
  key: t => { const f = 1 + (rnd() - .5) * .25; hit(t, noise(.03, .2, .5 * f), x => Math.exp(-x * 260), .22); add(t, .04, x => Math.sin(TAU * 190 * f * x) * .07 * Math.exp(-x * 90)); },
  tick: t => add(t, .03, x => Math.sin(TAU * 3100 * x) * .05 * Math.exp(-x * 220)),
  pop: t => { const f0 = 380 + rnd() * 120; add(t, .09, x => Math.sin(TAU * (f0 + 520 * (1 - Math.exp(-x * 45))) * x) * .15 * Math.exp(-x * 42)); },
  snap: t => { add(t, .08, x => Math.sin(TAU * (150 + 120 * Math.exp(-x * 80)) * x) * .2 * Math.exp(-x * 45)); hit(t, noise(.008, .3, .6), x => Math.exp(-x * 800), .07); },
  chime: t => [[110, .1, 3.2], [164.8, .06, 3.6], [220, .04, 4.5], [330, .014, 6]].forEach(([f, g, d]) => add(t, 1.4, x => Math.sin(TAU * f * x) * g * Math.exp(-x * d) * Math.min(1, x * 40))),
  thud: t => { add(t, .35, x => Math.sin(TAU * (52 + 80 * Math.exp(-x * 30)) * x) * .45 * Math.exp(-x * 10)); hit(t, noise(.02, .1, .3), x => Math.exp(-x * 200), .1); },
  swell: (t, d = 1.2) => add(t, d + .6, x => [55, 82.5, 110].reduce((s, f, i) => s + Math.sin(TAU * f * x) * (.08 / (i + 1)), 0) * Math.min(1, x / d) * Math.exp(-Math.max(0, x - d) * 6)),
};
const fileCache = {};
const loadSound = f => fileCache[f] ??= new Float32Array(new Uint8Array(execFileSync(FFMPEG, ['-v', 'error', '-i', path.resolve(root, f), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 })).buffer);
for (const c of CUES) {
  if (c.file) { const a = loadSound(c.file), g = c.gain ?? 1, s = Math.floor(c.t * SR); for (let i = 0; i < a.length && s + i < N; i++) if (s + i >= 0) buf[s + i] += a[i] * g; continue; }
  const fn = SOUNDS[c.k]; if (!fn) { console.log('unknown cue', c.k); continue; } fn(c.t + (rnd() - .5) * .004, c.d);
}
const sfxGain = Number(opt['sfx-gain'] ?? 1);
const wav = Buffer.alloc(44 + N * 4);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + N * 4, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const v = Math.round(Math.max(-1, Math.min(1, buf[i] * sfxGain)) * 32767); wav.writeInt16LE(v, 44 + i * 4); wav.writeInt16LE(v, 46 + i * 4); }
const sfx = path.join(out, 'sfx.wav'); writeFileSync(sfx, wav);

// ---- Encode. Music is looped if it is too short, starts at --music-start, and fades out over the last 1.5 s. ----
const base = path.basename(PFILE, '.html') + (PQ ? '-' + PQ.replace(/[^a-z0-9]+/gi, '-') : '');
const name = String(opt.out || `${base}-${PREVIEW ? 'preview480' : H + 'p'}.mp4`);
const dest = path.isAbsolute(name) || name.includes('/') ? path.resolve(name) : path.join(out, name);
mkdirSync(path.dirname(dest), { recursive: true });
const LOUD = `loudnorm=I=${opt.lufs || -15}:TP=-1.5:LRA=11,aresample=48000`;
let audio = ['-i', sfx, '-filter_complex', `[1:a]${LOUD}[a]`, '-map', '0:v', '-map', '[a]'];
if (opt.music) {
  const ms = Number(opt['music-start'] || 0), mg = Number(opt['music-gain'] ?? .6), fo = Math.max(0, DURATION - 1.5);
  audio = ['-i', sfx, '-stream_loop', '-1', '-ss', String(ms), '-i', path.resolve(String(opt.music)), '-filter_complex',
    `[2:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=${mg},afade=t=out:st=${fo}:d=1.5[m];[1:a][m]amix=inputs=2:normalize=0:duration=first,${LOUD}[a]`, '-map', '0:v', '-map', '[a]'];
}
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(frames, `f%05d.${PREVIEW ? 'jpg' : 'png'}`), ...audio,
  ...(PREVIEW ? ['-vf', 'scale=-2:480', '-preset', 'veryfast', '-crf', '24'] : ['-preset', 'slow', '-crf', '16']),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-t', String(DURATION), '-movflags', '+faststart', dest], { stdio: 'inherit' });

// A contact sheet of the whole video, for the overlap and cut-off check.
const grid = dest.replace(/\.mp4$/, '-grid.jpg');
const lf = label('x').match(/fontfile='([^']+)'/);
const stamp = lf ? `,drawtext=fontfile='${lf[1]}':text='%{pts\\:hms}':x=8:y=6:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=4` : '';
execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', dest, '-vf', `fps=${(48 / DURATION).toFixed(4)},scale=400:-1${stamp},tile=8x6`, '-frames:v', '1', grid]);
console.log(`done → ${dest}\ngrid → ${grid}\n${total} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
