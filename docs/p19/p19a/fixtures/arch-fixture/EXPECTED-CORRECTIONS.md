# Corrections to EXPECTED.json (recorded after the first run; EXPECTED.json itself is left as written)

| check | EXPECTED.json said | the module produced | which is right | why |
|---|---|---|---|---|
| file units | `src/lib/index.ts` (the barrel) is **not** a unit, "it only re-exports" | it **is** a unit, isolated: fan 0 / 0, instability null | **the module** | The analyzer emits a module node `file:<path>:0` for every analysed file. METRIC-DEFINITIONS.md §1 (fixed before the run) makes file nodes units. The hand-written expectation assumed the analyzer emits no node for a file without declarations; that assumption was wrong. |

**Result:** F1 = 14 / 15 checks matched as written. The single mismatch is an error in the expectation, not in the
module.

Every other value (edges, fan, relation counts, internal relations, external dependencies, instability, SCCs at File
/ Folder / Symbol level, self-loops, the dataflow policy) matched the hand-written values exactly.

**Interpretation note.** A barrel shows up as an isolated unit. Cogic's relations go to the declaring file, not
through the barrel. Architecturally the barrel does carry imports; the import oracle in VALIDATION-RESULTS.md accounts
for this with its re-export closure.
