import * as ts from "typescript";
import type { DecoratorInfo } from "../shared/protocol";

/** Q5: the decorators written on a class or method declaration, as written (syntax only; what a decorator does at run time is not stated). */
const clip = (t: string, max: number) => {
  const x = t.replace(/\s+/g, " ").trim();
  return x.length <= max ? x : `${x.slice(0, max - 1)}…`;
};

export const DECORATOR_CAP = 8;
export const DECORATOR_ARG_CAP = 4;

export function decoratorsOf(decl: ts.Node, sf: ts.SourceFile): DecoratorInfo[] | undefined {
  if (!ts.canHaveDecorators(decl)) {return undefined;}
  const list = ts.getDecorators(decl);
  if (!list?.length) {return undefined;}
  return list.slice(0, DECORATOR_CAP).map((d): DecoratorInfo => {
    const e = d.expression;
    const at = sf.getLineAndCharacterOfPosition(e.getStart(sf));
    const pos = { line: at.line + 1, column: at.character + 1 };
    if (ts.isCallExpression(e)) {
      const args = e.arguments.slice(0, DECORATOR_ARG_CAP).map((a) => clip(a.getText(sf), 60));
      return { name: clip(e.expression.getText(sf), 80), call: true, args, ...(e.arguments.length > args.length ? { moreArgs: e.arguments.length - args.length } : {}), ...pos };
    }
    return { name: clip(e.getText(sf), 80), call: false, args: [], ...pos };
  });
}
