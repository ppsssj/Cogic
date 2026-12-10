// P24-B9: shared interaction helper for the Export Inspector, which replaced the Toolbar export dropdown.
// Opening the Inspector resizes the canvas (F1 keeps the world centre); that is not part of an export. A harness that compares the view
// before/after an export should call openExportInspector() first, measure, then export with exportWith(), so only the export is compared.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHOICES = {
  "JSON export": ["Graph Data", null],
  "SVG snapshot": ["Graph Snapshot", "SVG"],
  "JPG snapshot": ["Graph Snapshot", "JPG"],
  "Analysis report": ["Analysis Report", null],
};
export async function openExportInspector(frame, settleMs = 900) {
  if (await frame.locator(".exportPanel").count()) return false;
  await frame.locator('button[aria-label="Download"]').click();
  await frame.locator(".exportPanel").waitFor({ state: "visible", timeout: 10000 });
  await sleep(settleMs);
  return true;
}
export async function closeExportInspector(frame, settleMs = 900) {
  if (!(await frame.locator(".exportPanel").count())) return false;
  await frame.getByRole("button", { name: "Close Export", exact: true }).click();
  await sleep(settleMs);
  return true;
}
/** Picks the output (old dropdown labels are accepted) and presses Save…; the host's save dialog follows. */
export async function exportWith(frame, label) {
  const choice = CHOICES[label];
  if (!choice) throw new Error(`unknown export choice ${label}`);
  await openExportInspector(frame);
  await frame.getByRole("radio", { name: new RegExp("^" + choice[0]) }).check();
  if (choice[1]) await frame.getByRole("radio", { name: choice[1], exact: true }).check();
  await frame.getByRole("button", { name: "Save…", exact: true }).click();
}

/** Answers the host's save dialog: a native dialog is expected to be stubbed by the caller; with files.simpleDialog.enable the dialog is a quick input. */
export async function answerSaveDialog(page, file, timeoutMs = 60000) {
  const fs = await import("node:fs");
  const input = page.locator(".quick-input-widget input.input").first();
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (fs.existsSync(file)) return "native";
    if (await input.isVisible().catch(() => false)) { await input.fill(file); await sleep(300); await page.keyboard.press("Enter"); await sleep(1500); return "simple"; }
    await sleep(150);
  }
  return null;
}
/** Presses Escape in the save dialog (quick input) the way a user cancels it. */
export async function cancelSaveDialog(page, timeoutMs = 60000) {
  const input = page.locator(".quick-input-widget input.input").first();
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await input.isVisible().catch(() => false)) { await page.keyboard.press("Escape"); await sleep(800); return true; }
    await sleep(150);
  }
  return false;
}
