#!/usr/bin/env node
// P001-A.O probe (T003): LiveKit 1.14.0 built from the Go module proxy, its token grants, expiry and leeway.
// Usage: node evidence/P001-A.O/probe.mjs [--dry] <new-work-folder>   (spec R1 to R8 and R10; plan "The tool"; rulings O1 to O3)
import { spawn } from 'node:child_process';
import dgram from 'node:dgram';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REL = 'evidence/P001-A.O/probe.mjs', SELF = fileURLToPath(import.meta.url);
const DRY = process.argv.includes('--dry'), ARGS = process.argv.slice(2).filter((a) => a !== '--dry');
const DEV_KEY = 'devkey', DEV_SECRET = 'secret'; // the server's documented --dev pair (read 2), printed only masked (R10)
const MOD = 'github.com/livekit/livekit-server', VER = 'v1.14.0', GO_TC = 'go1.26.9';
const SDK = 'livekit-server-sdk@2.20.2', RTC = '@livekit/rtc-node@1.2.4', BINDING = '@livekit/rtc-ffi-bindings-linux-x64-gnu';
const PROXY_URL = 'https://proxy.golang.org', LOOKUP = `https://sum.golang.org/lookup/${MOD}@${VER}`;
const WS = 'ws://127.0.0.1:7880', HTTP = 'http://127.0.0.1:7880';
const R1_DIRS = ['/usr/local', '/root/go', '/root/.cache/go-build'];
const GO_REMOVED = ['GOFLAGS', 'GONOSUMDB', 'GONOPROXY', 'GOPRIVATE', 'GOINSECURE', 'GOSUMDB'];
const JWT = /eyJ[A-Za-z0-9_-]{10}/;
const procs = new Set(), rooms = new Set(), results = [], tokens = {};
let work = '', top = '', src = '', scratch = [], rtc = null, sdk = null, server = null, binHash = '', hasNodeIp = false;
let dirs0 = '', toneOn = false, finishing = false;
const w = (...p) => path.join(work, ...p);
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const within = (p, ms) => Promise.race([Promise.resolve(p).then(() => 'completed', (e) => `rejected: ${e?.message ?? e}`),
  sleep(ms).then(() => `not completed after ${ms / 1000} s`)]);

