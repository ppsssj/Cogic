export type EndpointPickingMode = "start" | "end";

export function toggleEndpointPicking(current: EndpointPickingMode | null, requested: EndpointPickingMode): EndpointPickingMode | null {
  return current === requested ? null : requested;
}

export function endpointPickDecision(
  mode: EndpointPickingMode | null,
  nodeId: string,
  pickableNodeIds: ReadonlySet<string>,
): { kind: "ignore" } | { kind: "reject"; endpoint: EndpointPickingMode; nodeId: string } | { kind: "pick"; endpoint: EndpointPickingMode; nodeId: string } {
  if (!mode) { return { kind: "ignore" }; }
  return pickableNodeIds.has(nodeId)
    ? { kind: "pick", endpoint: mode, nodeId }
    : { kind: "reject", endpoint: mode, nodeId };
}
