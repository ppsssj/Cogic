# Benchmark results and measurement limits

P18-F1 product Webview on the same machine previously measured 650-node rebuild p95 26.0/26.5 ms and gap p95 41.6/33.5 ms (`../p18f/raw/out-f1-product-650.json`); this is historical S0 context. Endpoint snapshots were captured on the current product Webview in F2. S1 is an offline geometry prototype that failed its preregistered gate, so no S1/S2/S3 Webview performance comparison or candidate VSIX was produced.

Consequently preparation, correspondence construction, GPU buffer upload and shader compilation, CPU submission, actual GPU execution, candidate frame gap/input response, candidate CPU/GPU memory, cancel/restart and restoration costs are **not measured**. Timer query extension availability does not make any of those values measured. No speedup, 10ms target pass, or user-visible improvement is claimed. A fresh paired S0/S1 benchmark and independent holdout were not run after the geometry stop.
