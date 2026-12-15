"use client";

import { useState } from "react";
import { SegmentedControl } from "../../components/ui/SegmentedControl";

export function MetricSample() {
  const [metric, setMetric] = useState("Vegetation");
  return (
    <SegmentedControl
      label="Season metric"
      options={["Vegetation", "Moisture"]}
      value={metric}
      onChange={setMetric}
    />
  );
}
