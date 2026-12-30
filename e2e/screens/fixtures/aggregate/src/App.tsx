import { Badge } from "./Badge";
import { Footer, Header } from "./Page";

export function App() {
  return (
    <main>
      <Header />
      <Footer />
      <Badge label="live" />
    </main>
  );
}
