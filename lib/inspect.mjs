import { measure, parseWave } from './wave.mjs';
import { decide } from './decision.mjs';

export function reportFor(wave, first, end, cards) {
  const all = measure(wave,0,wave.frames);
  const cue = measure(wave,first,end);
  return {
    sampleRate:wave.rate,
    window:[first,end],
    channelPeaks:[all.peakL,all.peakR],
    channelSquares:[String(all.left),String(all.right)],
    program:decide(all,cards.program.rule,'program'),
    cue:decide(cue,cards.cue.rule,'cue'),
  };
}

export function inspect(bytes,first,end,cards) {
  return reportFor(parseWave(bytes),first,end,cards);
}
