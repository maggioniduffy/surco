import { statusHeadline } from "../../lib/copy";
import { Unavailable } from "./Unavailable";

// TODO(copy): not in copy.md
const pendingCopy = {
  empty: "Field status unavailable",
  loading: "Loading field status",
};

export type StatusHeadlineProps =
  | { z: number; seasons: number; driestSector?: string }
  | { state: "empty" | "loading" };

export function StatusHeadlineView(props: StatusHeadlineProps) {
  const status =
    "state" in props
      ? {
          headline: <Unavailable label={pendingCopy[props.state]} />,
          paragraph: null,
          color: "ink",
        }
      : statusHeadline(props.z, props.seasons, props.driestSector);
  return (
    <section
      className="flex flex-col gap-inner"
      aria-busy={"state" in props && props.state === "loading"}
    >
      <h1
        className={`font-stretch-headline text-headline-mobile sm:text-headline ${status.color === "dry-text" ? "text-dry-text" : "text-ink"}`}
      >
        {status.headline}
      </h1>
      {status.paragraph && (
        <p className="max-w-body text-body text-ink-2">{status.paragraph}</p>
      )}
    </section>
  );
}

export function StatusHeadline(_props: { fieldId: string | null }) {
  return <StatusHeadlineView state="empty" />;
}
