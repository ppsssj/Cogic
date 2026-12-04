import { Button } from "./Button";
import { format } from "./format";

export function App() {
  const title = format("x");
  return (
    <div>
      <Button label={title} />
      <span>{title}</span>
      <Button label="second" />
    </div>
  );
}
