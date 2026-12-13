import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { mountKnowledgeImageV5 } from '@knolo/core';
import { validateRule } from '../lib/decision.mjs';
import { root, json, hash, run, search, mountConfig, mcpCommand, cards, pinFile, imageFile, writeJson } from './knolo.mjs';

const tokens = {cue:'monocuegate-v1',program:'monocueprogram-v1',method:'monocuemath-v1'};
export const examplesDir = path.join(root, 'evidence');
export function openImage() {
  const pin = json(pinFile);
  const data = readFileSync(imageFile);
  assert.equal(hash(data),pin.sha256,'Image byte digest differs from the published pin');
  const image = mountKnowledgeImageV5(data);
  assert.equal(image.stateRoot,pin.stateRoot,'Image state root differs from the published pin');
  assert.equal(image.objects.length,3);
  return {pin,image};
}

// Called *after* the CLI verifies the bundle. A genuine program receipt must
// never be accepted as the authority for a short cue, even with the same pin.
export function bind(id, bundle, image) {
  const query = cards[id];
  const { receipt: rec } = bundle;
  assert.equal(rec.imageId,'files');
  assert.equal(rec.query,query,'Wrong question for ' + id);
  assert.equal(rec.match,'all');
  assert.deepEqual(rec.queryResult.plan.textQuery,{
    mode:'all', terms:query.split(' ').map(text => ({text,phrase:false})), rank:'relevance'
  });
  const selected = image.objects.filter(o => o.meta.path === 'cards/' + id + '.md');
  assert.equal(selected.length,1);
  const ob = selected[0];
  assert.equal(ob.kind,'chunk');
  assert.equal(ob.meta.scope,'files');
  const hits = [{objectId:ob.id,kind:'chunk'}];
  assert.deepEqual(rec.queryResult.hits,hits);
  assert.deepEqual(rec.authorization.allowedHits,hits);
  assert.deepEqual(rec.authorization.deniedHits,[]);
  assert.equal(rec.authorization.decision,'allow');
  assert.deepEqual(rec.returned,[{objectId:ob.id,start:0,end:ob.bytes.length}]);
  const text = new TextDecoder('utf-8',{fatal:true}).decode(ob.bytes);
  const prefix = tokens[id] + ' ';
  const rows = text.split('\n').filter(line => line.startsWith(prefix));
  assert.equal(rows.length,1);
  const rule = JSON.parse(rows[0].slice(prefix.length));
  if (id === 'method') {
    assert.deepEqual(rule,{sample:'s16le',channels:2,frameInterval:'half-open',scale:'energy'});
  } else {
    validateRule(rule,id);
  }
  return {rule,objectId:ob.id};
}

export function verifyOne(s, where, id, opened = openImage()) {
  const file = path.join(where, id + '.receipt.json');
  const bundle = json(file);
  const {image,pin} = opened;
  const verify = JSON.parse(run(s,'cli','receipt','verify',file,'--pack',imageFile));
  assert.equal(verify.ok,true);
  assert.equal(verify.byteSha256,pin.sha256);
  assert.equal(verify.stateRoot,pin.stateRoot);
  assert.equal(verify.redactedCaller,true);
  assert.equal(verify.principal,'box:reader');
  const cite = JSON.parse(run(s,'cli','receipt','cite',file,'--pack',imageFile));
  assert.equal(cite.version,'knolo-verified-answer-v1');
  assert.equal(cite.bundleSha256,'sha256-' + hash(readFileSync(file)));
  assert.deepEqual(cite.pack,{byteSha256:pin.sha256,stateRoot:pin.stateRoot});
  const binding = bind(id,bundle,image);
  return {verify,cite,...binding};
}

export function verifyAll(s, where = examplesDir) {
  const opened = openImage();
  const result = { pin: opened.pin, cards: {} };
  for (const id of Object.keys(cards)) {
    result.cards[id] = verifyOne(s,where,id,opened);
  }
  return result;
}

export async function record(s, where) {
  const cfg = mountConfig(s);
  const found = await search(s,mcpCommand(cfg));
  mkdirSync(where, {recursive:true});
  for (const [id,entry] of Object.entries(found)) {
    const target = path.join(where,id+'.receipt.json');
    const out = JSON.parse(run(s,'cli','receipt','export',entry.receipt,'--out',target,'--config',cfg,'--redact'));
    assert.equal(out.ok,true);
    assert.equal(out.redactedCaller,true);
    assert.equal(json(target).receipt.returned[0].objectId,entry.hit.objectId);
  }
  const result = verifyAll(s,where);
  writeJson(path.join(where,'results.json'),result);
  return result;
}
