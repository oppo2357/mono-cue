export function validateRule(policy, expectedRole) {
  const {rule, mix, minimumRmsPcm16: floor, keepAtLeast: keep} = policy;
  if (!['cue','program'].includes(expectedRole) || rule !== expectedRole ||
      mix !== 'half-sum' || !Number.isSafeInteger(floor) || floor < 1 || floor > 32768 ||
      !Array.isArray(keep) || keep.length !== 2 ||
      !keep.every(x => Number.isSafeInteger(x) && x > 0 && x <= 65536) || keep[0] > keep[1]) {
    throw new Error('Unsupported ' + expectedRole + ' measurement policy');
  }
  return policy;
}

// Decisions use sums of squares of integers. A 1-bit half-sum must not be
// truncated to silence by an intermediate 16-bit rendering.
export function decide(energy, policy, role) {
  const {minimumRmsPcm16,keepAtLeast:[need,unit]} = validateRule(policy,role);
  const S = energy.stereo;
  const C = energy.sum;
  const floor = BigInt(minimumRmsPcm16);
  const n = BigInt(energy.frames);
  if (n <= 0n || C < 0n || S < 0n || C > 2n*S) throw new Error('Invalid energy measurement');
  const status = S < 2n*n*floor*floor ? 'REVIEW'
    : C*BigInt(unit) < 2n*S*BigInt(need) ? 'LOSS' : 'PASS';
  const fraction = S === 0n ? null : Number(C) / Number(2n*S);
  return {
    role, status,
    frames: energy.frames,
    stereoSquares: String(S),
    sumSquares: String(C),
    retainedPower: fraction,
    changeDb: fraction ? Math.round(1e3 * 10 * Math.log10(fraction)) / 1e3 : null,
    fullyCancelled: C === 0n && S > 0n,
  };
}
