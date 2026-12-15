"use client";

import { useEffect } from "react";
import { Header } from "../components/header/Header";
import { Footer } from "../components/layout/Footer";
import { FieldMap } from "../components/map/FieldMap";
import { DateScrubber } from "../components/scrubber/DateScrubber";
import { Actions } from "../components/side/Actions";
import { MetricGrid } from "../components/side/MetricGrid";
import { SeasonChart } from "../components/side/SeasonChart";
import { StatusHeadline } from "../components/side/StatusHeadline";
import { WaterBalanceBars } from "../components/side/WaterBalanceBars";
import { QueryProvider, useFields, useObservations } from "../lib/queries";
import { latestClearDate, useFieldStore } from "../lib/store";

function Dashboard() {
  const fieldId = useFieldStore((state) => state.selectedFieldId);
  const date = useFieldStore((state) => state.selectedDate);
  const setField = useFieldStore((state) => state.setSelectedFieldId);
  const setDate = useFieldStore((state) => state.setSelectedDate);
  const firstId = useFields().data?.[0]?.id;
  const { data: observations } = useObservations(fieldId);

  useEffect(() => {
    if (!fieldId && firstId) setField(firstId);
  }, [fieldId, firstId, setField]);

  useEffect(() => {
    if (!date && observations) setDate(latestClearDate(observations));
  }, [date, observations, setDate]);

  return (
    <div className="mx-auto flex max-w-page flex-col gap-block px-page-padding-mobile py-block sm:px-page-padding">
      <Header />
      <main className="flex flex-wrap items-stretch gap-column">
        <div className="flex min-w-0 flex-(--flex-map) flex-col gap-block">
          <div className="relative grid min-h-map-mobile flex-auto overflow-hidden rounded-map bg-map sm:min-h-map">
            <FieldMap fieldId={fieldId} />
          </div>
          <DateScrubber fieldId={fieldId} />
          {/* Side by side, the footer sits under the scrubber so it takes no row of its own. */}
          <Footer className="hidden split:block" />
        </div>
        <div className="flex min-w-0 max-w-side flex-(--flex-side) flex-col gap-block">
          <StatusHeadline fieldId={fieldId} />
          <MetricGrid fieldId={fieldId} />
          <SeasonChart fieldId={fieldId} />
          <WaterBalanceBars fieldId={fieldId} />
          <Actions fieldId={fieldId} />
        </div>
      </main>
      <Footer className="split:hidden" />
    </div>
  );
}

export default function Home() {
  return (
    <QueryProvider>
      <Dashboard />
    </QueryProvider>
  );
}
