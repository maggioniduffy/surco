import { notFound } from "next/navigation";
import { PillButton } from "../../components/ui/PillButton";
import { MetricSample } from "./MetricSample";

export default function Primitives() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto grid max-w-page gap-block px-page-padding-mobile py-block sm:px-page-padding">
      <header className="grid gap-inner">
        <p className="text-wordmark">Surco</p>
        <h1 className="text-headline-mobile sm:text-headline font-stretch-headline">
          Instrument Sans
        </h1>
        <p className="text-body text-ink-2">Tabular figures</p>
        <p className="text-metric-mobile sm:text-metric">
          0123456789
          <br />
          9876543210
        </p>
      </header>
      {[false, true].map((disabled) => (
        <section key={String(disabled)} className="grid gap-inner">
          <h2 className="text-h2">
            {disabled ? "Disabled buttons" : "Buttons"}
          </h2>
          <div className="flex flex-wrap gap-inner">
            <PillButton disabled={disabled} variant="primary">
              Add field
            </PillButton>
            <PillButton disabled={disabled} variant="secondary">
              Select field
            </PillButton>
            <PillButton disabled={disabled} variant="alert">
              Set a dryness alert
            </PillButton>
            <PillButton disabled={disabled} variant="ghost">
              Download CSV
            </PillButton>
          </div>
        </section>
      ))}
      <section className="grid justify-items-start gap-inner">
        <h2 className="text-h2">Season metric</h2>
        <MetricSample />
      </section>
    </main>
  );
}
