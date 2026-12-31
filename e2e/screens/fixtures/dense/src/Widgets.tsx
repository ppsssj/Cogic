import { formatValue, track } from "./util";

export function Tooltip({ text, side }: { text: string; side?: string }) { return <i data-side={side}>{text}</i>; }
export function Tag({ label, tone, small }: { label: string; tone: string; small?: boolean }) { return <b data-tone={tone} data-small={small}>{label}</b>; }
export function Cell({ value, unit, onPick }: { value: number; unit: string; onPick: () => number }) {
  return (
    <td onClick={onPick}>
      {formatValue(value, unit)}
      <Tooltip text="cell" side="top" />
    </td>
  );
}
export function Row({ index, values, active }: { index: number; values: number[]; active: boolean }) {
  const pick = () => track("row", index);
  return (
    <tr data-active={active}>
      <Cell value={values[0]} unit="ms" onPick={pick} />
      <Cell value={values[1]} unit="kb" onPick={pick} />
      <Tag label={`#${index}`} tone="muted" small />
    </tr>
  );
}
export function Table({ rows, striped, dense }: { rows: number[][]; striped: boolean; dense: boolean }) {
  return (
    <table data-striped={striped} data-dense={dense}>
      <Row index={0} values={rows[0]} active />
      <Row index={1} values={rows[1]} active={false} />
    </table>
  );
}
export function Chart({ series, kind, height }: { series: number[]; kind: string; height: number }) {
  return (
    <figure data-kind={kind} data-height={height}>
      {formatValue(series.length, "pts")}
      <Tooltip text="chart" />
    </figure>
  );
}
export function Stat({ title, value, trend, unit }: { title: string; value: number; trend: number; unit: string }) {
  return (
    <div>
      <h4>{title}</h4>
      {formatValue(value, unit)}
      <Tag label={trend > 0 ? "up" : "down"} tone={trend > 0 ? "good" : "bad"} />
      <Tooltip text={title} side="left" />
    </div>
  );
}
export function Panel({ name, stats, rows, series }: { name: string; stats: number[]; rows: number[][]; series: number[] }) {
  return (
    <section>
      <Stat title={name} value={stats[0]} trend={stats[1]} unit="ms" />
      <Chart series={series} kind="line" height={120} />
      <Table rows={rows} striped dense={false} />
    </section>
  );
}
