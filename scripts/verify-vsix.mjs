import { mkdtempSync, rmSync, existsSync, readFileSync, readdirSync } from 'node:fs';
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
  const libDir = path.dirname(ts.getDefaultLibFilePath({}));
  for (const name of readdirSync(libDir).filter((n) => /^lib\..*\.d\.ts$/.test(n))) {
    for (const match of readFileSync(path.join(libDir, name), 'utf8').matchAll(/<reference\s+lib=["']([^"']+)["']/g)) {
      if (!existsSync(path.join(libDir, `lib.${match[1].toLowerCase()}.d.ts`))) throw new Error(`missing TypeScript library ${match[1]} referenced by ${name}`);
    }
  }
  const webview = path.join(ext, 'media', 'webview');
  const html = readFileSync(path.join(webview, 'index.html'), 'utf8');
  const entries = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)].map((m) => m[1]);
  if (!entries.some((s) => s.endsWith('.js')) || !entries.some((s) => s.endsWith('.css'))) throw new Error('webview entry or CSS missing');
  for (const entry of entries) if (!existsSync(path.resolve(webview, entry.startsWith('/') ? entry.slice(1) : entry))) throw new Error(`missing webview asset ${entry}`);
  const assetDir = path.join(webview, 'assets');
  const chunks = readdirSync(assetDir).filter((name) => name.endsWith('.js'));
  if (!chunks.some((name) => name.startsWith('webglChunk-'))) throw new Error('WebGL chunk missing');
  for (const chunk of chunks) {
    for (const match of readFileSync(path.join(assetDir, chunk), 'utf8').matchAll(/["']\.\/([^"']+\.js)["']/g)) {
      if (!existsSync(path.join(assetDir, match[1]))) throw new Error(`missing chunk ${match[1]} referenced by ${chunk}`);
    }
  }
  console.log(`VSIX runtime dependency resolution and TypeScript library verified: ${ts.version}`);
} finally { rmSync(dir, { recursive: true, force: true }); }

