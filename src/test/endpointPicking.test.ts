import * as assert from "assert";
import { endpointPickDecision, toggleEndpointPicking } from "../graphDebugger/endpointPicking";

suite("Graph Debugger endpoint picking", () => {
  test("toggles the same mode off and switches directly between endpoints", () => {
    assert.strictEqual(toggleEndpointPicking(null, "start"), "start");
    assert.strictEqual(toggleEndpointPicking("start", "start"), null);
    assert.strictEqual(toggleEndpointPicking("start", "end"), "end");
  });

  test("accepts only allowed endpoint candidates and rejects other canvas targets", () => {
    const candidates = new Set(["callable"]);
    assert.deepStrictEqual(endpointPickDecision("start", "callable", candidates), { kind: "pick", endpoint: "start", nodeId: "callable" });
    assert.deepStrictEqual(endpointPickDecision("end", "file", candidates), { kind: "reject", endpoint: "end", nodeId: "file" });
    assert.deepStrictEqual(endpointPickDecision(null, "callable", candidates), { kind: "ignore" });
  });
});
