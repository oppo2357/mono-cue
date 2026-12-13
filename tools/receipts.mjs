import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isolated, json, imageFile, pinFile, buildPack, root } from './knolo.mjs';
import { record, verifyAll, examplesDir } from './proof.mjs';

const action = process.argv[2] ?? 'verify';
const reference = path.join(examplesDir,'results.json');
await isolated(async s => {
  if (action === 'rebuild' || action === 'replay') {
    const rebuilt = buildPack(s);
    assert.deepEqual(rebuilt.pin,json(pinFile));
    assert.deepEqual(rebuilt.bytes,readFileSync(imageFile));
    assert.deepEqual(rebuilt.policy,json(path.join(root,'pack/policy.json')));
    console.log('Rebuilt the same image from three cards:',rebuilt.pin.sha256);
    if (action === 'rebuild') return;
  }
  if (action === 'replay') {
    const fresh = await record(s,path.join(s.home,'replay'));
    const permanent = verifyAll(s);
    assert.deepEqual(permanent,json(reference));
    for (const [id,card] of Object.entries(fresh.cards)) {
      const saved = permanent.cards[id];
      assert.equal(card.objectId,saved.objectId);
      assert.deepEqual(card.rule,saved.rule);
      assert.deepEqual(card.cite.pack,saved.cite.pack);
      console.log(id,card.verify.receiptId,card.objectId);
    }
    console.log('New MCP receipts replay the same rules. IDs and citation hashes belong to this run.');
  } else if (action === 'verify') {
    const result = verifyAll(s);
    assert.deepEqual(result,json(reference));
    console.log(JSON.stringify(result,null,2));
  } else {
    throw new Error('Choose verify, rebuild or replay');
  }
});
