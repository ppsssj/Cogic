import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("./fixture", import.meta.url)).replaceAll("\\", "/");
const client = `${root}/src/client/navigator.ts`;
const service = `${root}/src/service/service.ts`;
export const fixtures = { client, service, depth: 2, search: "Navigator.inspect" };

function node(id, kind, name, file, declaration, parentId) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  let line = 0;
  let character = 0;
  if (declaration) {
    line = lines.findIndex(row => row.includes(declaration));
    if (line < 0) throw new Error(`Missing fixed declaration: ${name}`);
    character = lines[line].indexOf(declaration);
  }
  return {
    id, kind, name, file, ...(parentId && { parentId }),
    range: { start: { line, character }, end: { line, character: lines[line].length } },
  };
}

export function graphFixture() {
  // Deliberate fixed model. The source workspace is a separate analyzer input, whose
  // full set, positions and analyzer-generated IDs must be captured independently.
  return {
    nodes: [
      node("file-client", "file", "navigator.ts", client),
      node("file-service", "file", "service.ts", service),
      node("navigator", "class", "Navigator", client, "class Navigator"),
      node("inspect", "method", "Navigator.inspect", client, "inspect(", "navigator"),
      node("follow", "function", "follow", client, "function follow("),
      node("choose-service", "function", "chooseService", client, "function chooseService("),
      node("service", "class", "Service", service, "class Service"),
      node("measure", "function", "measure", service, "function measure("),
    ],
    edges: [
      { id: "call-inspect", kind: "calls", source: "inspect", target: "measure" },
      { id: "call-follow", kind: "calls", source: "follow", target: "measure" },
      { id: "ref-type", kind: "references", source: "inspect", target: "service", referenceContexts: ["type"] },
      { id: "ref-value", kind: "references", source: "choose-service", target: "service", referenceContexts: ["type", "value"] },
    ],
  };
}

export const originalMembers = {
  calls: ["call-follow", "call-inspect"],
  references: ["ref-type", "ref-value"],
};
