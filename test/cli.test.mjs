import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { root, isolated, json, pinFile } from '../tools/knolo.mjs';

test('CLI returns cue-specific exit codes and binds the WAV to the pin', async () => {
  await isolated(s => {
    function check(file, first, end, status) {
      const p = spawnSync(process.execPath, [path.join(root, 'tools/check.mjs'), file, first, end], {
        cwd: s.home, env: s.env, encoding: 'utf8', windowsHide: true, timeout: 120000,
      });
      assert.ifError(p.error);
      assert.equal(p.status, status, p.stderr);
      if (status === 1) {
        assert.equal(p.stdout, '');
        assert.match(p.stderr, /No verdict/);
        return;
      }
      assert.equal(p.stderr, '');
      const report = JSON.parse(p.stdout);
      assert.deepEqual(report.ruleImage, json(pinFile));
      assert.deepEqual(report.window, [+first, +end]);
      assert.deepEqual(Object.keys(report.support).sort(), ['cue','method','program']);
      return report;
    }
    const readings = json(path.join(root,'samples/readings.json'));
    for (const [name, code] of [['signal', 0], ['hollow', 2]]) {
      const report = check(path.join(root, 'samples', name+'.wav'), '57600', '76800', code);
      for (const [key, expected] of Object.entries(readings[name])) {
        assert.deepEqual(report[key], expected, key);
      }
    }
    const file = path.join(s.home, 'quiet sample.wav');
    const bytes = readFileSync(path.join(root, 'samples/signal.wav'));
    assert.equal(bytes.toString('ascii',36,40), 'data');
    bytes.fill(0,44);
    writeFileSync(file, bytes);
    const silent = check(file, '0', '100', 3);
    assert.equal(silent.cue.status, 'REVIEW');
    assert.equal(silent.cue.retainedPower, null);
    check(file, '-1', '200', 1);
  });
});
