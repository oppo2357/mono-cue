import path from 'node:path';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { mountConfig, mcpCommand } from './knolo.mjs';
import { openImage } from './proof.mjs';

// Print a host fragment for review. Never edit a host's own configuration.
// Keep audit logs private and local to the directory chosen by the operator.
const { pin } = openImage();
const base = path.resolve('.local');
mkdirSync(base, {recursive:true, mode:0o700});
const home = mkdtempSync(path.join(base, 'host-'));
const cfg = mountConfig({home}, pin);
console.log(JSON.stringify({ mcpServers: { 'mono-cue': mcpCommand(cfg) } }, null, 2));
