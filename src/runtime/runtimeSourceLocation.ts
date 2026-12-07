import * as ts from "typescript";
import type { GraphNode } from "../shared/protocol";

export type RuntimeSourceLocation = {
  line: number;
  column: number;
  sourceStartLine: number;
  sourceStartColumn: number;
};

function scriptKind(filePath: string): ts.ScriptKind {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".tsx")) {return ts.ScriptKind.TSX;}
  if (lower.endsWith(".jsx")) {return ts.ScriptKind.JSX;}
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {return ts.ScriptKind.JS;}
  return ts.ScriptKind.TS;
}

function isNonExecutingDeclaration(statement: ts.Statement) {
  return ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) ||
    ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement) ||
    ts.isEmptyStatement(statement);
}

/** Finds an executable location only when the stored GraphNode range still identifies its declaration. */
export function resolveRuntimeSourceLocation(node: GraphNode, fileText: string): RuntimeSourceLocation | null {
  if (node.kind !== "function" && node.kind !== "method") {return null;}
  const sourceFile = ts.createSourceFile(node.file, fileText, ts.ScriptTarget.Latest, true, scriptKind(node.file));
  let declaration: ts.FunctionLikeDeclaration | undefined;
  if (node.range.start.line < 0 || node.range.end.line < node.range.start.line ||
      node.range.end.line >= sourceFile.getLineStarts().length) {return null;}
  let startOffset: number;
  let declarationEndOffset: number;
  try {
    startOffset = sourceFile.getPositionOfLineAndCharacter(node.range.start.line, node.range.start.character);
    declarationEndOffset = sourceFile.getPositionOfLineAndCharacter(node.range.end.line, node.range.end.character);
  } catch {
    return null;
  }

  const visit = (candidate: ts.Node) => {
    if (ts.isFunctionLike(candidate)) {
      const functionLike = candidate as ts.FunctionLikeDeclaration;
      if (functionLike.getStart(sourceFile) === startOffset && functionLike.body) {
        declaration = functionLike;
      }
    }
    ts.forEachChild(candidate, visit);
  };
  visit(sourceFile);
  if (!declaration?.body) {return null;}

  const body = declaration.body;
  let executable: ts.Node | undefined;
  if (ts.isBlock(body)) {
    executable = body.statements.find((statement) => !isNonExecutingDeclaration(statement));
  } else {
    executable = body;
  }
  if (!executable) {return null;}

  const start = sourceFile.getLineAndCharacterOfPosition(executable.getStart(sourceFile));
  const execOffset = executable.getStart(sourceFile);
  if (execOffset < startOffset || execOffset >= declarationEndOffset) {return null;}
  return {
    line: start.line,
    column: start.character,
    sourceStartLine: node.range.start.line,
    sourceStartColumn: node.range.start.character,
  };
}
