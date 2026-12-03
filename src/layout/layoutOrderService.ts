/**
 * P18-C2B: runs relation-order jobs in a worker thread (real parallelism: the extension host's event loop and the
 * webview's frames are not blocked). The latest request wins: a new request or an explicit cancel terminates the
 * running thread, so a superseded job never posts a result. Results carry their request id; the webview ignores any
 * id that is not its current one (stale results are dropped twice).
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { Worker } from "node:worker_threads";
import type { GraphPayload } from "../shared/protocol";
import type { LayoutOrders, LayoutProfile } from "../shared/canvasLayout";
import type { LayoutOrderMode, LayoutOrdersReply } from "../shared/relationOrder";

export type LayoutOrderJob = { requestId: string; graph: GraphPayload; root: string | null; profile: LayoutProfile; mode: LayoutOrderMode; inherit: LayoutOrders | null };
export type LayoutOrderReplyMessage = { requestId: string; result: LayoutOrdersReply | null; error: string | null; workerMs: number };

export class LayoutOrderService {
  private running: { requestId: string; worker: Worker } | null = null;
  constructor(private readonly post: (m: LayoutOrderReplyMessage) => void, private readonly log: (event: string, data: Record<string, unknown>) => void = () => {}) {}

  run(job: LayoutOrderJob) {
    this.cancel(this.running?.requestId ?? "", "superseded");
    // Diagnostics only (like COGIC_PIPELINE_PROFILE): the job's input, to reproduce a decision in the layout lab.
    const dump = process.env.COGIC_LAYOUT_ORDER_DUMP;
    if (dump) {
      try { fs.mkdirSync(dump, { recursive: true }); fs.writeFileSync(path.join(dump, `${job.requestId}-${Date.now()}.json`), JSON.stringify(job)); } catch { /* non-fatal */ }
    }
    const worker = new Worker(path.join(__dirname, "orderWorker.js"), {
      workerData: { graph: job.graph, root: job.root, profile: job.profile, mode: job.mode, inherit: job.inherit, policy: "G0" },
    });
    this.running = { requestId: job.requestId, worker };
    this.log("layoutOrder.job.start", { requestId: job.requestId, mode: job.mode, nodes: job.graph.nodes.length, relations: job.graph.edges.length, inherit: Boolean(job.inherit) });
    const done = () => { if (this.running?.worker === worker) {this.running = null;} };
    worker.once("message", (m: { ok: boolean; result?: LayoutOrdersReply; error?: string; workerMs?: number }) => {
      done();
      void worker.terminate();
      this.log("layoutOrder.job.done", { requestId: job.requestId, ok: m.ok, decision: m.result?.decision ?? null, workerMs: Math.round(m.workerMs ?? 0) });
      this.post({ requestId: job.requestId, result: m.ok ? m.result ?? null : null, error: m.ok ? null : m.error ?? "unknown", workerMs: m.workerMs ?? 0 });
    });
    worker.once("error", (e) => {
      done();
      this.log("layoutOrder.job.error", { requestId: job.requestId, error: String(e) });
      this.post({ requestId: job.requestId, result: null, error: String(e), workerMs: 0 });
    });
  }

  cancel(requestId: string, why = "cancelled") {
    if (!this.running || (requestId && this.running.requestId !== requestId)) {return;}
    const { worker, requestId: id } = this.running;
    this.running = null;
    this.log("layoutOrder.job.cancel", { requestId: id, why });
    void worker.terminate();
  }

  dispose() {
    this.cancel("", "disposed");
  }
}
