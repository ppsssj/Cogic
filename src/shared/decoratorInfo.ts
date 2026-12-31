/**
 * Q5: what the Inspector and the cards say about decorators, from the graph as analysed. Pure and renderer-independent. A decorator is not a node and makes no edge of its own: the
 * call it makes is the existing `calls` relation from the module's top level (its site is the decorator's own position); a decorator written without a call is a `references`
 * relation. The definition is found through those relations, never guessed.
 */
import type { DecoratorInfo, GraphEdge, GraphNode, GraphPayload } from "./protocol";

/** `@Log() @Route('/a')`: the decorators of a node on one line, for the card's caption (a long list is cut, never wrapped). */
export function decoratorCaption(node: Pick<GraphNode, "decorators">, max = 48): string {
  const text = (node.decorators ?? []).map(decoratorText).join(" ");
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** A caption line followed by the node's decorators (` · @Log()`); the line itself when it has none. Used where the line is not the location (a signature in Detail / Focus Detail). */
export function withDecorators(line: string, node: Pick<GraphNode, "decorators">): string {
  const deco = decoratorCaption(node);
  return deco ? `${line} · ${deco}` : line;
}

/** One decorator as written: `@Route('/a', 'b')`, `@Plain`. */
export function decoratorText(d: DecoratorInfo): string {
  if (!d.call) {return `@${d.name}`;}
  const args = d.args.join(", ") + (d.moreArgs ? `, … +${d.moreArgs}` : "");
  return `@${d.name}(${args})`;
}

const lastSegment = (name: string) => name.split(".").pop() ?? name;

/** The declaration a decorator names: the target of the `calls` edge that records its position, or, for a decorator without a call, of a `references` edge to a node of that name. */
export function decoratorDefinition(graph: Pick<GraphPayload, "nodes" | "edges">, node: GraphNode, d: DecoratorInfo): GraphNode | undefined {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const sameFile = (e: GraphEdge) => byId.get(e.source)?.file === node.file;
  if (d.call) {
    const hit = graph.edges.find((e) => e.kind === "calls" && sameFile(e) && e.sites?.some((s) => s.line === d.line && s.column === d.column));
    if (hit) {return byId.get(hit.target);}
  }
  const named = graph.edges.filter((e) => e.kind === (d.call ? "calls" : "references") && sameFile(e) && byId.get(e.target)?.name === lastSegment(d.name));
  return named.length === 1 ? byId.get(named[0].target) : undefined;
}

/** The classes and methods that carry a decorator whose definition is `target` (the reverse of decoratorDefinition), in graph order. */
export function decoratedBy(graph: Pick<GraphPayload, "nodes" | "edges">, target: GraphNode): Array<{ node: GraphNode; decorator: DecoratorInfo }> {
  const out: Array<{ node: GraphNode; decorator: DecoratorInfo }> = [];
  for (const n of graph.nodes) {
    for (const d of n.decorators ?? []) {
      if (decoratorDefinition(graph, n, d)?.id === target.id) {out.push({ node: n, decorator: d });}
    }
  }
  return out;
}
