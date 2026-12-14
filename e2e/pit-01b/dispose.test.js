// PIT-01B: PRL-D1 in a real Extension Host: real webview panel, real dispose, work still pending.
// Run by copying to out/test/ (see README.md). Private members are driven directly to make the timing deterministic.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vscode = require("vscode");
const { CodeGraphPanel } = require("../panel/CodeGraphPanel");

const extension = vscode.extensions.getExtension("ppsssj.cogic");
const file = path.join(extension.extensionPath, "e2e", "prn-01a", "fixture", "src", "service", "service.ts");
const out = process.env.COGIC_PIT_EVIDENCE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function openPanel() {
  const init = CodeGraphPanel.prototype.init;
  let instance;
  CodeGraphPanel.prototype.init = function () { instance = this; return init.call(this); };
  try {
    CodeGraphPanel.open({ extensionPath: extension.extensionPath, extensionUri: extension.extensionUri, subscriptions: [],
      workspaceState: { get: (_k, d) => d, update: async () => {} }, globalState: { get: (_k, d) => d, update: async () => {} } });
  } finally { CodeGraphPanel.prototype.init = init; }
  assert.ok(instance, "panel instance");
  return instance;
}

suite("PIT-01B real panel disposal", () => {
  for (const name of ["postAnalysisForFile", "openLocation"]) {
    test(`D1: ${name} pending at dispose`, async () => {
      await vscode.commands.executeCommand("workbench.action.closeAllEditors");
      const instance = openPanel();
      await sleep(1500);
      const pending = name === "openLocation" ? instance.openLocation({ filePath: file }) : instance.postAnalysisForFile(file);
      instance.panel.dispose();
      let error;
      try { await pending; } catch (e) { error = String(e.message ?? e); }
      await sleep(1000);
      const editors = vscode.window.visibleTextEditors.map((e) => path.basename(e.document.uri.fsPath));
      if (out) fs.appendFileSync(out, JSON.stringify({ case: "D1", name, error: error ?? null, editors }) + "\n");
      assert.strictEqual(error, undefined);
      // openLocation had already asked VS Code to show the file before the panel closed; only later steps are cancellable.
      if (name === "postAnalysisForFile") assert.deepStrictEqual(editors, []);
    });
  }
});
