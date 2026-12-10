import "./CogicLoader.css";

/** P25: the Cogic brand loader (assets/cogic-loader*.svg, 2.4 s cycle) used wherever the product waits. Decorative: the
 *  surrounding text or button label carries the accessible status. Reduced motion shows the static logo. */
export type CogicLoaderSize = "sm" | "md" | "lg";
export function CogicLoader({ size = "md", className }: { size?: CogicLoaderSize; className?: string }) {
  return <span className={["cogicLoader", `cogicLoader--${size}`, className].filter(Boolean).join(" ")} aria-hidden="true" data-cogic-loader={size} />;
}
