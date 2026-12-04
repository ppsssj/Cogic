# Proposed merge plan — review only

No merge is authorized by this document. The PRs form a stack; do not cherry-pick or independently merge an ancestor twice. One reviewable strategy is to merge #88 into main, then retarget its next child to the updated main and review its reduced diff, continuing #89 → #90 → #91 → #92 → #94 → #95 → #96 → #97 → #100 → #102 → #103 → P18-G. Confirm each resulting base, merge strategy, ancestry and diff before merging; simply merging each child into its original feature-branch base after that base was merged would not by itself place the child's changes on main. A separately approved consolidation is another option. #93, #98, #99, #101, #104 and #105 are excluded from this product merge; do not merge them as part of P18-G.

Future handoff only: analyzer occurrence retention and value-read coverage should preserve P14 contracts; #101 Architecture Health needs rebase/reconciliation with the latest GraphPayload and projection before fan-in/fan-out, cycles and instability are integrated; P20 should reuse existing Trace/Runtime Debug boundaries; #105's color/white animated SVGs and the existing P21 backlog are separate brand/loading-animation work. None is implemented by this branch.

## Closure gate

Keep #106 draft and do not merge while transient revision/interaction and lifecycle/resource verification remain incomplete and the prior intermittent Trace state is unexplained. On a future approved merge, verify each stacked PR base and reduced diff in the order above; exclude #93, #98, #99, #101, #104 and #105. User review and approval remain necessary.
