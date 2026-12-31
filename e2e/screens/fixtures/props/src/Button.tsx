export function Button(props: { label: string; onClick?: () => void; tone?: string }) {
  return <button onClick={props.onClick} data-tone={props.tone}>{props.label}</button>;
}
