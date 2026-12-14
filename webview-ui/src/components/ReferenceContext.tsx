import type { GraphEdge } from "../lib/vscode";

export function ReferenceContext({ contexts }: { contexts: GraphEdge["referenceContexts"] }) {
  const hasType = contexts?.includes("type");
  const hasValue = contexts?.includes("value");
  let label = "Unknown context";
  let description = "No type or value context is available.";
  if (hasType && hasValue) {
    label = "Type + Value";
    description = "References in both type and value contexts.";
  } else if (hasType) {
    label = "Type";
    description = "Reference in a type context.";
  } else if (hasValue) {
    label = "Value";
    description = "Reference in a value context.";
  }

  return (
    <span className="inspectorReferenceContext mutedText">
      <span title={description}>{label}</span>
      {(hasType || hasValue) && contexts?.includes("unknown")
        ? " · Some reference contexts are unknown."
        : null}
    </span>
  );
}
