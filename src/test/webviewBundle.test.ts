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

  // P16-E: html.ts always inserts the policy, before any script, and replaces whatever the page carries.
  test("the served page carries the nonce-only CSP before any script", () => {
    const context = { extensionPath: root } as unknown as vscode.ExtensionContext;
    const webview = {
      cspSource: "https://example.vscode-cdn.net",
      asWebviewUri: (uri: vscode.Uri) => vscode.Uri.parse(`https://example.vscode-cdn.net${uri.path}`),
    } as unknown as vscode.Webview;
    const out = getWebviewHtml(context, webview);
    const metas = out.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/g) ?? [];
    assert.strictEqual(metas.length, 1, "exactly one policy");
    assert.ok(out.indexOf("Content-Security-Policy") < out.indexOf("<script"), "policy precedes scripts");
    const csp = /content="(default-src[^"]*)"/.exec(out)![1];
    const directives = new Map(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    assert.deepStrictEqual(directives.get("default-src"), ["'none'"]);
    const scriptSrc = directives.get("script-src") ?? [];
    assert.strictEqual(scriptSrc.length, 1);
    assert.match(scriptSrc[0], /^'nonce-[A-Za-z0-9]{32}'$/);
    const nonce = /'nonce-([A-Za-z0-9]{32})'/.exec(scriptSrc[0])![1];
    const scripts = out.match(/<script [^>]*>/g) ?? [];
    assert.strictEqual(scripts.length, 1);
    assert.ok(scripts[0].startsWith(`<script nonce="${nonce}" type="module"`));
    assert.ok(!/unsafe-eval/.test(csp));
    assert.ok(!/'unsafe-inline'/.test(directives.get("script-src")!.join(" ")));
    for (const [name, values] of directives) {
      for (const v of values) {
        assert.ok(!/^(https?:|\*|wss?:)$/.test(v) && !/^https?:\/\/(?!example\.vscode-cdn\.net)/.test(v), `${name} allows ${v}`);
      }
    }
    assert.deepStrictEqual(directives.get("base-uri"), ["'none'"]);
    assert.ok(!/cogic-webgl-fault/.test(out), "no fault hook without COGIC_WEBGL_FAULT");
  });
});
