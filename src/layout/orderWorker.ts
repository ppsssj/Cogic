/**
 * P18-C2B worker thread: computes guarded relation orders (src/shared/relationOrder.ts) off the extension host's
 * event loop and off the webview. One job per thread; the host terminates the thread to cancel a superseded job.
 */
import { parentPort, workerData } from "node:worker_threads";
import { performance } from "node:perf_hooks";
import { computeRelationOrders, toLayoutOrdersReply, type RelationOrderInput } from "../shared/relationOrder";

const input = workerData as Omit<RelationOrderInput, "now">;
try {
  const t0 = performance.now();
  const result = computeRelationOrders({ ...input, now: () => performance.now() });
  parentPort?.postMessage({ ok: true, result: toLayoutOrdersReply(result), workerMs: performance.now() - t0 });
} catch (error) {
  parentPort?.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
}
