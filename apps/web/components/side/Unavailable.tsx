// TODO(copy): not in copy.md
export const pendingCopy = { unavailable: "Not available yet", missing: "—" };

export function Unavailable({
  label = pendingCopy.unavailable,
}: {
  label?: string;
}) {
  return (
    <>
      <span aria-hidden="true">{pendingCopy.missing}</span>
      <span className="sr-only">{label}</span>
    </>
  );
}
