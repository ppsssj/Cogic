import { Content } from "./Content";
import { Tag, Tooltip } from "./Widgets";

export function Header({ user, theme }: { user: string; theme: string }) { return <header data-theme={theme}>{user}<Tag label="beta" tone="info" /></header>; }
export function Sidebar({ items, collapsed }: { items: string[]; collapsed: boolean }) { return <nav data-collapsed={collapsed}>{items.join(",")}<Tooltip text="nav" side="right" /></nav>; }
export function Footer({ version, build }: { version: string; build: number }) { return <footer>{version}.{build}</footer>; }
export function Layout({ user, theme, onOpen }: { user: string; theme: string; onOpen: () => number }) {
  return (
    <div>
      <Header user={user} theme={theme} />
      <Sidebar items={["a", "b"]} collapsed={false} />
      <Content user={user} onOpen={onOpen} />
      <Footer version="1.0" build={7} />
    </div>
  );
}
