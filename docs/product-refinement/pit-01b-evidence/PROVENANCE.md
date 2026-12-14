# Provenance of the PIT-01B evidence (added by PIT-02A)

A de-identification script emptied the JSON and JSONL files by opening each for writing before reading it.
Restored files are not original tool output: they were re-typed by a parser from the console text kept in the
session transcript. `stages.jsonl` has no `utc` or `command` fields, and `dap-before-fix.jsonl` holds only the
first three lines that had been printed. Do not treat them as raw measurements.
The hashes (SHA-256, first 16 hex digits, LF line endings) freeze the files as committed in 457f905.

| File | Origin | SHA-256 |
|---|---|---|
| `aggregate-branch.json` | de-identified copy of an original output file | `808eb0499094c708` |
| `aggregate-main.json` | de-identified copy of an original output file | `5d87e25e9b7ede7b` |
| `build-webview.a1.log` | de-identified copy of an original output file | `04ede4ecbeb97db9` |
| `cleanup.json` | **restored from the session transcript** | `6fa9f5fee177eb6d` |
| `compile.a1.log` | de-identified copy of an original output file | `ce42130f7a0cf193` |
| `control-d1-host.a1.log` | de-identified copy of an original output file | `b6e6f5633bc50c02` |
| `control-d2-prefix.a1.log` | de-identified copy of an original output file | `eacd50337423d75e` |
| `d1-after.jsonl` | **restored from the session transcript** | `a6a3bbe309f3b3e1` |
| `d1-before-fix.jsonl` | **restored from the session transcript** | `ca11904530c8e73e` |
| `dap-after.jsonl` | **restored from the session transcript** | `280ecb6c5646b437` |
| `dap-before-fix.jsonl` | **restored from the session transcript** | `c52c444e5b3577a0` |
| `export-probe-webgl.json` | de-identified copy of an original output file | `3c43c83081ab10b9` |
| `export-reactflow.json` | de-identified copy of an original output file | `9800f49bfdc99f76` |
| `export-webgl.json` | de-identified copy of an original output file | `e20a250cdb24c134` |
| `lint-webview.a1.log` | de-identified copy of an original output file | `ece51fd54c7cc83f` |
| `product-d1-prefix-control.json` | de-identified copy of an original output file | `4679ed865030759e` |
| `product-reactflow.json` | de-identified copy of an original output file | `7bfba8330758d112` |
| `product-reactflow.png` | screenshot, original bytes | `7eb5129869f413ab` |
| `product-webgl.json` | de-identified copy of an original output file | `4679ed865030759e` |
| `product-webgl.png` | screenshot, original bytes | `da386757bae5d3b2` |
| `stages.jsonl` | **restored from the session transcript** | `323fb0bd9865276f` |
| `unit-prl.a1.log` | de-identified copy of an original output file | `98aa2126371a1118` |
| `unit-prn-prv.a1.log` | de-identified copy of an original output file | `9ed4573ec3b67825` |
| `unit-prv-analyzer.a1.log` | de-identified copy of an original output file | `15b3a11168d9ce33` |
| `unit-webview-scripts.a1.log` | de-identified copy of an original output file | `b965bf40dbe68ba3` |
| `vscode-d1.a1.log` | de-identified copy of an original output file | `53d4aa033ae4a67a` |
| `vscode-dap-existing.a1.log` | de-identified copy of an original output file | `59776884bf0c0f36` |
| `vscode-dap-pit.a1.log` | de-identified copy of an original output file | `370d5608600d247f` |
| `vscode-dap-pit.a2.log` | de-identified copy of an original output file | `f4f271cf4c360b9e` |
| `vscode-dap-pit.a3.log` | de-identified copy of an original output file | `fcf0e3ec1b2e6a36` |
| `vscode-unit.a1.log` | de-identified copy of an original output file | `9d51bdfa870fe1e3` |
