import path from 'node:path';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cueStart, cueEnd, makeExample, names } from './fixtures.mjs';
import { root, isolated, hash, writeJson, json } from './knolo.mjs';
import { verifyAll } from './proof.mjs';
import { inspect } from '../lib/inspect.mjs';

const directory = path.join(root,'samples');
const create = process.argv[2]==='--write';
const proof = await isolated(s=>verifyAll(s));
if (create) mkdirSync(directory, {recursive:true});
const outputs = {};
for (const name of names) {
  const bytes=makeExample(name);
  const filepath=path.join(directory,name+'.wav');
  const obj = {fileSha256:hash(bytes),...inspect(bytes,cueStart,cueEnd,proof.cards)};
  if (create) writeFileSync(filepath,bytes);
  assert.deepEqual(readFileSync(filepath),bytes);
  outputs[name]=obj;
  console.log(name, 'program', obj.program.status, obj.program.changeDb, 'dB. Cue', obj.cue.status, obj.cue.changeDb, 'dB.');
}
assert.deepEqual(outputs.signal.program,outputs.hollow.program);
assert.deepEqual(outputs.signal.channelSquares,outputs.hollow.channelSquares);
assert.deepEqual(outputs.signal.channelPeaks,outputs.hollow.channelPeaks);
assert.equal(outputs.signal.cue.status,'PASS');
assert.equal(outputs.hollow.cue.status,'LOSS');
const report = path.join(directory,'readings.json');
if (create) writeJson(report,outputs);
assert.deepEqual(json(report),outputs);
