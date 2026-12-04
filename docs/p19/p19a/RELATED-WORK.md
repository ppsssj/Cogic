# P19-A — related work and existing tools (metric definitions)

Only definitions used or deliberately not used in P19-A are summarised. Definitions differ between sources; the
differences are noted.

## Dependency metrics

**Martin, "OO Design Quality Metrics: An Analysis of Dependencies" (1994); *Agile Software Development: Principles,
Patterns, and Practices* (2002).** Per package:

| metric | definition |
|---|---|
| afferent coupling **Ca** | classes outside the package that depend on classes inside |
| efferent coupling **Ce** | classes inside the package that depend on classes outside |
| instability | **I = Ce / (Ca + Ce)** |
| abstractness **A** | abstract classes / all classes |
| distance from the main sequence | **D = \|A + I − 1\|** |

Principles: the Acyclic Dependencies Principle (no cycles between packages) and the Stable Dependencies Principle
(depend in the direction of stability).

**P19-A uses I at File and Folder level**, with Ca and Ce counted as distinct **units**, not classes. Martin counts
classes; this difference is stated in METRIC-DEFINITIONS.md. A and D are not computed (AUDIT: the graph lacks the
declarations needed).

**Henry & Kafura, "Software Structure Metrics Based on Information Flow" (IEEE TSE, 1981).**
- Fan-in / fan-out as the number of information flows into and out of a procedure.
- Complexity = length × (fan-in × fan-out)².

P19-A reports fan-in / fan-out as distinct dependent / depended units, **plus** relation counts separately. It does
not compute the product or a complexity score (no composite metrics, per the P19-A constraints).

**Lakos, *Large-Scale C++ Software Design* (1996).** Levelization of components and the Cumulative Component
Dependency (CCD). Not computed in P19-A; a candidate for later (P19-ROADMAP.md).

**MacCormack, Rusnak & Baldwin, "Exploring the Structure of Complex Software Designs" (Management Science, 2006).**
Design structure matrices and propagation cost: the share of the system reachable on average from an element. Not
computed in P19-A; a candidate for later.

## Algorithms

**Tarjan, "Depth-first search and linear graph algorithms" (SIAM J. Computing, 1972).** Strongly connected components
in O(V + E). P19-A uses an iterative version, so deep graphs cannot overflow the stack.

## Tools (what they compute, for orientation; not used as oracles)

| tool | ecosystem | relevant output |
|---|---|---|
| JDepend | Java | Martin's Ca, Ce, A, I, D per package; package cycles |
| NDepend | .NET | coupling metrics, dependency matrix and cycles, a query language |
| Structure101, Lattix | several | dependency structure matrices; layering and cycle analysis |
| ArchUnit | Java | architecture rules as tests (e.g. no cycles between packages) |
| dependency-cruiser | JS / TS | the module (import) dependency graph; rules such as no circular dependencies |
| madge | JS / TS | the module dependency graph; circular dependency detection |

**Key difference from P19-A.** The JS / TS tools work on the **import graph** (module specifiers). Cogic's relations
are **symbol-level uses** resolved by the type checker to the declaring file. The two graphs differ by design:
- barrels: an import goes to the barrel, a use goes to the declaration;
- unused or type-erased imports;
- uses Cogic does not record.

P19-A's validation measures that difference with an independent import graph from the TypeScript compiler.

## What P19-A deliberately does not adopt

- **Composite scores and thresholds.** Examples are maintainability-index-style scores, "D > 0.5 is bad", and fan-in
  limits. They encode quality judgements the metrics alone cannot support.
- **Abstractness and distance (A, D).** The input does not support them reliably.
