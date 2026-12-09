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
