// Small, explicit RIFF profile shared by the CLI and the browser.
export const maxBytes = 64 * 1024 * 1024;
function requireFormat(ok, reason) {
  if (!ok) throw new Error(reason);
}

export function parseWave(bytes) {
  requireFormat(bytes instanceof Uint8Array && bytes.length <= maxBytes, 'Expected WAV data up to 64 MiB');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = i => view.getUint32(i,true);
  const u16 = i => view.getUint16(i,true);
  const tag = i => String.fromCharCode(...bytes.subarray(i,i+4));
  requireFormat(bytes.length >= 12 && tag(0) === 'RIFF' && tag(8) === 'WAVE', 'Expected a RIFF/WAVE file');
  requireFormat(u32(4)+8 === bytes.length, 'RIFF size differs from file length');
  let rate, offset, frames;
  for (let i=12; i < bytes.length;) {
    requireFormat(i+8 <= bytes.length, 'Partial chunk header');
    const name = tag(i);
    const length = u32(i+4);
    const start = i+8;
    i = start+length+(length & 1);
    requireFormat(i <= bytes.length, 'Truncated chunk or missing pad byte');
    if (name === 'fmt ') {
      requireFormat(rate === undefined && (length===16 || (length===18 && u16(start+16)===0)),
        'Expected one 16-byte PCM format or a zero-length extension');
      requireFormat(u16(start)===1 && u16(start+2)===2 && u16(start+14)===16,
        'Use uncompressed 16-bit stereo PCM (format tag 1)');
      rate = u32(start+4);
      requireFormat(rate >= 8000 && rate <= 192000, 'Use a sample rate from 8 to 192 kHz');
      requireFormat(u32(start+8)===rate*4 && u16(start+12)===4, 'Incorrect PCM byte rate or alignment');
    } else if (name === 'data') {
      requireFormat(rate !== undefined && offset === undefined, 'Expected one data chunk after fmt');
      requireFormat(length > 0 && length%4 === 0, 'Expected complete stereo frames');
      offset = start;
      frames = length/4;
    }
  }
  requireFormat(offset !== undefined,'Missing data chunk');
  return {
    rate, frames,
    left: i => view.getInt16(offset + i*4,true),
    right: i => view.getInt16(offset + i*4 + 2,true),
  };
}

export function measure(wave, start, end) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start < 0 || start >= end || end > wave.frames) {
    throw new RangeError('Choose whole frames with 0 <= start < end <= ' + wave.frames);
  }
  let left = 0n, right = 0n, sum = 0n, peakL = 0, peakR = 0;
  // At full-scale negative PCM the largest term is 2^32. A block of
  // 2^15 frames stays within 2^47. Join blocks as integers of arbitrary size.
  for (let i=start; i<end;) {
    let ll=0, rr=0, cc=0;
    const limit = Math.min(end, i+32768);
    for (;i<limit;i++) {
      const l=wave.left(i),r=wave.right(i);
      ll += l*l;
      rr += r*r;
      cc += (l+r)*(l+r);
      peakL=Math.max(peakL,Math.abs(l));
      peakR=Math.max(peakR,Math.abs(r));
    }
    left += BigInt(ll); right += BigInt(rr); sum += BigInt(cc);
  }
  return {frames:end-start,stereo:left+right,sum,left,right,peakL,peakR};
}

// Keep the half-sum in float. Mirroring mono to both outputs makes it easy
// to switch the monitor without changing the device's channel configuration.
export function render(wave, mono, start=0, end=wave.frames) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start<0 || start>=end || end>wave.frames) throw new RangeError('Invalid interval');
  const channels = [new Float32Array(end-start), new Float32Array(end-start)];
  for (let i=start; i<end; i++) {
    const l=wave.left(i),r=wave.right(i);
    channels[0][i-start]=mono?(l+r)/65536:l/32768;
    channels[1][i-start]=mono?(l+r)/65536:r/32768;
  }
  return channels;
}
