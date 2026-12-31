import { Layout } from "./Layout";
import { track } from "./util";

export function App() {
  const open = () => track("open", 1);
  return <Layout user="demo" theme="dark" onOpen={open} />;
}
