import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { isolated, json, writeJson, run, imageFile, buildPack, pinFile } from '../tools/knolo.mjs';
import { verifyAll, verifyOne, examplesDir, openImage, bind } from '../tools/proof.mjs';

test('the exported image can be rebuilt from the three cards in isolation',async()=>{
  const built=await isolated(s=>buildPack(s));
  assert.deepEqual(built.pin,json(pinFile));
  assert.deepEqual(built.bytes,readFileSync(imageFile));
});

test('each checked-in bundle verifies and cites the exact bytes, then selects its expected rule',async()=>{
  const result=await isolated(s=>verifyAll(s));
  assert.deepEqual(result,json(path.join(examplesDir,'results.json')));
});

test('a real program receipt and a real cue receipt are not interchangeable',async()=>{
  const program=json(path.join(examplesDir,'program.receipt.json'));
  const {image}=openImage();
  await isolated(s=>{
    assert.equal(verifyOne(s,examplesDir,'program').verify.ok,true);
    assert.throws(()=>bind('cue',program,image),/Wrong question/);
  });
});

test('a changed result is not accepted by the offline CLI',async()=>{
  const rec=json(path.join(examplesDir,'cue.receipt.json'));
  rec.receipt.queryResult.hits[0].objectId='sha256-'+'0'.repeat(64);
  await isolated(s=>{
    const copy=path.join(s.home,'changed.json');
    writeJson(copy,rec);
    assert.throws(()=>run(s,'cli','receipt','verify',copy,'--pack',imageFile),
      e=>Number.isInteger(e.status) && e.status!==0);
  });
});
