import * as fs from "fs";
import * as ts from "typescript";

/**
 * What one analysis asked the disk, and what the disk answered. A cached analysis result is still valid only while
 * every answer is the same. File watchers cannot promise that: deleting a package folder reports no file, and
 * VS Code excludes parts of node_modules from watching.
 */
export type DependencyStamp = ReadonlyArray<readonly [kind: "file" | "directory" | "listing", path: string, state: string]>;

const ABSENT = "-";

function fileState(filePath: string) {
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile() ? `${stat.mtimeMs}:${stat.size}` : ABSENT;
  } catch {
    return ABSENT;
  }
}

function directoryState(directory: string) {
  try {
    return fs.statSync(directory).isDirectory() ? "d" : ABSENT;
  } catch {
    return ABSENT;
  }
}

function listingState(directory: string) {
  try {
    return ts.sys.getDirectories(directory).slice().sort().join("\n");
  } catch {
    return ABSENT;
  }
}

const STATE = { file: fileState, directory: directoryState, listing: listingState };

export class DependencyRecorder {
  private readonly seen = new Map<string, readonly ["file" | "directory" | "listing", string, string]>();

  /** Records the answer as it is now; the first answer of an analysis is the one its result was built from. */
  note(kind: "file" | "directory" | "listing", filePath: string) {
    const key = `${kind}|${filePath}`;
    if (!this.seen.has(key)) {this.seen.set(key, [kind, filePath, STATE[kind](filePath)]);}
  }

  /** `host` with every disk question of module and type resolution recorded. */
  wrap<T extends ts.ModuleResolutionHost & { getDirectories?: (directory: string) => string[] }>(host: T): T {
    const { fileExists, readFile, directoryExists, getDirectories } = host;
    return {
      ...host,
      fileExists: (fileName: string) => { this.note("file", fileName); return fileExists.call(host, fileName); },
      readFile: (fileName: string) => { this.note("file", fileName); return readFile.call(host, fileName); },
      ...(directoryExists ? {
        directoryExists: (directory: string) => { this.note("directory", directory); return directoryExists.call(host, directory); },
      } : null),
      ...(getDirectories ? {
        getDirectories: (directory: string) => { this.note("listing", directory); return getDirectories.call(host, directory); },
      } : null),
    };
  }

  snapshot(): DependencyStamp {
    return [...this.seen.values()];
  }
}

/** The first recorded path whose answer differs now, or undefined when the stamp still holds. */
export function changedDependency(stamp: DependencyStamp) {
  return stamp.find(([kind, filePath, state]) => STATE[kind](filePath) !== state)?.[1];
}
