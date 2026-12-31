import * as ts from "typescript";
import type { JsxOutlineItem } from "../shared/protocol";

/**
 * Q1: the JSX a function returns or builds, as written: its elements, fragments and components in source order with their nesting. Syntactic only: no type information, no
 * runtime. A conditional (`c ? <A/> : <B/>`, `a && <A/>`) or a callback that makes elements (`items.map(i => <li/>)`) keeps its elements one level inside the container that holds
 * it, with `via` saying which construct that is; both branches of a conditional are listed, nothing says which one is taken or how often a callback runs. Several return branches
 * give several top-level trees, in source order. Never a node or an edge of the graph.
 */
export const JSX_OUTLINE_CAP = 60;

type Jsx = ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment;
const isJsx = (n: ts.Node): n is Jsx => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n);

const clip = (t: string, max = 40) => {
  const x = t.replace(/\s+/g, " ").trim();
  return x.length <= max ? x : `${x.slice(0, max - 1)}…`;
};

/** The function a declaration stands for: itself, or the arrow / function expression a `const` is initialised with. */
function functionOf(decl: ts.Node): ts.FunctionLikeDeclaration | undefined {
  if (ts.isFunctionLike(decl) && (decl as ts.FunctionLikeDeclaration).body) {return decl as ts.FunctionLikeDeclaration;}
  if (ts.isVariableDeclaration(decl) && decl.initializer && (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {return decl.initializer;}
  return undefined;
}

/** A nested function that is a node of its own (declared, or named by an assignment): its JSX belongs to it, not to the function around it. */
function isOwnNode(n: ts.Node): boolean {
  if (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isClassLike(n)) {return true;}
  if ((ts.isArrowFunction(n) || ts.isFunctionExpression(n)) && n.parent && (ts.isVariableDeclaration(n.parent) || ts.isPropertyAssignment(n.parent) || ts.isPropertyDeclaration(n.parent))) {return true;}
  return false;
}

function describe(j: Jsx, sf: ts.SourceFile): { kind: JsxOutlineItem["kind"]; tag: string } {
  if (ts.isJsxFragment(j)) {return { kind: "fragment", tag: "<>" };}
  const name = ts.isJsxElement(j) ? j.openingElement.tagName : j.tagName;
  const text = name.getText(sf);
  if (text === "Fragment" || text === "React.Fragment") {return { kind: "fragment", tag: text };}
  return { kind: /^[A-Z]/.test(text) || text.includes(".") ? "component" : "element", tag: text };
}

/** The construct between `n` and `stop` that makes its elements conditional or repeated, outermost first; undefined when it sits in plain sequence. */
function viaOf(n: ts.Node, stop: ts.Node, sf: ts.SourceFile): string | undefined {
  const parts: string[] = [];
  for (let cur: ts.Node = n; cur.parent && cur !== stop; cur = cur.parent) {
    const p = cur.parent;
    if (ts.isConditionalExpression(p) && cur !== p.condition) {parts.unshift(`${clip(p.condition.getText(sf))} ?`);}
    else if (ts.isBinaryExpression(p) && (p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken || p.operatorToken.kind === ts.SyntaxKind.BarBarToken || p.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) && cur === p.right) {parts.unshift(`${clip(p.left.getText(sf))} ${p.operatorToken.getText(sf)}`);}
    else if ((ts.isArrowFunction(p) || ts.isFunctionExpression(p)) && p.parent && ts.isCallExpression(p.parent) && p.parent.arguments.some((a) => a === p)) {parts.unshift(`${clip(p.parent.expression.getText(sf))}(…)`);}
  }
  return parts.length ? parts.join(" > ") : undefined;
}

/** The JSX nodes inside an expression, not entering JSX (its own children are walked by the caller) nor a function that is a node of its own. */
function jsxIn(expr: ts.Node): Jsx[] {
  const out: Jsx[] = [];
  const visit = (n: ts.Node) => {
    if (isJsx(n)) {out.push(n); return;}
    if (isOwnNode(n)) {return;}
    ts.forEachChild(n, visit);
  };
  visit(expr);
  return out;
}

export function jsxOutlineOf(decl: ts.Node, sf: ts.SourceFile): { items: JsxOutlineItem[]; more?: number } | undefined {
  const fn = functionOf(decl);
  if (!fn?.body) {return undefined;}
  const items: JsxOutlineItem[] = [];
  let total = 0;
  const emit = (j: Jsx, depth: number, via: string | undefined) => {
    total++;
    if (items.length < JSX_OUTLINE_CAP) {
      const at = sf.getLineAndCharacterOfPosition(j.getStart(sf));
      items.push({ ...describe(j, sf), depth, line: at.line + 1, column: at.character + 1, ...(via ? { via } : {}) });
    }
    const kids = ts.isJsxElement(j) || ts.isJsxFragment(j) ? j.children : [];
    for (const c of kids) {
      if (isJsx(c)) {emit(c, depth + 1, undefined);}
      else if (ts.isJsxExpression(c) && c.expression) {
        for (const inner of jsxIn(c.expression)) {emit(inner, depth + 1, viaOf(inner, c, sf));}
      }
    }
  };
  const roots: Array<{ j: Jsx; via?: string }> = [];
  const find = (n: ts.Node) => {
    if (isJsx(n)) {roots.push({ j: n, via: viaOf(n, fn, sf) }); return;}
    if (n !== fn.body && isOwnNode(n)) {return;}
    ts.forEachChild(n, find);
  };
  find(fn.body);
  for (const r of roots) {emit(r.j, 0, r.via);}
  if (!total) {return undefined;}
  return { items, ...(total > items.length ? { more: total - items.length } : {}) };
}
