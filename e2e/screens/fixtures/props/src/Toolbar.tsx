import { Button } from "./Button";
import { Badge } from "./Badge";

export function Toolbar({ onSave, extra }: { onSave: () => void; extra: { tone: string } }) {
  return (
    <nav>
      <Button label="Save" onClick={onSave} />
      <Button label="Reset" {...extra} />
      <Badge label="beta" />
    </nav>
  );
}
