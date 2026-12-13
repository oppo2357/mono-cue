import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWave } from '../lib/wave.mjs';
import { makeExample } from '../tools/fixtures.mjs';

const example=makeExample('signal');
const fmt=example.subarray(12,36);
const data=example.subarray(36,48);
function riff(...parts) {
  const b=Buffer.concat([example.subarray(0,12),...parts]);
  b.writeUInt32LE(b.length-8,4);
  return b;
}
function chunk(tag,payload) {
  const b=Buffer.alloc(8+payload.length+(payload.length&1));
  b.write(tag);b.writeUInt32LE(payload.length,4);payload.copy(b,8);
  return b;
}
const one=chunk('data',Buffer.from([0,128,255,127]));

test('odd chunks, LIST metadata, 18-byte fmt and a nonzero byte offset',()=>{
  const odd=chunk('JUNK',Buffer.from([3,2,1]));
  const header=chunk('fmt ',Buffer.concat([fmt.subarray(8),Buffer.alloc(2)]));
  const full=riff(odd,header,chunk('LIST',Buffer.from('INFO')),one,odd);
  const window=Buffer.concat([Buffer.from([1,2,3]),full,Buffer.alloc(23)]).subarray(3,3+full.length);
  const only=parseWave(window);
  assert.equal(only.frames,1);
  assert.equal(only.left(0),-32768);
  assert.equal(only.right(0),32767);
});

test('rejects inconsistent or ambiguous files before computing a verdict',()=>{
  for (const input of [
    Buffer.alloc(3),riff(),riff(one,fmt),riff(fmt,fmt,one),riff(fmt,one,one),
    riff(fmt,data),riff(fmt,one,Buffer.from('TRUNC')),
    riff(fmt,chunk('data',Buffer.alloc(0))),riff(fmt,chunk('data',Buffer.alloc(3))),
    riff(fmt,one,chunk('JUNK',Buffer.from([4])).subarray(0,-1)),
  ]) assert.throws(()=>parseWave(input));
  for(const [where,bad] of [[0,0],[4,0],[8,0],[20,3],[22,1],[24,0],[28,0],[32,2],[34,24]]) {
    const b=riff(fmt,one);
    b.writeUInt16LE(bad,where);
    assert.throws(()=>parseWave(b));
  }
});
