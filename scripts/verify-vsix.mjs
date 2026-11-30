import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const archive = path.resolve(process.argv[2] || 'cogic.vsix');
const dir = mkdtempSync(path.join(tmpdir(), 'cogic-vsix-check-'));
try {
  const result = spawnSync('tar', ['-xf', archive, '-C', dir], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('VSIX extraction failed');
  const ext = path.join(dir, 'extension');
  const manifest = JSON.parse(readFileSync(path.join(ext, 'package.json'), 'utf8'));
  const requireFromExtension = createRequire(path.join(ext, 'out', 'extension.js'));
  for (const dep of Object.keys(manifest.dependencies || {})) requireFromExtension.resolve(dep);
  const ts = requireFromExtension('typescript');
  if (!existsSync(ts.getDefaultLibFilePath({}))) throw new Error('TypeScript default library missing');
  const html = readFileSync(path.join(ext, 'media', 'webview', 'index.html'), 'utf8');
  if (!html.includes('.js') || !html.includes('.css')) throw new Error('webview entry or CSS missing');
  console.log(`VSIX runtime dependency resolution and TypeScript library verified: ${ts.version}`);
} finally { rmSync(dir, { recursive: true, force: true }); }
