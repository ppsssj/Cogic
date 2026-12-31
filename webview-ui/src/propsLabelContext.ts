import { createContext } from "react";

/**
 * Whether this React Flow canvas draws the JSX props labels on its relation edges (Q3 unit 3). Decided per canvas by
 * SemanticZoomReporter from the shared readability rule (propsLabelVisible) and provided around the live canvas only.
 * The default is off: the temporary canvas that draws the exports has no provider, so exports never carry the labels.
 * A context (not a module variable) so that several canvases, and a switch between renderers, cannot see each other's state.
 */
export const PropsLabelsContext = createContext(false);
