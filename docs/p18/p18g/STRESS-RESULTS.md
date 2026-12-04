# Large graphs and resource stability

P18-E used demo, Hono, TanStack Query, Vite, TypeORM and synthetic-650 among its recorded accuracy/performance cases; see its benchmark results. F1's product synthetic-650 transition rebuild p95 was 26.0/26.5 ms, above the 10ms research target. The target miss is a performance limitation, not by itself evidence of a new stability regression.

P18-C1 recorded a 10-round-trip mixed scenario and one live renderer after switches on its then-current build; its memory readings were not forced-GC and are not a proof of leak freedom. F1 recorded 30 transitions and an offline forced-GC index measurement; neither establishes long mixed-operation retained memory, cancelled async work and listener cleanup, nor dispose/reopen behavior for this integration candidate. No new P18-G stress run has completed. Report GC/GPU measurement limits and do not claim no leaks.
