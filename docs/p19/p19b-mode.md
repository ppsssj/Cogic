# Architecture Health mode

The mode reads the current unfiltered GraphPayload and the workspace root. It does not request analysis, modify the graph, move the camera, change selection, or change Focus. Display filters, search, collapsed groups and Focus do not change the measured dependency graph. Trace or an active runtime debug session pauses the mode; leaving the mode remains available.

The input is the current active/root graph and its chosen depth, not a project-wide scan. A file node marks an analyzed file; an external node or file-value-use target without a file node is referenced-only. Missing files and folder coverage are not zero-dependency claims. All, value and type uses follow the P19-A2 contract; no import graph is implied. Symbol instability is unavailable.

`buildArchitectureView` uses the shared metrics engine once per graph/root/level/policy change, and returns the report and an original-node-ID to metric-unit map. Resolved external stand-ins map to their analyzed node's unit. It does not use visual representatives: collapsed nodes and semantic levels may represent several metric units. Metric choice, hover, selection, pan and zoom do not recalculate the report. Graph replacement discards the old view; analysis in progress displays no stale result.