// R10: the one masking function; every byte of output passes through say().
function mask(s) {
  for (const f of scratch) s = s.split(f).join('<scratch>');
  return s.replace(/\/tmp\/[^\s'"`,;)\]}]*/g, '<tmp>').replace(/\/home\/[^\s'"`,;)\]}]*/g, '<home>')
    .replace(/\b[a-z][\w+.-]*:\/\/[^\s/@]+@/gi, '<url-with-credentials>@').replace(/[\w.-]*proxy[\w.-]*\s*=\S*/gi, '<proxy-setting>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<uuid>')
    .replace(/\b(?:RM|PA|TR|SR|ND|EG|IN|AG|PS)_[A-Za-z0-9]{4,}/g, '<sid>').replace(/::ffff:(?=[0-9])/gi, '')
    .replace(/127\.0\.0\.1(?!\d)/g, '<loopback>').replace(/(?<!\d)0\.0\.0\.0(?!\d)/g, '<any>').replace(/([0-9]{1,3}\.){3}[0-9]{1,3}/g, '<ipv4>')
    .replace(/(?<![\w:])(?=[0-9a-f:]*::|(?:[0-9a-f]{1,4}:){7})[0-9a-f:]+(?:%\w+)?(?![\w:])/gi, (m) => (m === '::' ? '<any>' : m === '::1' ? '<loopback>' : '<ipv6>'))
    .replace(/devkey/gi, '<dev-key>').replace(/(?<!<dev-)\bsecret\b/g, '<dev-secret>');
}
function say(text) {
  for (const raw of String(text).split('\n')) {
    const line = raw.replace(/(access_token=|Bearer )[A-Za-z0-9._-]+/g, '$1<token>'); // a token's known places, masked first
    if (JWT.test(line)) { // R10: a JWT shape anywhere else stops the tool
      fs.writeSync(1, 'stopped: a JWT shape in an output line (R10)\n');
      throw Object.assign(new Error('JWT shape'), { quiet: true });
    }
    fs.writeSync(1, mask(line) + '\n');
  }
}
const stop = (msg) => { throw Object.assign(new Error(msg), { stop: true }); };
function verdict(name, ok, text) { results.push([name, ok]); say(`${name}: ${ok ? 'pass' : 'FAIL'} [measured] ${text}`); }

async function run(cmd, args = [], { cwd, env, show = true, quiet = false, timeout = 120000, display } = {}) {
  if (!quiet) say(`$ ${display ?? [cmd, ...args].join(' ')}`);
  const t0 = Date.now(), child = spawn(cmd, args, { cwd: cwd ?? (work || undefined), env: env ?? process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  procs.add(child);
  let out = '', err = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (err += d));
  const timer = setTimeout(() => stopChild(child), timeout);
  const code = await new Promise((r) => { child.once('error', () => r(127)); child.once('close', (c, sig) => r(c ?? 128 + (os.constants.signals[sig] ?? 0))); });
  clearTimeout(timer);
  procs.delete(child);
  if (show && !quiet) for (const l of (out + err).split('\n')) if (l.trim()) say(l);
  return { code, out, err, secs: ((Date.now() - t0) / 1000).toFixed(1) };
}
async function stopChild(c) { // R10: by its own PID, SIGTERM then SIGKILL after 5 s, never by pattern
  if (c.exitCode !== null || c.signalCode !== null || !c.pid) return;
  const gone = new Promise((r) => c.once('exit', () => r(true)));
  try { process.kill(c.pid, 'SIGTERM'); } catch { return; }
  if (await Promise.race([gone, sleep(5000).then(() => false)])) return;
  try { process.kill(c.pid, 'SIGKILL'); } catch { return; }
  await Promise.race([gone, sleep(2000)]);
}
const settle = (fn) => Promise.race([Promise.resolve().then(fn).catch(() => {}), sleep(3000)]);
async function leaveRoom(room) { await settle(() => room.disconnect()); rooms.delete(room); }
async function cleanup() {
  toneOn = false;
  for (const r of [...rooms]) await leaveRoom(r);
  if (rtc) await settle(() => rtc.dispose());
  for (const c of [...procs]) await stopChild(c);
}
async function finish(code, err) {
  if (finishing) return;
  finishing = true;
  try { if (err && !err.quiet) say(`stopped: ${err.message}`); } catch { /* the JWT line was already written */ }
  await cleanup();
  if (server && code) try { const r = await run('ps', ['-p', String(server.pid), '-o', 'pid=,comm='], { show: false }); say(r.out.trim() || 'server PID gone'); } catch {}
  process.exit(code);
}
process.on('uncaughtException', (e) => finish(1, e));
process.on('unhandledRejection', (e) => finish(1, e instanceof Error ? e : new Error(String(e))));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => finish(1, new Error(`signal ${s}`)));

async function guards() {
  if (ARGS.length !== 1) { say('usage: node evidence/P001-A.O/probe.mjs [--dry] <new-work-folder>'); return 2; }
  work = path.resolve(ARGS[0]);
  const parent = path.dirname(work);
  scratch = [...new Set([parent, fs.existsSync(parent) ? fs.realpathSync(parent) : parent])].sort((a, b) => b.length - a.length);
  if (fs.existsSync(work)) { say(`refused: the work folder ${work} exists; give a new one`); return 2; }
  const git = async (args, cwd = top) => run('git', args, { cwd, quiet: true });
  top = (await git(['rev-parse', '--show-toplevel'], path.dirname(SELF))).out.trim();
  const commit = (await git(['rev-parse', '--short', 'HEAD'])).out.trim(), status = (await git(['status', '--porcelain', '--', REL])).out.trim();
  const head = await git(['show', `HEAD:${REL}`]);
  const same = head.code === 0 && head.out === fs.readFileSync(SELF, 'utf8') && fs.realpathSync(SELF) === fs.realpathSync(path.join(top, REL));
  say(`P001-A.O probe, tool commit ${commit}: git show ${commit}:${REL}${DRY ? '   (dry run: allows an uncommitted tool; never committed)' : ''}`);
  say(`$ git rev-parse --short HEAD\n${commit}\n$ git status --porcelain -- ${REL}\n${status || '(clean)'}`);
  say(`$ git show HEAD:${REL} | cmp - ${REL}\n${head.code ? 'not in HEAD' : same ? 'same' : 'differs'}`);
  if (!DRY && (status || !same)) { say('refused: the tool is uncommitted or differs from HEAD (R9)'); return 2; }
  fs.mkdirSync(w('home'), { recursive: true });
  src = fs.readFileSync(path.join(top, 'evidence/P001-A.O/sources.txt'), 'utf8');
  return 0;
}
function goEnv(toolchain) { // R1: every Go folder and the toolchain under <work>; HOME too, so Go writes nothing under /root
  const env = { ...process.env };
  for (const n of GO_REMOVED) delete env[n];
  return Object.assign(env, { GOENV: 'off', GOPATH: w('gopath'), GOMODCACHE: w('gopath/pkg/mod'), GOCACHE: w('gocache'), GOTOOLCHAIN: toolchain,
    GOPROXY: PROXY_URL, HOME: w('home'), XDG_CONFIG_HOME: w('home/.config'), XDG_CACHE_HOME: w('home/.cache') });
}
async function dirState() {
  const r = await run('stat', ['-c', '%n %y', ...R1_DIRS], { show: false, display: `stat -c '%n %y' ${R1_DIRS.join(' ')}` });
  say((r.out + r.err).trim());
  return (r.out + r.err).trim();
}
async function header() {
  say('\n## Header');
  for (const [c, a] of [['date', ['-u', '+%Y-%m-%dT%H:%M:%SZ']], ['nproc', []], ['cat', ['/proc/loadavg']]]) await run(c, a);
  await run(process.execPath, ['--version'], { display: 'node --version' });
  await run('/usr/local/go/bin/go', ['version'], { env: goEnv('local') }); // local: the installed Go only, no download
  dirs0 = await dirState();
  say('\n## Reachability (ruling O3; HTTP code only)');
  for (const u of [`${PROXY_URL}/${MOD}/@v/${VER}.info`, `${PROXY_URL}/golang.org/toolchain/@v/v0.0.1-${GO_TC}.linux-amd64.info`, LOOKUP]) {
    const r = await run('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '30', u], { show: false, display: `curl -s -o /dev/null -w '%{http_code}' --max-time 30 ${u}` });
    say(r.code === 0 && r.out !== '000' ? `HTTP ${r.out}` : `unreachable (curl exit ${r.code})`);
  }
}

async function r1() {
  say('\n## R1 the server from a verified source (route B, ruling O1)');
  const env = goEnv(GO_TC), was = GO_REMOVED.filter((n) => n in process.env);
  say(`$ # the Go child's environment: GOENV off; GOPATH ${w('gopath')}; GOMODCACHE ${w('gopath/pkg/mod')}; GOCACHE ${w('gocache')}; HOME ${w('home')};`);
  say(`$ #   GOTOOLCHAIN ${GO_TC}; GOPROXY ${PROXY_URL} (the only source); removed: ${GO_REMOVED.join(' ')} (set before: ${was.join(' ') || 'none'})`);
  const go = (args, o = {}) => run('/usr/local/go/bin/go', args, { env, show: false, timeout: 1800000, display: `go ${args.join(' ')}`, ...o });
  const failed = (step, r) => { say(`failed (exit ${r.code})`); stop(`R1 failed at ${step}; R2 to R8: moved to a LiveKit Cloud sandbox (O1)`); };
  let r = await go(['version']);
  if (r.code || !r.out.includes(`${GO_TC} `)) failed('go version', r);
  say(r.out.trim());
  if ((r = await go(['env', 'GOROOT'])).code) failed('go env GOROOT', r);
  say(r.out.trim());
  r = await go(['mod', 'download', '-json', `${MOD}@${VER}`]);
  let j = null;
  try { j = JSON.parse(r.out); } catch {}
  if (r.code || !j?.Sum || !j?.Dir) failed('go mod download', r);
  for (const k of ['Path', 'Version', 'Sum', 'GoModSum', 'Dir']) say(`${k}: ${j[k]}`);
  r = await run('curl', ['-s', '--max-time', '30', LOOKUP], { show: false });
  const h1 = r.out.match(/^\S+ v1\.14\.0 (h1:\S+)$/m)?.[1], h1mod = r.out.match(/^\S+ v1\.14\.0\/go\.mod (h1:\S+)$/m)?.[1];
  if (r.code || !h1 || !h1mod) { say(`unreachable (curl exit ${r.code})`); stop('R1 failed at the sum.golang.org lookup; R2 to R8: moved to a LiveKit Cloud sandbox (O1)'); }
  say(r.out.split('\n').filter((l) => / h1:/.test(l)).join('\n'));
  say(`Sum ${j.Sum === h1 ? 'equal' : 'DIFFERENT'}, GoModSum ${j.GoModSum === h1mod ? 'equal' : 'DIFFERENT'} (before the build) [measured]`);
  if (j.Sum !== h1 || j.GoModSum !== h1mod) stop('R1: the download differs from sum.golang.org');
  if ((r = await run('cp', ['-R', j.Dir, w('src')])).code) failed('the copy', r);
  if ((r = await run('chmod', ['-R', 'u+w', w('src')])).code) failed('chmod', r);
  r = await go(['build', '-trimpath', '-o', w('bin/livekit-server'), './cmd/server'], { cwd: w('src'), timeout: 3600000 });
  say(`exit ${r.code}, ${r.secs} s`);
  if (r.code) failed('go build', r);
  r = await go(['mod', 'verify'], { cwd: w('src') });
  if (r.code || r.out.trim().split('\n').pop() !== 'all modules verified') failed('go mod verify', r);
  say('all modules verified');
  binHash = (await run('sha256sum', [w('bin/livekit-server')])).out.split(' ')[0];
  if ((r = await run(w('bin/livekit-server'), ['--version'])).code || !(r.out + r.err).includes('1.14.0')) failed('--version names 1.14.0', r);
  r = await run(w('bin/livekit-server'), ['--help'], { show: false, display: `${w('bin/livekit-server')} --help | grep -E -- '--(dev|bind|node-ip)'` });
  const lines = (r.out + r.err).split('\n').filter((l) => /--(dev|bind|node-ip)\b/.test(l));
  say(lines.join('\n') || 'none of the three listed');
  hasNodeIp = lines.some((l) => /--node-ip\b/.test(l));
  if ((await dirState()) !== dirs0) stop('R1: /usr/local, /root/go or /root/.cache/go-build changed');
  verdict('R1', true, `v1.14.0 built from the proxy, sums equal to sum.golang.org, modules verified, sha256 ${binHash}`);
}

async function load(pkg) { // R3/R4: imported from <work>/node by absolute file URL
  const dir = w('node/node_modules', pkg), pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const pick = (x) => (typeof x === 'string' ? x : x && (pick(x.import) || pick(x.node) || pick(x.default) || pick(x.require)));
  return import(pathToFileURL(path.join(dir, pick(pj.exports?.['.'] ?? pj.exports) || pj.module || pj.main || 'index.js')).href);
}
async function r3install() {
  say(`\n## R3 install (${DRY ? 'livekit-server-sdk alone: dry run, ruling O3' : 'livekit-server-sdk and @livekit/rtc-node'})`);
  fs.mkdirSync(w('node'), { recursive: true });
  fs.writeFileSync(w('node/package.json'), '{ "name": "o-probe", "private": true }\n'); // keeps npm inside <work>/node
  const r = await run('npm', ['install', '--save-exact', '--no-audit', '--no-fund', '--loglevel=error', ...(DRY ? [SDK] : [SDK, RTC])], { cwd: w('node'), show: false, timeout: 900000 });
  say(`exit ${r.code}, ${r.secs} s`);
  if (r.code) stop('R3: npm install failed');
  const ls = await run('npm', ['ls', '--all', '--json'], { cwd: w('node'), show: false, display: 'npm ls --all --json   (cut to name and version)' });
  const walk = (deps, d) => { for (const [n, v] of Object.entries(deps ?? {})) { say(`${'  '.repeat(d)}${n}@${v.version}`); walk(v.dependencies, d + 1); } };
  walk(JSON.parse(ls.out || '{}').dependencies, 0);
  const lock = JSON.parse(fs.readFileSync(w('node/package-lock.json'), 'utf8')).packages;
  say(`$ # integrity from ${w('node/package-lock.json')}, beside sources.txt (read 7)`);
  for (const n of ['livekit-server-sdk', '@livekit/rtc-node', BINDING]) {
    const got = lock[`node_modules/${n}`];
    const doc = src.match(new RegExp(`npm view ${n.replace(/[/.]/g, '\\$&')}@\\S+ version license dist\\.integrity\\n(?:.*\\n){0,4}?dist\\.integrity = '([^']+)'`))?.[1];
    say(got ? `${n}@${got.version} ${got.integrity} (${got.integrity === doc ? 'same as' : 'DIFFERENT from'} sources.txt) [measured]` : `${n}: not installed${DRY ? ' (dry run, O3)' : ''}`);
  }
  sdk = await load('livekit-server-sdk');
}
const subGrant = (room, data = true) => ({ roomJoin: true, room, canSubscribe: true, canPublish: false, ...(data ? { canPublishData: false } : {}) });
async function mint(identity, grant, ttl, secret = DEV_SECRET) {
  const at = new sdk.AccessToken(DEV_KEY, secret, { identity, ttl });
  at.addGrant(grant);
  const mintSec = Math.floor(Date.now() / 1000), jwt = await at.toJwt();
  const [h, p] = jwt.split('.').slice(0, 2).map((x) => JSON.parse(Buffer.from(x, 'base64url').toString()));
  return { jwt, h, p, mintSec };
}
async function r3() {
  say('\n## R3 tokens (TTL 60 s; decoded; the signed string is never printed)');
  const asks = { 'sub-A': subGrant('o-room-a'), 'sub-A-min': subGrant('o-room-a', false), 'pub-A': { roomJoin: true, room: 'o-room-a', canPublish: true }, 'sub-B': subGrant('o-room-b') };
  let all = true;
  for (const [id, grant] of Object.entries(asks)) {
    const t = (tokens[id] = await mint(id, grant, 60));
    say(`$ # ${id}: new AccessToken(<dev-key>, <dev-secret>, { identity: '${id}', ttl: 60 }).addGrant(${JSON.stringify(grant)}).toJwt(), decoded`);
    say(`header ${JSON.stringify(t.h)}\npayload ${JSON.stringify(t.p)}`);
    const keys = [...new Set([...Object.keys(grant), ...Object.keys(t.p.video ?? {})])];
    const diffs = keys.filter((k) => JSON.stringify(grant[k]) !== JSON.stringify(t.p.video?.[k])).map((k) => `${k} asked ${grant[k] ?? '(none)'} got ${t.p.video?.[k] ?? '(none)'}`);
    const dt = t.p.exp - (t.p.iat ?? t.mintSec), ok = !diffs.length && Math.abs(dt - 60) <= 1;
    all &&= ok;
    say(`${id}: grants ${diffs.length ? `DIFFER: ${diffs.join('; ')}` : `equal field by field (${keys.join(', ')})`}; exp - ${t.p.iat ? 'iat' : 'the mint second'} = ${dt.toFixed(1)} s (TTL 60) [measured]`);
  }
  verdict('R3', all, 'four tokens decoded; grants and TTL as asked');
}

async function portsFree(when) {
  say(`$ # port guards ${when}: TCP <loopback>:7880 and :7881 must refuse; UDP <loopback>:7882 must bind and release (R2)`);
  const tcp = (port) => new Promise((r) => { const s = net.connect({ host: '127.0.0.1', port }); s.once('connect', () => { s.destroy(); r('accepts a connection'); }); s.once('error', (e) => r(e.code === 'ECONNREFUSED' ? 'refused' : e.code)); });
  const udp = () => new Promise((r) => { const s = dgram.createSocket('udp4'); s.once('error', (e) => { try { s.close(); } catch {} r(e.code); }); s.bind(7882, '127.0.0.1', () => s.close(() => r('bound and released'))); });
  const got = [await tcp(7880), await tcp(7881), await udp()];
  say(`7880/tcp ${got[0]}, 7881/tcp ${got[1]}, 7882/udp ${got[2]}`);
  return got[0] === 'refused' && got[1] === 'refused' && got[2] === 'bound and released';
}
const httpGet = () => new Promise((r) => { const q = http.get(`${HTTP}/`, { agent: new http.Agent(), timeout: 1000 }, (s) => { s.resume(); r(s.statusCode); }); q.on('error', () => r(0)); q.on('timeout', () => { q.destroy(); r(0); }); });
function addr(hex) {
  const [h, p] = hex.split(':'), port = parseInt(p, 16), v4 = (x) => x.match(/../g).map((b) => parseInt(b, 16)).join('.');
  if (h.length === 8) return `${v4(h.match(/../g).reverse().join(''))}:${port}`;
  const b = h.match(/.{8}/g).map((x) => x.match(/../g).reverse().join('')).join(''); // four host-order words to network order
  if (b.startsWith('00000000000000000000ffff')) return `${v4(b.slice(24))}:${port}`;
  return `[${/^0+$/.test(b) ? '::' : /^0{31}1$/.test(b) ? '::1' : b.match(/.{4}/g).join(':')}]:${port}`;
}
function sockets(pid) { // R2: ss is not installed here, so the PID's sockets come from /proc
  say(`$ # sockets of PID ${pid}, from /proc/${pid}/fd and /proc/net/{tcp,tcp6,udp,udp6} (ss is not installed)${['tcp6', 'udp6'].some((x) => !fs.existsSync(`/proc/net/${x}`)) ? '; no /proc/net/tcp6 or udp6 here, so IPv4 only' : ''}`);
  const inodes = new Set(), rows = [], ST = { '01': 'ESTAB', '0A': 'LISTEN', '07': 'UNCONN', '06': 'TIME_WAIT', '08': 'CLOSE_WAIT' };
  for (const f of fs.readdirSync(`/proc/${pid}/fd`)) try { const m = fs.readlinkSync(`/proc/${pid}/fd/${f}`).match(/^socket:\[(\d+)\]$/); if (m) inodes.add(m[1]); } catch {}
  for (const proto of ['tcp', 'tcp6', 'udp', 'udp6'].filter((x) => fs.existsSync(`/proc/net/${x}`))) // a kernel without IPv6 has no tcp6 or udp6
    for (const row of fs.readFileSync(`/proc/net/${proto}`, 'utf8').trim().split('\n').slice(1)) {
      const c = row.trim().split(/\s+/);
      if (inodes.has(c[9])) rows.push(`${proto}\t${ST[c[3]] ?? c[3]}\t${addr(c[1])}\t${addr(c[2])}`);
    }
  say(rows.join('\n') || '(none)');
  return rows;
}
async function r2() {
  say('\n## R2 the dev server on loopback');
  if (!(await portsFree('before the start'))) stop("R2: a port of 7880 to 7882 is taken (someone else's server)");
  const bin = w('bin/livekit-server'), args = ['--dev', '--bind', '127.0.0.1', ...(hasNodeIp ? ['--node-ip', '127.0.0.1'] : [])];
  if ((await run('sha256sum', [bin])).out.split(' ')[0] !== binHash) stop("R1: the binary's sha256 changed since the build");
  say(`$ ${bin} ${args.join(' ')} > ${w('server.log')} 2>&1 &`);
  const fd = fs.openSync(w('server.log'), 'a');
  server = spawn(bin, args, { cwd: work, stdio: ['ignore', fd, fd], env: { PATH: '/usr/bin:/bin', HOME: w('home') } });
  fs.closeSync(fd);
  procs.add(server);
  say(`PID ${server.pid}\n$ # GET ${HTTP}/ every 50 ms for up to 10 s`);
  const t0 = Date.now();
  let code = 0;
  while (code !== 200 && Date.now() - t0 < 10000) if ((code = await httpGet()) !== 200) await sleep(50);
  say(code === 200 ? `200 after ${Date.now() - t0} ms` : `no 200 within 10 s (last ${code || 'no answer'})`);
  const listen = sockets(server.pid).some((l) => /\tLISTEN\t\S+:7880\t/.test(l));
  verdict('R2 start', code === 200 && listen, `GET / ${code}; the 7880 listener ${listen ? 'is' : 'is NOT'} owned by PID ${server.pid}`);
  if (code !== 200 || !listen) stop('R2: the dev server did not start');
}
function transport() { // R2's transport line, taken while R4's media flows
  say("$ # the transport R4 used: the server log's selected candidate pair, else the PID's sockets");
  const hit = fs.readFileSync(w('server.log'), 'utf8').split('\n').filter((l) => /selected.?candidate|candidate.?pair/i.test(l) && /\b(udp|tcp)\b/i.test(l)).pop();
  if (hit) return say(`${hit.split('\t')[4] ?? 'log line'}: ${hit.match(/\b(udp|tcp)\b/i)[1].toLowerCase()} [measured, from the server log]`);
  const tcp = sockets(server.pid).filter((l) => /^tcp6?\tESTAB\t\S+:7881\t/.test(l)).length;
  say(`${tcp ? 'tcp' : 'udp'} [${tcp ? 'measured' : 'inferred'}, from the PID's sockets: ${tcp} established TCP on 7881; byte counts need ss, not installed]`);
}

async function join(identity, t, { count = false, setup } = {}) {
  const room = new rtc.Room(), st = { room, identity, frames: 0, subs: [], data: {} };
  rooms.add(room);
  room.on(rtc.RoomEvent.TrackSubscribed, (track, pubn, part) => {
    st.subs.push({ sid: pubn.sid, from: part.identity });
    if (count) (async () => { for await (const _ of new rtc.AudioStream(track)) st.frames++; })().catch(() => {});
  });
  room.on(rtc.RoomEvent.DataReceived, (_p, part) => { const k = part?.identity ?? '(none)'; st.data[k] = (st.data[k] ?? 0) + 1; });
  setup?.(room);
  const t0 = Date.now(), res = await within(room.connect(WS, t.jwt, { autoSubscribe: true, dynacast: true }), 10000);
  Object.assign(st, { ms: Date.now() - t0, ok: res === 'completed', error: res === 'completed' ? '' : res });
  if (!st.ok) await leaveRoom(room);
  return st;
}
async function tone(source) { // R4: 48 kHz mono, 10 ms frames of 400 Hz (4 whole cycles a frame), paced to real time
  const pcm = Int16Array.from({ length: 480 }, (_, i) => Math.round(8000 * Math.sin((2 * Math.PI * 400 * i) / 48000))), t0 = Date.now();
  for (let n = 1; toneOn; n++) { await source.captureFrame(new rtc.AudioFrame(pcm, 48000, 1, 480)); await sleep(t0 + n * 10 - Date.now() - 20); }
}
const audioTrack = (name, source) => [rtc.LocalAudioTrack.createAudioTrack(name, source), Object.assign(new rtc.TrackPublishOptions(), { source: rtc.TrackSource.SOURCE_MICROPHONE })];
async function list(room) {
  say(`$ # RoomServiceClient.listParticipants('${room}') with the dev key`);
  const ps = await new sdk.RoomServiceClient(HTTP, DEV_KEY, DEV_SECRET).listParticipants(room);
  say(ps.map((p) => `${p.identity}: ${p.tracks.length} published track(s)`).join('\n') || '(none)');
  return ps;
}
async function r4to6() {
  say('\n## R4 subscribe works');
  rtc = await load('@livekit/rtc-node');
  try { // rtc-node logs at debug unless NODE_ENV is production (its dist/log.cjs): one JSON line per join on stdout
    createRequire(import.meta.url)(w('node/node_modules/@livekit/rtc-node/dist/log.cjs')).log.level = 'info';
    say("$ # rtc-node's logger set to info (it logs at debug unless NODE_ENV is production, dist/log.cjs)");
  } catch (e) { say(`rtc-node's logger left at its level: ${e.code ?? e.message}`); }
  const pub = await join('pub-A', tokens['pub-A']), src1 = new rtc.AudioSource(48000, 1);
  if (!pub.ok) stop(`R4: pub-A could not join (${pub.error})`);
  const pubn = await pub.room.localParticipant.publishTrack(...audioTrack('o-tone', src1));
  toneOn = true;
  tone(src1).catch((e) => say(`tone stopped: ${e?.message ?? e}`));
  say('$ # pub-A joined and publishes the tone; sub-A joins and counts frames for 10 s');
  const sub = await join('sub-A', tokens['sub-A'], { count: true });
  if (!sub.ok) stop(`R4: sub-A could not join (${sub.error})`);
  await sleep(10000);
  const named = sub.subs.some((s) => s.sid === pubn.sid && s.from === 'pub-A');
  say(`track-subscribed: ${sub.subs.length} event(s), the publisher's track ${named ? 'named' : 'NOT named'}; frames in 10 s: ${sub.frames}`);
  verdict('R4', named && sub.frames >= 100, `${sub.frames} frames`);
  transport();

  say('\n## R5 publish refused\n$ # sub-A: localParticipant.publishTrack(its own synthetic audio track), 10 s at most');
  const outcome = await within(sub.room.localParticipant.publishTrack(...audioTrack('o-sub-tone', new rtc.AudioSource(48000, 1))), 10000);
  say(outcome);
  const ps = await list('o-room-a'), n = (id) => ps.find((p) => p.identity === id)?.tracks.length;
  const seen = pub.room.remoteParticipants.get('sub-A')?.trackPublications.size ?? 0, f1 = sub.frames;
  await sleep(2000);
  say(`the publisher's room shows ${seen} track(s) from sub-A; sub-A connected: ${sub.room.isConnected ?? sub.room.connectionState}; its frames ${f1} -> ${sub.frames} in 2 s after the refusal`);
  verdict('R5 publish', outcome !== 'completed' && n('sub-A') === 0 && n('pub-A') === 1 && seen === 0 && sub.frames > f1, outcome.startsWith('rejected') ? 'the call rejected' : outcome);
  const min = await join('sub-A-min', tokens['sub-A-min']);
  say(`sub-A-min join: ${min.ok ? 'accepted' : min.error}`);
  for (const st of [sub, ...(min.ok ? [min] : []), pub]) {
    const o = [];
    for (let i = 0; i < 5; i++) o.push(await within(st.room.localParticipant.publishData(new TextEncoder().encode(`o-${i}`), { reliable: true, topic: 'o' }), 5000));
    say(`$ # ${st.identity}: publishData x5\n${[...new Set(o)].join('; ')}`);
  }
  await sleep(2000);
  const got = (st, id) => st.data[id] ?? 0;
  say(`the publisher received ${got(pub, 'sub-A')} from sub-A and ${got(pub, 'sub-A-min')} from sub-A-min; sub-A received ${got(sub, 'pub-A')} from pub-A (the control)`);
  verdict('R5 data', min.ok && got(pub, 'sub-A') === 0 && got(pub, 'sub-A-min') === 0 && got(sub, 'pub-A') === 5, 'subscribers send nothing through; the control arrives');

  say("\n## R6 another room's token");
  const b = await join('sub-B', tokens['sub-B']);
  say(`sub-B join: ${b.ok ? 'accepted' : b.error} (${b.ms} ms); read after 2 s`);
  await sleep(2000);
  const inA = (await list('o-room-a')).some((p) => p.identity === 'sub-B'), inB = (await list('o-room-b')).some((p) => p.identity === 'sub-B');
  verdict('R6 room', b.ok && !inA && inB, `another room's token cannot reach room A: sub-B ${inA ? 'IS' : 'not'} in o-room-a, ${inB ? 'is' : 'NOT'} in o-room-b`);
  const noRoom = await join('o-noroom', await mint('o-noroom', { roomJoin: true, canSubscribe: true }, 60));
  say(`$ # a token with roomJoin and no room\n${noRoom.ok ? `accepted; landed in room '${noRoom.room.name}'` : noRoom.error}`);
  if (noRoom.ok) await leaveRoom(noRoom.room);
  const bad = await join('o-badsig', await mint('o-badsig', subGrant('o-room-a'), 60, 'another-signing-key-0123456789abcdef'));
  say(`$ # a token signed with another key\n${bad.ok ? 'accepted' : bad.error}`);
  if (bad.ok) await leaveRoom(bad.room);
  verdict('R6 refusals', !noRoom.ok && !bad.ok, 'both refused at join');
}

async function leewayRun(i) { // R7: one run; a join every 1 s from exp - 1 s until the first refusal
  const id = `r7-${i}`, t = await mint(id, subGrant('o-room-a'), 2);
  let last = null, first = null;
  for (let k = -1; k <= 180 && !first; k++) {
    await sleep((t.p.exp + k) * 1000 - Date.now());
    const at = Date.now() / 1000 - t.p.exp, j = await join(id, t);
    if (j.ok) { last = { at, ms: j.ms }; await leaveRoom(j.room); } else first = { at, ms: j.ms, error: j.error };
  }
  if (!first) { say(`${i}\tno refusal within 180 s`); return { i, fail: true }; }
  const c = await join(`${id}-control`, await mint(`${id}-control`, subGrant('o-room-a'), 60));
  if (!c.ok) stop(`R7 run ${i} is void: the control join after the refusal failed too (${c.error})`);
  await leaveRoom(c.room);
  say([i, last ? last.at.toFixed(2) : '-', last?.ms ?? '-', first.at.toFixed(2), first.ms, first.at.toFixed(1)].join('\t'));
  return { i, first, leeway: first.at };
}
async function r7() {
  say('\n## R7 expiry and leeway (10 runs, TTL 2 s, runs 5 s apart; seconds after exp; leeway = the first refusal)');
  say('run\tlast_accepted_s\tits_join_ms\tfirst_refused_s\tits_join_ms\tleeway_s');
  const runs = [];
  for (let i = 1; i <= 10; i++) { runs.push(leewayRun(i)); if (i < 10) await sleep(5000); }
  const ok = (await Promise.all(runs)).filter((r) => !r.fail), L = ok.map((r) => r.leeway).sort((a, b) => a - b);
  const med = L.length ? (L[(L.length - 1) >> 1] + L[L.length >> 1]) / 2 : NaN, maxMs = Math.max(0, ...ok.map((r) => r.first.ms));
  say(`leeway median ${med.toFixed(1)} s, minimum ${L[0]?.toFixed(1)} s, maximum ${L.at(-1)?.toFixed(1)} s; resolution 1 s plus a join (longest refused join ${maxMs} ms)`);
  say(`the first refusal's error text: ${ok[0]?.first.error ?? '(none)'}`);
  const re = /^\$ (zsrc .*verifier|qn 'leeway (comment|constant|applied)')/, lines = src.split('\n');
  say(`$ grep -A1 -E "${re.source}" evidence/P001-A.O/sources.txt`);
  lines.forEach((l, k) => re.test(l) && say(`${l}\n${lines[k + 1]}`));
  const doc = /const tokenLeeway = time\.Minute/.test(src) ? 60 : Number(src.match(/const tokenLeeway = (\d+) \* time\.Second/)?.[1]);
  const same = Math.abs(med - doc) <= 1 + maxMs / 1000;
  say(`documented leeway ${doc} s (read 6, the protocol module's auth/verifier.go) beside measured median ${med.toFixed(1)} s: ${same ? 'no mismatch within the resolution' : 'MISMATCH'}`);
  verdict('R7', ok.length === 10, `${ok.length} of 10 runs with a refusal`);
  return L.at(-1) ?? 180;
}
async function r8(maxL) {
  say('\n## R8 expiry during a session (sub-A-shaped, identity sub-A-r8, TTL 10 s)');
  const t = await mint('sub-A-r8', subGrant('o-room-a'), 10), evs = Object.values(rtc.RoomEvent).filter((v) => /token/i.test(String(v)));
  const st = await join('sub-A-r8', t, { count: true, setup: (room) => evs.forEach((ev) => room.on(ev, (arg) => {
    const tok = arg?.token ?? arg ?? room.token; // rtc-node 1.2.4 emits tokenRefreshed with no argument and keeps the new token in Room.token
    let exp = NaN;
    try { exp = JSON.parse(Buffer.from(String(tok).split('.')[1], 'base64url')).exp; } catch {}
    say(Number.isFinite(exp)
      ? `event ${ev}: the new token's exp is ${exp - t.p.exp} s after the first exp (read from ${arg ? 'the event' : 'Room.token, an internal getter'}; the token is not printed) [measured]`
      : `event ${ev}: the new token's exp could not be read, so no figure`);
  })) });
  say(evs.length ? `token events rtc-node exposes: ${evs.join(', ')}` : 'token refresh event: not exposed by rtc-node 1.2.4 (no RoomEvent names a token) [measured]');
  if (!st.ok) return verdict('R8', false, `join refused: ${st.error}`);
  const until = (t.p.exp + maxL + 30) * 1000;
  say(`$ # stays joined until exp + ${maxL.toFixed(1)} s + 30 s`);
  await sleep(until - 5000 - Date.now());
  const f1 = st.frames;
  await sleep(until - Date.now());
  const listed = (await list('o-room-a')).some((p) => p.identity === 'sub-A-r8'), lines = src.split('\n');
  say(`at the end: listed ${listed}; frames ${f1} -> ${st.frames} in the last 5 s`);
  lines.forEach((l, k) => /^\$ q '(expiry and reconnects|token refresh|refreshed token lifetime)'/.test(l) && say(`[documented] ${lines[k + 1]}`));
  verdict('R8', listed && st.frames > f1, listed && st.frames > f1 ? 'stays joined past exp, as the docs say' : 'DIFFERS from the docs: dropped or silent after exp');
}

async function end() {
  say('\n## End (R10)');
  verdict('R6 at the end', !(await list('o-room-a')).some((p) => p.identity === 'sub-B'), 'sub-B never in o-room-a');
  say(`$ # disconnect and dispose every room (${rooms.size})`);
  toneOn = false;
  for (const r of [...rooms]) await leaveRoom(r);
  await settle(() => rtc.dispose());
  rtc = null;
  say(`$ kill -TERM ${server.pid}   (SIGKILL after 5 s)`);
  await stopChild(server);
  say(`exit code ${server.exitCode}, signal ${server.signalCode}`);
  let r = await run('ps', ['-p', String(server.pid), '-o', 'pid=,comm='], { show: false });
  const gone = !r.out.trim();
  say(r.out.trim() || 'gone');
  r = await run('ps', ['--ppid', String(process.pid), '-o', 'pid=,comm='], { show: false });
  const kids = r.out.split('\n').filter((l) => l.trim() && !/\sps$/.test(` ${l.trim()}`)); // the ps itself left out
  say(kids.join('\n') || 'no child of the tool alive');
  const free = await portsFree('after the stop'), counts = new Map();
  const pat = /permission|denied|refus|unauthori[sz]ed|not allowed|forbidden|expired/i, hits = fs.readFileSync(w('server.log'), 'utf8').split('\n').filter((l) => pat.test(l));
  for (const l of hits) { const f = l.split('\t'), m = (f.length >= 5 ? f[4] : l).slice(0, 160); counts.set(m, (counts.get(m) ?? 0) + 1); }
  say(`$ grep -ciE '${pat.source}' ${w('server.log')}   (then cut to the message field, counted)\n${hits.length}`);
  for (const [m, c] of counts) say(`${c}\t${m}`);
  const same = (await dirState()) === dirs0;
  await run('du', ['-sh', work]);
  await run('cat', ['/proc/loadavg']);
  verdict('R1 folders', same, '/usr/local, /root/go, /root/.cache/go-build as before');
  verdict('R10 end', gone && !kids.length && free, 'server PID gone, no child alive, 7880 to 7882 free');
}

async function main() {
  const g = await guards();
  if (g) return g;
  await header();
  if (!DRY) await r1();
  await r3install();
  if (!DRY) await r2();
  await r3();
  if (DRY) say('\n## Dry run end: R1, R2, R4 to R8 and End not made (ruling O3); no Go download, no build, no server, no rtc-node');
  else { await r4to6(); await r8(await r7()); await end(); }
  const bad = results.filter((x) => !x[1]).map((x) => x[0]);
  say(`summary: ${results.length} checks, ${bad.length ? `FAILED: ${bad.join(', ')}` : 'all passed'}`);
  return bad.length ? 1 : 0;
}
main().then((c) => finish(c), (e) => finish(1, e));
