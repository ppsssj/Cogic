import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";
import { getWebviewHtml } from "../webview/html";

// P16-D: the built webview (media/webview, from npm run build:all). React Flow sessions load only the entry
// chunk; the WebGL renderer is a separate chunk reached by import() under the unchanged nonce-only CSP.
const root = path.resolve(__dirname, "..", "..");
const webviewDir = path.join(root, "media", "webview");
const assets = path.join(webviewDir, "assets");

suite("P16-D webview bundle", () => {
  const html = fs.readFileSync(path.join(webviewDir, "index.html"), "utf8");
  const files = fs.readdirSync(assets);
  const entryName = /<script type="module"[^>]*src="\/assets\/([^"]+\.js)"/.exec(html)?.[1];

  test("index.html loads one module entry and no modulepreload links", () => {
    assert.ok(entryName, "entry script");
    assert.strictEqual((html.match(/<script /g) ?? []).length, 1);
    assert.ok(!/modulepreload/.test(html));
    assert.strictEqual((html.match(/rel="stylesheet"/g) ?? []).length, 1);
  });

  test("the renderer, export library and Pixi live outside the entry chunk", () => {
    const entry = fs.readFileSync(path.join(assets, entryName!), "utf8");
    const webgl = files.find((f) => /^webglChunk-.*\.js$/.test(f));
    assert.ok(webgl, "webglChunk-*.js");
    assert.ok(entry.includes(`import("./${webgl}")`), "entry imports the WebGL chunk lazily");
    assert.ok(!entry.includes("cogic-edge"), "edge shader is not in the entry");
    assert.ok(fs.readFileSync(path.join(assets, webgl!), "utf8").includes("cogic-edge"));
    assert.ok(!/from"\.\/webglChunk-/.test(entry), "no static import of the WebGL chunk");
    assert.ok(!entry.includes("/assets/"), "chunk URLs are relative to the importing module");
  });

  // The built index.html has no CSP <meta>, so html.ts's nonce-only policy replacement has nothing to
  // rewrite (pre-existing, also in P16-C). P16-D adds no policy and every script keeps its nonce; adding the
  // meta is a separate hardening change (see P16_HANDOFF.md).
  test("every script carries the nonce and no relaxed policy is introduced", () => {
    const context = { extensionPath: root } as unknown as vscode.ExtensionContext;
    const webview = {
      cspSource: "https://example.vscode-cdn.net",
      asWebviewUri: (uri: vscode.Uri) => vscode.Uri.parse(`https://example.vscode-cdn.net${uri.path}`),
    } as unknown as vscode.Webview;
    const out = getWebviewHtml(context, webview);
    const scripts = out.match(/<script [^>]*>/g) ?? [];
    assert.strictEqual(scripts.length, 1);
    assert.match(scripts[0], /^<script nonce="[A-Za-z0-9]{32}" type="module"/);
    assert.ok(!/unsafe-eval/.test(out));
    assert.ok(!/src="https?:\/\/(?!example\.vscode-cdn\.net)/.test(out), "no external script source");
  });
});
