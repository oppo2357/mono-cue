// Original 8-beat arcade cue. No audio assets or system codecs are needed.
// The flourish is a time reversal of the pickup. The difference between
// exports is which of those two equal-power windows has reversed polarity.
const rate = 48000;
const beat = rate*2/5;
export const cueStart = 3*beat;
export const cueEnd = 4*beat;
export const flourishStart = 6*beat;
export const names = ['signal','hollow'];

function tone(t, millihertz) {
  const m = (t * millihertz) % (rate*1000);
  const triangle = 1 - 4*Math.abs(m/(rate*1000) - .5);
  return triangle*(1.5-.5*triangle*triangle);
}
const sq=x=>x*x;
function pluck(i,n,hz) {
  const u=i/n;
  const a=Math.min(1,i/104)*sq(1-u);
  return a*(.76*tone(i,hz)+.22*(1-u)*tone(i,2*hz+470)+.12*sq(1-u)*tone(i,3*hz+310));
}
function chime() {
  const line = new Int16Array(beat);
  for (const [start,f] of [[0,659255],[3200,830609],[6400,987767],[9600,1318510]]) {
    const n = Math.min(beat-start,9600);
    for (let j=0;j<n;j++) line[start+j]+=Math.round(14100*pluck(j,n,f));
  }
  return line;
}

export function makeExample(name) {
  if (!names.includes(name)) throw new Error('Unknown take');
  const n=beat*8;
  const left=new Float64Array(n);
  const right=new Float64Array(n);
  function note(when,length,hz,level,pan=0) {
    const offset=Math.round(when*beat);
    const samples=Math.round(length*beat);
    for (let i=0;i<samples;i++) {
      const z=level*pluck(i,samples,hz);
      left[offset+i]+=z*(1-pan);
      right[offset+i]+=z*(1+pan);
    }
  }
  const harmony=[
    [82407,329628,415305,493883],
    [123471,369994,493883,622254],
    [138591,329628,415305,554365],
    null,
    [110000,277183,329628,440000],
    [123471,311127,369994,493883],
    null,
    [82407,246942,329628,415305],
  ];
  for (let b=0;b<8;b++) {
    const chord=harmony[b];
    if (!chord) continue;
    note(b,.92,chord[0],12500);
    note(b+.64,.35,chord[0]*2,4850);
    for (let k=1;k<4;k++) note(b+.32+.04*k,.54,chord[k],4260,(k-2)*.29);
    if (b%2===0) note(b+.12,.26,chord[3]*2,2560,-.15);
    else note(b+.71,.25,chord[2]*2,2060,.25);
    for(let j=0;j<8400;j++) {
      const fade=sq(1-j/8400)*Math.min(j/30,1);
      const kick=fade*tone(j,62000+Math.round(71000/(1+j/261)))*7100;
      left[b*beat+j]+=kick;
      right[b*beat+j]+=kick;
    }
  }

  const pickup=chime();
  const sign=name==='signal'?1:-1;
  for(let j=0;j<beat;j++) {
    const x=pickup[j];
    const y=Math.round(x*31/32);
    left[cueStart+j]=left[flourishStart+beat-1-j]=x;
    right[cueStart+j]=sign*y;
    right[flourishStart+beat-1-j]=-sign*y;
  }
  const bytes=Buffer.alloc(44+n*4);
  bytes.write('RIFF',0);
  bytes.writeUInt32LE(bytes.length-8,4);
  bytes.write('WAVEfmt ',8);
  bytes.writeUInt32LE(16,16);
  bytes.writeUInt16LE(1,20);
  bytes.writeUInt16LE(2,22);
  bytes.writeUInt32LE(rate,24);
  bytes.writeUInt32LE(rate*4,28);
  bytes.writeUInt16LE(4,32);
  bytes.writeUInt16LE(16,34);
  bytes.write('data',36);
  bytes.writeUInt32LE(n*4,40);
  for (let i=0;i<n;i++) {
    bytes.writeInt16LE(Math.round(left[i]),44+i*4);
    bytes.writeInt16LE(Math.round(right[i]),46+i*4);
  }
  return bytes;
}
