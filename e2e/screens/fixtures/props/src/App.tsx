import { Card } from "./Card";
import { Toolbar } from "./Toolbar";
import { Badge } from "./Badge";

const items = ["a", "b", "c"];
function handleSelect() {
  return items.length;
}
function save() {
  return handleSelect();
}

export function App() {
  const extra = { tone: "calm" };
  return (
    <main>
      <Toolbar onSave={save} extra={extra} />
      <Card title="Overview" count={items.length} onSelect={handleSelect} disabled variant="primary">
        <Badge label="live" />
      </Card>
      <Card title="Details" count={2} onSelect={handleSelect} />
    </main>
  );
}
