import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(process.env.COGIC_VSIX_OUT || path.join(root, 'cogic.vsix'));
const stage = mkdtempSync(path.join(tmpdir(), 'cogic-package-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && command !== process.execPath });
  if (result.status !== 0) throw new Error(`${command} failed (${result.status}): ${result.error || ''}`);
}
try {
  run(npm, ['run', 'vscode:prepublish']);
  for (const name of ['package.json', 'package-lock.json', '.vscodeignore', 'README.md', 'CHANGELOG.md', 'LICENSE', 'assets', 'media', 'out']) {
    cpSync(path.join(root, name), path.join(stage, name), { recursive: true });
  }
  run(npm, ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], stage);
  const manifestPath = path.join(stage, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  delete manifest.scripts['vscode:prepublish']; // already ran against the complete source above
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  mkdirSync(path.dirname(output), { recursive: true });
  run('npx', ['--yes', '@vscode/vsce', 'package', '--out', output], stage);
  run(process.execPath, [path.join(root, 'scripts', 'verify-vsix.mjs'), output]);
  if (process.argv.includes('--publish')) run('npx', ['--yes', '@vscode/vsce', 'publish', '--packagePath', output]);
} finally {
  rmSync(stage, { recursive: true, force: true });
}


