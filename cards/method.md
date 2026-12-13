# Half-sum measurement

monocuemath-v1 {"sample":"s16le","channels":2,"frameInterval":"half-open","scale":"energy"}

For a stereo PCM frame, mono is (L + R) / 2 using signed samples at full precision. Over N frames let S be the sum of L² + R² and C the sum of (L + R)². Stereo reference RMS is sqrt(S / (2N)). The fraction of mean energy retained is C / (2S). Do not round the half-sum to an integer or compare rounded dB readouts. S = 0 is REVIEW. A zero numerator with a non-quiet reference is full cancellation. This method assumes equal weighting and no device processing. The thresholds are the project's own choices.
