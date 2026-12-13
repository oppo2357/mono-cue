# Mono Cue

**Would a player still hear the pickup on a mono speaker?** Both 3.2-second examples pass a whole-track energy check. In the second one the four rising notes nearly disappear. This [Knolo](https://github.com/HiveForensics-AI/knolo-core) pack lets an audio QA agent retrieve the rule for a named event and check the exact interval.

[Listen to A then B](https://oppo2357.github.io/mono-cue/) · [Web Audio cross-check](https://oppo2357.github.io/mono-cue/desk/smoke.html) · [Verify and cite output](evidence/results.json)

| Take | Whole track | Pickup at 1.20–1.60 s | Energy retained in the pickup |
| --- | ---: | ---: | ---: |
| [A](samples/signal.wav) | −0.879 dB PASS | −0.001 dB PASS | 99.9748% |
| [B](samples/hollow.wav) | −0.879 dB PASS | −35.988 dB LOSS | 0.0252% |

The [synthesizer](tools/fixtures.mjs) pairs the pickup with a time-reversed flourish at 2.40 s. Swapping right-channel polarity between them preserves **every absolute channel sample and the whole-track mono energy**. Move the selection to frames `115200`–`134400` and the result reverses. [Exact sums and WAV digests](samples/readings.json)

## Run locally

Use Node.js 22.16+ and npm in this directory. Installation fetches knolo-box, the CLI, core and the MCP server from the registry at the locked versions. The checks then run locally without global tools.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run replay
npm run examples
npm run listen
```

Open the loopback address printed by the last command. Use **Open WAV** for a local file, drag across the waveform or enter frame numbers, then compare Stereo and Mono. Files stay in the browser. The page uses saved rules. For verified evidence run the CLI.

```sh
node tools/check.mjs samples/hollow.wav 57600 76800
```

The expected exit is **2**. The JSON report includes the file SHA-256, half-open frame range, integer sums, both decisions, rule image pin and citation digests. A job can route by the **cue** result. Exit 0 means PASS, 2 LOSS, 3 REVIEW and 1 no verdict. Input is RIFF/WAVE, signed little-endian stereo PCM16, format tag 1, 8–192 kHz, at most 64 MiB.

Integer PCM and frame indices keep the decision reproducible. At 48 kHz, 1.20 seconds starts at frame 57600. For a 24-bit stereo master, an optional conversion is `ffmpeg -n -i stereo24.wav -c:a pcm_s16le stereo16.wav`. The report describes that 16-bit copy.

## Use with an MCP host

Run `node tools/host.mjs` from the checkout. It checks the image pin and prints a ready-to-review `mcpServers` entry with absolute paths. Add that entry to a stdio host and call `knolo_search` with `{"query":"named sound effect","imageIds":["files"]}`. Expect one hit for `cards/cue.md`.

Each invocation creates a fresh configuration and local query audit directory under `.local/`. Keep it private. The script leaves your host settings alone. Rerun after moving the checkout. The [host test](test/host.test.mjs) starts the printed command and checks its hits and audit files.

## Verify the pack

[Image](pack/files.v5) · [Pin](pack/pin.json) · [Read policy](pack/policy.json) · [Three source cards](cards)

```text
sha256     840a8c20cb964e5b4400f2dd861939d385928e4fcc5a419e95acbc4a06cbfd85
stateRoot  sha256-05fa984d384c8fd3ef0dbd8ba361d42225d966508fb2d69b3d1770d3cdb939cc
```

```sh
npm run verify
npx --no-install knolo receipt verify evidence/cue.receipt.json --pack pack/files.v5
npx --no-install knolo receipt cite evidence/cue.receipt.json --pack pack/files.v5
```

`npm run verify` verifies and cites all three saved bundles. `npm run replay` also rebuilds the same bytes with knolo-box in an empty home, mounts the pinned image over MCP stdio, searches as `box:reader`, exports redacted bundles and compares their verified objects and rules. New receipt IDs and bundle hashes vary.

| Query | Expected card | Saved receipt |
| --- | --- | --- |
| `named sound effect` | [Cue interval](cards/cue.md) | [cue](evidence/cue.receipt.json) |
| `program meter` | [Whole file](cards/program.md) | [program](evidence/program.receipt.json) |
| `half-sum measurement` | [Math and format](cards/method.md) | [method](evidence/method.receipt.json) |

A genuine program receipt could still answer the **wrong question**. The [binding check](tools/proof.mjs) requires the intended query, allowed object, full byte span and role before reading its rule. [Tests](test/evidence.test.mjs) cover both a swapped valid receipt and an altered hit. Keep a trusted copy of the pin. A receipt checks retrieval integrity. It cannot certify an audio file, a threshold or what someone heard.

## Reading the meter

Mono is `(L + R) / 2`. The share retained is `Σ(L + R)² / (2 × Σ(L² + R²))`. The decision compares integer sums before rounding. Below a stereo reference RMS of 128 PCM counts the result is REVIEW. Otherwise less than 25% retained is LOSS. These are local review thresholds. Even a PASS can hide a masked sound. Listen to the mix and check the isolated stem when available.

See the [Web Audio downmix rules](https://www.w3.org/TR/webaudio-1.1/#down-mix), [McGill WAVE reference](https://www.mmsp.ece.mcgill.ca/Documents/AudioFormats/WAVE/WAVE.html) and Knolo’s [pack](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md), [receipt](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) and [citation](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/verified-answer.md) guides.

The pack, original audio, source and documentation are [Apache-2.0](LICENSE). The bundled [IBM Plex](https://github.com/IBM/plex) fonts retain their [SIL Open Font License](desk/fonts/OFL.txt).
