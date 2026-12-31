export function Card({ title, tone }: { title: string; tone?: string }) {
  return <section data-tone={tone}>{title}</section>;
}
