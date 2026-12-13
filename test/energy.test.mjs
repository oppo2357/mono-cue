import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decide } from '../lib/decision.mjs';
import { measure, parseWave, render } from '../lib/wave.mjs';
import { reportFor } from '../lib/inspect.mjs';
import { cueStart, cueEnd, flourishStart, makeExample } from '../tools/fixtures.mjs';

const cases=JSON.parse(readFileSync(new URL('../evidence/results.json',import.meta.url))).cards;
const cuePolicy=cases.cue.rule;
const stream = pairs => ({frames:pairs.length,left:i=>pairs[i][0],right:i=>pairs[i][1]});
const result = pairs => decide(measure(stream(pairs),0,pairs.length),cuePolicy,'cue');

test('identical peaks, channel power, correlation and mono loss over the entire file',()=>{
  const a = parseWave(makeExample('signal'));
  const b = parseWave(makeExample('hollow'));
  assert.equal(a.rate,48000);
  assert.equal(a.frames,153600);
  assert.deepEqual(measure(a,0,a.frames),measure(b,0,b.frames));
  const ra = reportFor(a,cueStart,cueEnd,cases);
  const rb = reportFor(b,cueStart,cueEnd,cases);
  assert.equal(ra.program.status,'PASS');
  assert.equal(rb.program.status,'PASS');
  assert.equal(ra.cue.status,'PASS');
  assert.equal(rb.cue.status,'LOSS');
  assert.equal(ra.cue.stereoSquares,rb.cue.stereoSquares);
  assert.ok(ra.cue.changeDb-rb.cue.changeDb>35);
  // The optional reverse flourish has the opposite behavior.
  assert.deepEqual(measure(a,cueStart,cueEnd),measure(b,flourishStart,flourishStart+cueEnd-cueStart));
  for(let i=0;i<a.frames;i++){
    assert.equal(a.left(i),b.left(i));
    assert.equal(Math.abs(a.right(i)),Math.abs(b.right(i)));
  }
});

test('silence, sub-floor, dual mono, one channel and phase inversion',()=>{
  assert.equal(result([[0,0]]).status,'REVIEW');
  assert.equal(result([[0,0]]).retainedPower,null);
  assert.equal(result([[127,-127]]).status,'REVIEW');
  assert.equal(result([[128,-128]]).status,'LOSS');
  assert.equal(result([[128,-128]]).fullyCancelled,true);
  assert.equal(result([[1024,1024]]).retainedPower,1);
  assert.equal(result([[4096,0]]).retainedPower,.5);
  assert.equal(result([[-32768,-32768]]).retainedPower,1);
  assert.equal(result([[32767,-32768]]).fullyCancelled,false);
});

test('one quarter is inclusive, without rounding even just below it',()=>{
  const edge=[[2048,2048],[2048,-2048],[2048,-2048],[2048,-2048]];
  assert.equal(result(edge).status,'PASS');
  assert.equal(result(edge).retainedPower,.25);
  const below=edge.with(3,[2049,-2049]);
  assert.equal(result(below).status,'LOSS');
  const tiny = {stereo:2000000000000n, sum:999999999999n, frames:20};
  assert.equal(decide(tiny,cuePolicy,'cue').status,'LOSS');
  assert.equal(decide({...tiny,sum:tiny.sum+1n},cuePolicy,'cue').status,'PASS');
});

test('role separation, invalid policies and exact half-open windows',()=>{
  const track=stream([[1000,1000],[900,-900],[1000,1000]]);
  const one=measure(track,1,2);
  assert.equal(one.frames,1);
  assert.equal(one.sum,0n);
  for(const span of [[1,1],[-1,1],[0,4],[0.25,2],[NaN,3],[0,Infinity]]) {
    assert.throws(()=>measure(track,...span),RangeError);
  }
  assert.throws(()=>decide(one,cases.program.rule,'cue'));
  assert.throws(()=>decide(one,{...cuePolicy,keepAtLeast:[1,0]},'cue'));
  assert.throws(()=>decide(one,{...cuePolicy,minimumRmsPcm16:0},'cue'));
  // The decision really depends on the card's threshold.
  const test=measure(stream([[800,0]]),0,1);
  assert.equal(decide(test,cuePolicy,'cue').status,'PASS');
  assert.equal(decide(test,{...cuePolicy,keepAtLeast:[3,4]},'cue').status,'LOSS');
});

test('integer accuracy beyond 2^53 and partial final block',()=>{
  const count=2**21+3;
  const x={frames:count,left:()=>-32768,right:i=>i===count-1?-32767:-32768};
  const e=measure(x,0,count);
  const expected=BigInt(count-1)*(2n**32n)+65535n**2n;
  assert.ok(expected>2n**53n);
  assert.equal(e.sum,expected);
  assert.equal(e.peakR,32768);
});

test('both playback paths agree with the measurement, including odd half samples',()=>{
  const x=stream([[1,0],[-32768,32767],[2047,-400],[-32768,-32768],[1,1]]);
  const mono=render(x,true,1,4);
  const stereo=render(x,false,1,4);
  assert.deepEqual(mono[0],mono[1]);
  assert.equal(mono[0][0],-1/65536);
  for (let i=0;i<3;i++) assert.equal(mono[0][i],(stereo[0][i]+stereo[1][i])/2);
  const squares=mono[0].reduce((acc,v)=>acc+(v*65536)**2,0);
  assert.equal(BigInt(squares),measure(x,1,4).sum);
});

test('independent signed-sample reference across 100 irregular windows',()=>{
  let seed=599;
  const sample=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>16);};
  const pairs=Array.from({length:1007},()=>[sample(),sample()]);
  const input=stream(pairs);
  for (let q=0;q<100;q++) {
    const a=Math.abs(sample())%930;
    const b=a+1+Math.abs(sample())%(input.frames-a);
    const x=measure(input,a,b);
    let mid=0n,side=0n,reference=0n;
    for (const pair of pairs.slice(a,b)) {
      const [l,r]=pair.map(BigInt);
      mid+=(l+r)**2n;
      side+=(l-r)**2n;
      reference+=l*l+r*r;
    }
    assert.equal(x.sum,mid);
    assert.equal(x.stereo,reference);
    assert.equal(mid+side,2n*x.stereo);
  }
});
