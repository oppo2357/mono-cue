# Program meter

monocueprogram-v1 {"rule":"program","mix":"half-sum","minimumRmsPcm16":128,"keepAtLeast":[1,4]}

What does folding the complete file to mono do? Evaluate every stereo frame using the half-sum. Report REVIEW below the reference floor. For this project the meter reports LOSS below one quarter retained mean energy, and PASS at or above that boundary. This answers a different question from game cue delivery. Never promote a program result to a cue result. A loud engine in a different part of the file can hide a lost signal.
