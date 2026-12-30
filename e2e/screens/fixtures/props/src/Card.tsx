export function Card({ title, count, onSelect, disabled, variant, children }: { title: string; count: number; onSelect?: () => void; disabled?: boolean; variant?: string; children?: unknown }) {
  return (
    <section onClick={onSelect} data-variant={variant} aria-disabled={disabled}>
      <h2>{title}</h2>
      <p>{count}</p>
      {children as never}
    </section>
  );
}
