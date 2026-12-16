import { copy } from "../../lib/copy";

export function Unavailable({ label = copy.unavailable }: { label?: string }) {
  return (
    <>
      <span aria-hidden="true">{copy.missing}</span>
      <span className="sr-only">{label}</span>
    </>
  );
}
