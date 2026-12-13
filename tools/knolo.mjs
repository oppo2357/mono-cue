import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const pinFile = path.join(root, 'pack/pin.json');
export const imageFile = path.join(root, 'pack/files.v5');
export const json = f => JSON.parse(readFileSync(f, 'utf8'));
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const writeJson = (f, obj) => writeFileSync(f, JSON.stringify(obj, null, 2) + '\n');
export const cards = {
  cue: 'named sound effect',
  program: 'program meter',
  method: 'half-sum measurement',
};

const bins = {
  box: 'box/bin/knolo-box.mjs',
  mcp: 'mcp/bin/knolo-mcp.mjs',
  cli: 'cli/bin/knolo.mjs',
};
const bin = name => path.join(root, 'node_modules/@knolo', bins[name]);

// The pack build sees three public cards in a blank home. No default scopes,
// environment credentials, user data, or host config enter the child process.
export async function isolated(fn) {
  const home = mkdtempSync(path.join(tmpdir(), 'monocue-'));
  const env = { HOME: home, USERPROFILE: home, TMP: home, TEMP: home, TMPDIR: home,
    GROK_HOME: home, LANG: 'C.UTF-8', NO_COLOR: '1' };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const scope = { home, env, cwd: home };
  try { return await fn(scope); }
  finally { rmSync(home, { force: true, recursive: true, maxRetries: 5 }); }
}

export function run(s, tool, ...args) {
  return execFileSync(process.execPath, [bin(tool), ...args], {
    encoding: 'utf8', windowsHide: true, env: s.env, cwd: s.cwd,
    stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000, maxBuffer: 4 * 1024 * 1024,
  }).trim();
}

export function buildPack(s) {
  const { home } = s;
  const input = path.join(home, 'cards');
  const output = path.join(home, 'out');
  const share = path.join(home, 'share');
  mkdirSync(input);
  mkdirSync(share);
  for (const id of Object.keys(cards)) {
    const file = id + '.md';
    const body = readFileSync(path.join(root, 'cards', file), 'utf8').replace(/\r\n?/g,'\n').trimEnd();
    writeFileSync(path.join(input, file), body + '\n');
  }
  const cfg = path.join(home, 'box.json');
  writeJson(cfg, { grokHome: home, output, agents: ['box'], agentId: 'box',
    scopes: { files: { roots: [input] }, skills: { roots: [] },
      memory: { roots: [] }, transcripts: { roots: [] } } });
  run(s, 'box', 'build', '--config', cfg);
  run(s, 'box', 'export', '--config', cfg, '--out', share, '--license', 'Apache-2.0');
  const pins = json(path.join(output, 'pins.json'));
  assert.deepEqual(Object.keys(pins.scopes), ['files']);
  const { sha256, stateRoot } = pins.scopes.files;
  const bytes = readFileSync(path.join(share, 'files.v5'));
  assert.equal(hash(bytes), sha256);
  assert.deepEqual(bytes, readFileSync(path.join(output, 'files.v5')));
  run(s, 'cli', 'verify', path.join(share, 'files.v5'));
  return { bytes, pin: { sha256, stateRoot }, policy: json(path.join(output, 'policy.json')) };
}

export function mountConfig(s, pin = json(pinFile)) {
  const cfg = path.join(s.home, 'mount.json');
  const auditDir = path.join(s.home, 'audit');
  mkdirSync(auditDir, { recursive: true });
  writeJson(cfg, { agentId: 'box', auditDir, mounts: [{
    id: 'files', path: imageFile, sha256: pin.sha256, stateRoot: pin.stateRoot,
    policyPath: path.join(root, 'pack/policy.json'), agents: ['box'], principal: 'box:reader',
  }] });
  return cfg;
}

export const mcpCommand = cfg => ({command:process.execPath, args:[bin('mcp'), '--config', cfg]});

// One local JSON-RPC stream. Requests are sequential, with bounded waits.
export async function search(s, {command, args}) {
  const proc = spawn(command, args, {
    windowsHide: true, env: s.env, cwd: s.cwd, stdio: ['pipe','pipe','pipe'],
  });
  const closed = new Promise(resolve => proc.on('close',resolve));
  const lines = createInterface({input: proc.stdout, crlfDelay: Infinity});
  const iterator = lines[Symbol.asyncIterator]();
  let log = '';
  proc.stderr.on('data', b => { log += b.toString().slice(-500); });
  proc.stdin.on('error', e => { log = e.message; });
  const send = msg => proc.stdin.write(JSON.stringify({jsonrpc:'2.0', ...msg}) + '\n');
  let i = 0;
  const ask = async (method,params) => {
    const id = ++i;
    send({id,method,params});
    for (;;) {
      const line = await iterator.next();
      if (line.done) throw new Error('MCP ended during ' + method + ': ' + log.slice(-500));
      const reply = JSON.parse(line.value);
      if (reply.id !== id) continue;
      if (reply.error || reply.result?.isError) throw new Error(JSON.stringify(reply).slice(0,800));
      return reply.result;
    }
  };
  const timeout = setTimeout(()=>proc.kill(),30000);
  try {
    const init = await ask('initialize',{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'mono-cue',version:'1.0.0'}});
    assert.equal(init.serverInfo.name, 'knolo');
    send({method:'notifications/initialized'});
    const results = {};
    for (const [id,query] of Object.entries(cards)) {
      const response = await ask('tools/call',{name:'knolo_search',arguments:{query, imageIds:['files']}});
      const { hits, receipts } = response.structuredContent;
      assert.equal(hits.length,1,'Expected a single result for ' + id);
      assert.equal(hits[0].imageId,'files');
      assert.ok(hits[0].excerpt.toLowerCase().includes(query));
      assert.equal(receipts.length,1);
      assert.match(receipts[0].receiptId,/^qr_[0-9a-f]{24}$/);
      results[id]={ hit:hits[0], receipt:receipts[0].receiptId };
    }
    return results;
  } finally {
    clearTimeout(timeout);
    lines.close();
    proc.stdin.end();
    const stop = setTimeout(()=>proc.kill(),2000);
    await closed;
    clearTimeout(stop);
  }
}
