# Game cue delivery

monocuegate-v1 {"rule":"cue","mix":"half-sum","minimumRmsPcm16":128,"keepAtLeast":[1,4]}

Is the named sound effect still present in mono? Measure only the declared cue window. Its first stereo PCM frame is included and the end frame is excluded. Do not replace this interval with the whole track. Use the half-sum downmix. Below the stereo reference floor, report REVIEW. Otherwise flag LOSS if mono keeps less than one quarter of the stereo mean energy. Equality passes. A PASS describes energy in this window. A louder unrelated sound can still mask a cue. Listen before approving a mix.
