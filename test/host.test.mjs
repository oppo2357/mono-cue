import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { isolated, root, json, search, pinFile, imageFile } from '../tools/knolo.mjs';

test('the printed host entry starts a pinned mount and retrieves the three cards', async () => {
  await isolated(async s => {
    const out = execFileSync(process.execPath, [path.join(root,'tools/host.mjs')], {
      cwd: s.home, env: s.env, windowsHide: true, encoding: 'utf8', timeout: 30000,
    });
    const spec = JSON.parse(out).mcpServers['mono-cue'];
    assert.equal(spec.command, process.execPath);
    assert.equal(spec.args[1], '--config');
    const config = json(spec.args[2]);
    assert.equal(config.mounts.length, 1);
    assert.equal(config.mounts[0].path, imageFile);
    assert.equal(config.mounts[0].stateRoot, json(pinFile).stateRoot);
    assert.equal(config.mounts[0].sha256, json(pinFile).sha256);
    assert.equal(path.relative(s.home,config.auditDir).split(path.sep)[0], '.local');
    const answers = await search(s, spec);
    for (const [key, result] of Object.entries(answers)) {
      assert.equal(result.hit.objectId, json(path.join(root,'evidence/results.json')).cards[key].objectId);
      const log = json(path.join(config.auditDir, result.receipt+'.json'));
      assert.equal(log.imageId, 'files');
      assert.equal(log.returned[0].objectId, result.hit.objectId);
    }
  });
});
