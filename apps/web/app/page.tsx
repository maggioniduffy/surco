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
    <div className="mx-auto flex max-w-page flex-col gap-block px-page-padding-mobile py-block sm:px-page-padding split:min-h-dashboard-height split:max-w-dashboard split:gap-dashboard-gap split:py-dashboard-gap">
      <Header />
      <main className="flex flex-wrap items-stretch gap-column split:grow">
        <div className="flex min-w-0 flex-(--flex-map) flex-col gap-block split:flex-(--flex-desktop-map) split:gap-dashboard-gap">
          <div className="relative grid min-h-map-mobile flex-auto overflow-hidden rounded-map bg-map sm:min-h-map split:min-h-map-mobile">
            <FieldMap fieldId={fieldId} />
          </div>
          <DateScrubber fieldId={fieldId} />
          {/* Side by side, the footer sits under the scrubber so it takes no row of its own. */}
          <Footer className="hidden split:block" />
        </div>
        <div className="flex min-w-0 max-w-side flex-(--flex-side) flex-col gap-block split:max-w-none split:flex-(--flex-desktop-insights) split:justify-between split:gap-dashboard-gap">
          <StatusHeadline fieldId={fieldId} />
          <MetricGrid fieldId={fieldId} />
          <div className="contents split:grid split:grid-cols-charts split:gap-dashboard-gap">
            <SeasonChart fieldId={fieldId} />
            <WaterBalanceBars fieldId={fieldId} />
          </div>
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
