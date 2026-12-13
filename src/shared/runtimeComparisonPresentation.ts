export const RELATION_COMPARISON = "Relation comparison";
export const OBSERVATION_UNCERTAINTY = "Observation uncertainty";
export const NO_COMPATIBLE_SAMPLES = "No compatible stack samples yet.";
export const UNCERTAINTY_NOTE = "One unresolved relation record can point to several candidate edges. Several records can point to the same edge. The counts are reported separately.";

export const COMPARISON_METRICS = {
  matchesStatic: {
    label: "Static + Runtime",
    description: "Static relations confirmed by a compatible stack sample.",
  },
  staticOnly: {
    label: "Static Only",
    description: "Static relations with neither a confirmed match nor a candidate match in these samples. Execution outside the samples is unknown.",
  },
  runtimeOnly: {
    label: "Runtime Only",
    description: "Unique observed caller–callee pairs classified as runtime-only.",
  },
  unresolvedObservations: {
    label: "Unresolved observation relations",
    description: "Sampled relation records whose endpoints could not be resolved to one pair. Repeated records can count separately.",
  },
  possiblyObservedStaticRelations: {
    label: "Candidate static edges",
    description: "Unique static edge IDs that could match an unresolved relation record and have no confirmed match.",
  },
} as const;

export const RELATION_METRICS = ["matchesStatic", "staticOnly", "runtimeOnly"] as const;
export const UNCERTAINTY_METRICS = ["unresolvedObservations", "possiblyObservedStaticRelations"] as const;

export function incompleteObservationReason(reason: string | undefined): string {
  if (reason === "snapshot-limit-reached") return "The stack sample limit was reached.";
  if (reason === "debug-session-ended-before-end") return "The debug session ended before reaching End.";
  return "The observation ended before completing the requested range.";
}
