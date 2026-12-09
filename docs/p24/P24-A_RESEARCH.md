# P24-A Research → Export requirements (§3)

## Verification of sources
Metadata checked against Crossref / arXiv / the paper PDFs. "Read" = I extracted and read the text myself; "abstract only" = only the abstract or database record was read. No paper is claimed beyond what is stated.

| # | Reference | Verified metadata | Access |
|---|---|---|---|
| 1 | Sillito, Murphy, De Volder. *Asking and Answering Questions during a Programming Change Task* | IEEE TSE 34(4):434–451, 2008, DOI 10.1109/TSE.2008.26 | search-result summaries only; full text **not read** |
| 2 | Ko, Myers, Coblenz, Aung. *An Exploratory Study of How Developers Seek, Relate, and Collect Relevant Information during Software Maintenance Tasks* | IEEE TSE 32(12):971–987, 2006, DOI 10.1109/TSE.2006.116 | abstract and introduction **read** |
| 3 | Robillard, Murphy. *Concern Graphs: Finding and Describing Concerns Using Structural Program Dependencies* | ICSE 2002 (Orlando), Crossref DOI 10.1109/ICSE.2002.1007986 (ACM: 10.1145/581339.581390) | abstract and introduction **read** |
| 4 | Cherubini, Venolia, DeLine, Ko. *Let's Go to the Whiteboard: How and Why Software Developers Use Drawings* | CHI 2007, pp. 557–566, DOI 10.1145/1240624.1240714 | abstract/introduction **read**; body only grepped |
| 5 | Baltes, Schmitz, Diehl. *Linking Sketches and Diagrams to Source Code Artifacts* | FSE 2014 (research demo, pp. 743–746), DOI 10.1145/2635868.2661672; arXiv 1706.09700 | abstract only |
| 6 | Hayatpur, Xia, Wigdor. *CrossCode: Multi-level Visualization of Program Execution* | CHI 2023, DOI 10.1145/3544548.3581390; arXiv 2304.03445 | abstract only |
| 7 | Yan, Tao, Chilton, Head. *Answering Developer Questions with Annotated Agent-Discovered Program Traces* | UIST '25 (Busan), 2025, DOI 10.1145/3746059.3747652 | Crossref record only; **content not read** |

Not accessed: full texts of 1, 5, 6, 7. Statements about them are limited to the metadata above and, for 5 and 6, their abstracts. The abstract of 3 was read from the author-hosted PDF.

## (1) Observed needs (reported by the sources)
- O1 (2) Developers spent on average 35 % of time on navigation mechanics; they *collected* relevant code in transient IDE state and **lost track of it** and had to re-find it.
- O2 (4) Drawings are largely **ephemeral**; diagrams documenting design decisions were externalized in temporary drawings and **subsequently lost**; cost of converting to an electronic form was a cause.
- O3 (3) Concerns are scattered across files; a representation of structural relationships that maps **back to source code** helps document a concern for change.
- O4 (5) Archived sketches become **detached from the code** they document (abstract).
- O5 (6) Program execution visualizations at one fixed level of abstraction are limiting; multi-level views kept users oriented (abstract; evaluation specifics not read).
- O6 (1) Developers ask many distinct kinds of questions during change tasks (44 question types per abstract-level summaries); full detail not read.
- O7 (7) Annotated traces as answers to developer questions: title and venue only.

## (2) Derived Export requirements (our inference, not source claims)
- R1 A saved artifact should **preserve the state the user was looking at** (level, expansion, focus) since losing context is the observed failure (O1, O2).
- R2 The artifact should keep **links back to source** with enough version information to remain correct later (O3, O4).
- R3 A shareable artifact should be **self-explaining**: scope, legend, limitations, provenance (O2, O4).
- R4 Multi-level state (Cogic Semantic Zoom) should be exported *as shown*, plus a note of the level (O5).
- R5 Runtime content must be labelled as observation snapshots, not complete traces (Cogic's own constraint; O7 is not used to justify any claim).

## (3) What Cogic can provide now
Node/edge ids and ranges (`GraphNode.range`), static call paths (representative, capped), Compare classification, Runtime observations (stack adjacency), Architecture Health metrics, Semantic Zoom level state. Source links need git data that is **not collected today** (see ARCHITECTURE §Provenance).

## (4) Unvalidated hypotheses (no empirical claim made)
- H1 A state-faithful export reduces re-finding effort when shared. **Untested.**
- H2 A standalone HTML report with source links is reused more than an image. **Untested.**
- H3 Level/limitation labels reduce misreading of Static/Runtime content. **Untested.**
Validation would need a user study; P24 does not run one and does not claim improved code understanding.
