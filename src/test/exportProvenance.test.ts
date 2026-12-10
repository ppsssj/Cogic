import * as assert from "assert";
import { buildSourceLink, parseRemote, sourceStateFor, type FileFacts, type RepoFacts } from "../shared/exportProvenance";

suite("P24-B5 provenance rules", () => {
  const repo: RepoFacts = { rootPath: "/r", headCommit: "abc1234", hasRemote: true, containedInUpstream: true, remoteUrl: "https://github.com/o/r.git", trackingSince: 1 };
  const file: FileFacts = { repoRelative: "src/a.ts", repoIndex: 0, tracked: true, dirty: false, unsavedBuffer: false };
  test("parse remotes; credentials and tokens never survive", () => {
    assert.deepStrictEqual(parseRemote("https://user:tok@github.com/o/r.git?x=1"), { host: "github.com", owner: "o", repo: "r", webBase: "https://github.com/o/r" });
    assert.deepStrictEqual(parseRemote("git@github.com:o/r.git"), { host: "github.com", owner: "o", repo: "r", webBase: "https://github.com/o/r" });
    assert.deepStrictEqual(parseRemote("ssh://git@gitlab.com/o/r.git"), { host: "gitlab.com", webBase: null });
    assert.strictEqual(parseRemote("not a url"), null);
    assert.strictEqual((parseRemote("https://github.com/o/r/x/y") as { webBase: string | null }).webBase, null);
    assert.ok(!JSON.stringify(parseRemote("https://user:tok@github.com/o/r.git")).includes("tok"));
  });
  test("states", () => {
    assert.strictEqual(sourceStateFor(repo, file, 10).state, "verified");
    assert.strictEqual(sourceStateFor(undefined, file, 10).state, "unavailable");
    assert.strictEqual(sourceStateFor(repo, { ...file, repoRelative: undefined }, 10).state, "unavailable");
    assert.strictEqual(sourceStateFor(repo, { ...file, dirty: true }, 10).state, "modified");
    assert.strictEqual(sourceStateFor(repo, { ...file, tracked: false }, 10).state, "modified");
    assert.strictEqual(sourceStateFor(repo, { ...file, unsavedBuffer: true }, 10).state, "modified");
    // P24-B9: what happened before the host was watching, or a revert after the analysis, is never reported as a match
    assert.strictEqual(sourceStateFor({ ...repo, trackingSince: undefined }, file, 10).state, "unverified");
    assert.strictEqual(sourceStateFor({ ...repo, trackingSince: 50 }, file, 10).state, "unverified");
    assert.strictEqual(sourceStateFor(repo, { ...file, cleanedAt: 12 }, 10).state, "modified");
    assert.strictEqual(sourceStateFor(repo, { ...file, cleanedAt: 4 }, 10).state, "verified");
    assert.strictEqual(sourceStateFor(repo, { ...file, trackedUnknown: true, tracked: false }, 10).state, "unverified");
    assert.strictEqual(sourceStateFor({ ...repo, headChangedAt: 20 }, file, 10).state, "modified");
    assert.strictEqual(sourceStateFor({ ...repo, headChangedAt: 5 }, file, 10).state, "verified");
    assert.strictEqual(sourceStateFor({ ...repo, containedInUpstream: false }, file, 10).state, "local-only");
    assert.strictEqual(sourceStateFor({ ...repo, hasRemote: false }, file, 10).state, "local-only");
    assert.strictEqual(sourceStateFor({ ...repo, containedInUpstream: undefined }, file, 10).state, "unverified");
    assert.strictEqual(sourceStateFor({ ...repo, headCommit: undefined }, file, 10).state, "unavailable");
  });
  test("links only when the source matches the commit", () => {
    const remote = parseRemote(repo.remoteUrl)!;
    assert.strictEqual(buildSourceLink(remote, "abc1234", "src/a b.ts", { startLine: 3, endLine: 5 }, "verified").url, "https://github.com/o/r/blob/abc1234/src/a%20b.ts#L3-L5");
    assert.strictEqual(buildSourceLink(remote, "abc1234", "src/a.ts", { startLine: 3, endLine: 3 }, "local-only").url, "https://github.com/o/r/blob/abc1234/src/a.ts#L3");
    assert.strictEqual(buildSourceLink(remote, "abc1234", "src/a.ts", undefined, "modified").url, null);
    assert.strictEqual(buildSourceLink(null, "abc1234", "src/a.ts", undefined, "verified").url, null);
    assert.strictEqual(buildSourceLink(parseRemote("ssh://git@gitlab.com/o/r.git"), "abc1234", "a.ts", undefined, "verified").url, null);
    assert.strictEqual(buildSourceLink(remote, "not-a-sha", "a.ts", undefined, "verified").url, null);
  });
});
