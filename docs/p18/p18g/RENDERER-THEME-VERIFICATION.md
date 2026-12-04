# Renderer and theme verification

P18-E/F1 checked a set of WebGL interactions and React Flow DOM E2E under the compatibility renderer. WebGL supports overlap ambiguity, hover outline and keyboard edge activation; React Flow has its own interaction path, tooltip and detail but does not claim all WebGL-only features. Existing P18-C1 check 43 exercised renderer switching and fallback on its then-current build; it did not establish P18-E selection persistence during the switch.

P18-E's dark-theme review screenshots exist. Its report expressly says light theme and fallback with an active relation selection were not verified. Neither has been newly verified in P18-G at this checkpoint. Renderer switch/recovery, context loss, initialization failure and cleanup with selection/focus and pending refinement remain open. Screens copied from the earlier review must be labelled historical, not P18-G proof.
