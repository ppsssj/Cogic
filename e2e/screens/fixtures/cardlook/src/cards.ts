// Plain function cards of three name lengths (no diagnostics, no classes): measuring where the name, the caption and the icon sit inside a card.
export function a() { return 1; }
export function mediumNamedFunction() { return a(); }
export function anExtremelyLongFunctionNameThatCannotBeEnlargedInsideItsCardAtAnyZoomLevel() { return mediumNamedFunction(); }
export function main() { return [a(), mediumNamedFunction(), anExtremelyLongFunctionNameThatCannotBeEnlargedInsideItsCardAtAnyZoomLevel()]; }
