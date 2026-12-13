import { openSync, closeSync, fstatSync, readFileSync } from 'node:fs';
import { hash, isolated } from './knolo.mjs';
import { verifyAll } from './proof.mjs';
import { maxBytes } from '../lib/wave.mjs';
import { inspect } from '../lib/inspect.mjs';

function frame(raw) {
  if (!/^(0|[1-9]\d*)$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
    throw new Error('Expected a nonnegative decimal frame index');
  }
  return Number(raw);
}

function load(file) {
  const fd=openSync(file,'r');
  try {
    const info=fstatSync(fd);
    if (!info.isFile() || info.size>maxBytes) throw new Error('Select a regular WAV up to 64 MiB');
    return readFileSync(fd);
  } finally { closeSync(fd); }
}

async function main(args) {
  if (args.length!==3) throw new Error('Usage: node tools/check.mjs FILE.wav FIRST_FRAME END_EXCLUSIVE');
  const [file,first,end]=args;
  const start=frame(first),stop=frame(end);
  const bytes=load(file);
  const {pin,cards}=await isolated(s=>verifyAll(s));
  const report=inspect(bytes,start,stop,cards);
  const support=Object.fromEntries(Object.entries(cards).map(([id,c])=>[
    id,{objectId:c.objectId,bundleSha256:c.cite.bundleSha256}
  ]));
  console.log(JSON.stringify({kind:'mono-cue-report-v1',fileSha256:hash(bytes),
    ...report,ruleImage:pin,support},null,2));
  return {PASS:0, LOSS:2, REVIEW:3}[report.cue.status];
}

main(process.argv.slice(2)).then(code=>{process.exitCode=code;}).catch(err=>{
  console.error('No verdict. ' + err.message);
  process.exitCode=1;
});
