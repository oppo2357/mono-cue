import { parseWave, render } from '../lib/wave.mjs';

async function fold(context, buffer) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  const mix = context.createGain();
  mix.channelCount = 1;
  mix.channelCountMode = 'explicit';
  mix.channelInterpretation = 'speakers';
  source.connect(mix).connect(context.destination);
  source.start(0);
  return (await context.startRendering()).getChannelData(0);
}

function error(actual, expected) {
  let peak = 0;
  for (let i = 0; i < expected.length; i++) {
    peak = Math.max(peak, Math.abs(expected[i] - actual[i]));
  }
  return peak * 32768;
}

// Independent floating-point calculation on the browser's own decoded PCM.
// Only used on the two example cues, well clear of either boundary.
function cueState(stereo, mono) {
  const left = stereo.getChannelData(0);
  const right = stereo.getChannelData(1);
  let s = 0, m = 0;
  for (let i = 57600; i < 76800; i++) {
    s += (left[i] ** 2 + right[i] ** 2) / 2;
    m += mono[i] ** 2;
  }
  if (s < 19200 * (128 / 32768) ** 2) return 'REVIEW';
  return m < s / 4 ? 'LOSS' : 'PASS';
}

async function compare(file, wanted) {
  const response = await fetch('../samples/' + file);
  if (!response.ok) throw new Error(file + ' could not be loaded');
  const bytes = await response.arrayBuffer();
  const wave = parseWave(new Uint8Array(bytes));
  const [expected] = render(wave, true);
  const offline = () => new OfflineAudioContext(1, wave.frames, wave.rate);

  // First isolate the downmix by feeding exactly the same samples the player uses.
  const player = offline();
  const direct = player.createBuffer(2, wave.frames, wave.rate);
  render(wave, false).forEach((channel, i) => direct.copyToChannel(channel, i));
  const mixError = error(await fold(player, direct), expected);

  // decodeAudioData consumes bytes. Some decoders scale positive samples by
  // 32767 instead of 32768. Report this difference separately in PCM counts.
  const native = offline();
  const decoded = await native.decodeAudioData(bytes);
  if (decoded.numberOfChannels !== 2 || decoded.length !== wave.frames) {
    throw new Error('Unexpected decoded channel or frame count for ' + file);
  }
  const mono = await fold(native, decoded);
  const pipelineError = error(mono, expected);
  const verdict = cueState(decoded, mono);
  const row = document.createElement('li');
  row.textContent = file + ' · ' + wave.frames + ' frames · mix error ' + mixError +
    ' · with browser decoding ' + pipelineError.toFixed(4) + ' · cue ' + verdict;
  document.getElementById('results').append(row);
  return mixError === 0 && pipelineError <= 1 && verdict === wanted;
}

const outcome = document.getElementById('outcome');
try {
  const a = await compare('signal.wav', 'PASS');
  const b = await compare('hollow.wav', 'LOSS');
  outcome.textContent = a && b ? 'Both checks passed' : 'Check the differences below';
} catch (error) {
  outcome.textContent = 'Test incomplete. ' + error.message;
}
