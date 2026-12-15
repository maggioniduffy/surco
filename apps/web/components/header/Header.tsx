"use client";

import { copy } from "../../lib/copy";
import { useFieldStore } from "../../lib/store";
import { PillButton } from "../ui/PillButton";
import {
  type FieldSwitcherProps,
  FieldSwitcherView,
  useSwitcherProps,
} from "./FieldSwitcher";

export type HeaderProps = FieldSwitcherProps & { onAdd: () => void };

export function HeaderView({ onAdd, ...switcher }: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-switcher">
      <div className="flex min-h-target items-center gap-2.5 text-wordmark">
        <svg
          className="size-7 text-ndvi-3"
          viewBox="0 0 28 28"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <circle cx="14" cy="14" r="12.5" />
          <path d="M14 14L22.5 5.5" strokeLinecap="round" />
          <circle cx="14" cy="14" r="2" stroke="none" fill="currentColor" />
        </svg>
        {copy.brand}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-inner">
        <FieldSwitcherView {...switcher} />
        <PillButton
          variant="primary"
          disabled={switcher.disabled}
          onClick={onAdd}
        >
          {copy.addField}
        </PillButton>
      </div>
    </header>
  );
}

export function Header() {
  const switcher = useSwitcherProps();
  const setMode = useFieldStore((state) => state.setDrawMode);
  return <HeaderView {...switcher} onAdd={() => setMode("drawing")} />;
}
