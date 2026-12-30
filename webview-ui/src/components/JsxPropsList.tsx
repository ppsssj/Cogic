import type { JsxSite } from "../../../src/shared/protocol";

function baseNameOf(file: string) {
  return file.replace(/\\/g, "/").split("/").pop() ?? file;
}

/**
 * Props as written at each JSX use site (analysis metadata of a JSX calls edge; not positional arguments).
 * These are the expressions in the source, not the final props object: a spread can override them.
 * Shared by the Relations list of a node (Inspector) and the aggregated-relations panel (AggregatePanel).
 */
export function JsxPropsList({ sites }: { sites: JsxSite[] }) {
  return (
    <div className="jsxProps" data-testid="jsx-props">
      {sites.map((site) => (
        <div key={`${site.file}:${site.line}:${site.column}`} className="jsxPropsSite">
          <div className="mono" style={{ fontSize: 11, opacity: 0.8 }}>
            {`JSX props as written · ${baseNameOf(site.file)}:${site.line}`}
            {site.propsParameter ? ` · received by ${site.propsParameter}` : ""}
          </div>
          {site.props.length === 0 && site.spreads.length === 0 && !site.children ? (
            <div className="mutedText">No props.</div>
          ) : null}
          {site.props.length > 0 && site.spreads.length > 0 ? (
            <div className="mutedText">
              A spread at this site can override written props of the same name; the values below are the
              written expressions, not necessarily the values the component receives.
            </div>
          ) : null}
          {site.props.map((prop) => (
            <div key={prop.name} className="mono jsxProp" style={{ fontSize: 11 }}>
              <b>{prop.name}</b>
              {prop.valueText !== undefined ? ` = ${prop.valueText}` : ""}
              <span style={{ opacity: 0.65 }}>{` (${prop.valueKind})`}</span>
              {prop.delivered === "no"
                ? " · not passed to the component (React key)"
                : prop.delivered === "react-version-dependent"
                  ? " · passed as a prop only in React 19+ function components"
                  : prop.receivedAs
                    ? ` · read as ${prop.receivedAs}`
                    : " · not read by the props parameter"}
            </div>
          ))}
          {site.spreads.map((spread, i) => (
            <div key={`spread-${i}`} className="mono jsxProp" style={{ fontSize: 11 }}>
              <b>{`{...${spread.expression}}`}</b>
              {spread.names ? ` → ${spread.names.join(", ")}` : <span style={{ opacity: 0.65 }}> · properties not known statically</span>}
            </div>
          ))}
          {site.children ? (
            <div className="mono jsxProp" style={{ fontSize: 11 }}>
              <b>children</b>
              <span style={{ opacity: 0.65 }}>{` (${site.children.count} item${site.children.count === 1 ? "" : "s"})`}</span>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
