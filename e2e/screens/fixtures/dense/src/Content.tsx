import { Panel } from "./Widgets";
import { track } from "./util";

const data = { stats: [1, 2], rows: [[1, 2], [3, 4]], series: [1, 2, 3] };
export function Content({ user, onOpen }: { user: string; onOpen: () => number }) {
  return (
    <div onClick={onOpen} data-user={user}>
      <Panel name="Latency" stats={data.stats} rows={data.rows} series={data.series} />
      <Panel name="Errors" stats={data.stats} rows={data.rows} series={data.series} />
      <Panel name="Traffic" stats={[track("t", 1), 3]} rows={data.rows} series={data.series} />
    </div>
  );
}
