//src/webview/html.ts (HTML/CSP/nonce 분리)
import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";

export function getWebviewHtml(
  context: vscode.ExtensionContext,
  webview: vscode.Webview,
) {
  const webviewDistPath = path.join(context.extensionPath, "media", "webview");
  const indexPath = path.join(webviewDistPath, "index.html");
  let html = fs.readFileSync(indexPath, "utf8");
  if (process.env.COGIC_PIPELINE_PROFILE) {
    html = html.replace("</head>", '<meta name="cogic-pipeline-profile" content="on"></head>');
  }
  // P21-A E2E-only renderer observation. This adds read-only edge diagnostics to the
  // WebGL bridge; normal extension sessions do not receive the observation API.
  if (process.env.COGIC_E2E_OBSERVABILITY === "1") {
    html = html.replace("</head>", '<meta name="cogic-e2e-observability" content="on"></head>');
  }
  // P16-E test hook (guarded harness only): controlled WebGL failures; see webview-ui/src/webgl/fault.ts.
  const fault = process.env.COGIC_WEBGL_FAULT;
  if (fault && /^[a-z,-]+$/.test(fault)) {
    html = html.replace("</head>", `<meta name="cogic-webgl-fault" content="${fault}"></head>`);
  }

  const assetBaseUri = webview
    .asWebviewUri(vscode.Uri.file(webviewDistPath))
    .toString();

  // Replace base href and asset URLs
  html = html.replace(
    /<base href="[^"]*" ?\/?>/g,
    `<base href="${assetBaseUri}/" />`,
  );
  html = html.replace(
    /"(\/assets\/[^"]+)"/g,
    (_, p1) => `"${assetBaseUri}${p1}"`,
  );

  // CSP (P16-E). Always set here, right after <head> and before any script, replacing any policy the
  // built page carries (webview-ui/index.html has none, so `vite dev` keeps working). Scripts: the nonce only;
  // the entry module's import() chunks inherit it, and Pixi runs without eval via pixi.js/unsafe-eval.
  // Styles: the stylesheet plus the inline style attributes React writes. Images: extension resources and
  // data:/blob: (inlined logos, export rasterization). Fetches: extension resources only (html-to-image reads
  // the stylesheet). No remote origin is allowed.
  const cspSource = webview.cspSource;
  const nonce = getNonce();
  const meta = `<meta http-equiv="Content-Security-Policy" content="${buildWebviewCsp(cspSource, nonce)}">`;
  html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\s*/gi, "");
  html = html.replace(/<head>/i, `<head>\n    ${meta}`);

  // Ensure script tags have nonce
  html = html.replace(/<script /g, `<script nonce="${nonce}" `);

  return html;
}

export function buildWebviewCsp(cspSource: string, nonce: string) {
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `style-src ${cspSource} 'unsafe-inline'`,
    `img-src ${cspSource} data: blob:`,
    `font-src ${cspSource}`,
    `connect-src ${cspSource}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

function getNonce() {
  let text = "";
  const possible =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
