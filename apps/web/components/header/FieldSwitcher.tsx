"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Field } from "../../lib/api";
import { copy } from "../../lib/copy";
import { useFields } from "../../lib/queries";
import { useFieldStore } from "../../lib/store";
import { PillButton } from "../ui/PillButton";

export type FieldSwitcherProps = {
  fields: readonly Pick<Field, "id" | "name">[];
  selectedId: string | null;
  loading?: boolean;
  error?: boolean;
  disabled?: boolean;
  onSelect: (id: string) => void;
  onRetry: () => void;
};

export function useSwitcherProps(): FieldSwitcherProps {
  const query = useFields();
  return {
    fields: query.data ?? [],
    loading: query.isPending,
    error: query.isError,
    selectedId: useFieldStore((state) => state.selectedFieldId),
    disabled: useFieldStore((state) => state.drawMode !== "idle"),
    onSelect: useFieldStore((state) => state.setSelectedFieldId),
    onRetry: () => query.refetch(),
  };
}

export function FieldSwitcher() {
  return <FieldSwitcherView {...useSwitcherProps()} />;
}

export function FieldSwitcherView(props: FieldSwitcherProps) {
  if (props.error)
    return (
      <div className="flex flex-wrap items-center gap-inner">
        <span role="alert" className="text-label text-muted">
          {copy.fieldsError}
        </span>
        <PillButton
          variant="secondary"
          disabled={props.disabled}
          onClick={props.onRetry}
        >
          {copy.tryAgain}
        </PillButton>
      </div>
    );
  if (!props.loading && !props.fields.length) return null;
  return (
    <FieldList
      key={props.disabled || props.loading ? "disabled" : "enabled"}
      {...props}
    />
  );
}

function FieldList({
  fields,
  selectedId,
  loading,
  disabled,
  onSelect,
}: FieldSwitcherProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const selected = fields.findIndex((field) => field.id === selectedId);
  const last = fields.length - 1;
  const open = active !== null;
  const index = Math.min(active ?? 0, last);
  const optionId = (i: number) => `${id}-${i}`;

  useEffect(() => {
    if (open) {
      list.current?.focus();
      list.current?.children[index]?.scrollIntoView?.({ block: "nearest" });
    }
  }, [open, index]);

  function close() {
    setActive(null);
    trigger.current?.focus();
  }
  function select(i: number) {
    const field = fields[i];
    if (field) onSelect(field.id);
    close();
  }

  return (
    <div className="relative min-w-0 max-w-full">
      <PillButton
        ref={trigger}
        variant="secondary"
        className="max-w-full gap-2"
        disabled={disabled || loading}
        aria-busy={loading}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onMouseDown={(event) => {
          if (open) event.preventDefault();
        }}
        onClick={() => (open ? close() : setActive(Math.max(0, selected)))}
        onKeyDown={(event) => {
          const key = event.key;
          if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return;
          event.preventDefault();
          setActive(
            key === "End"
              ? last
              : key === "Home"
                ? 0
                : selected >= 0
                  ? selected
                  : key === "ArrowUp"
                    ? last
                    : 0,
          );
        }}
      >
        <span className="truncate">
          {fields[selected]?.name ?? copy.selectField}
        </span>
        <svg
          aria-hidden="true"
          className="size-inner shrink-0"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="m3 6 5 5 5-5" />
        </svg>
      </PillButton>
      {open && (
        <div
          role="listbox"
          onBlur={() => setActive(null)}
          id={id}
          ref={list}
          tabIndex={-1}
          aria-label={copy.fields}
          aria-activedescendant={optionId(index)}
          className="absolute top-full left-0 z-20 mt-2 max-h-64 w-full min-w-target overflow-auto rounded-tick border border-line bg-surface text-control"
          onKeyDown={(event) => {
            switch (event.key) {
              case "ArrowDown":
                setActive(Math.min(last, index + 1));
                break;
              case "ArrowUp":
                setActive(Math.max(0, index - 1));
                break;
              case "Home":
                setActive(0);
                break;
              case "End":
                setActive(last);
                break;
              case "Escape":
                close();
                break;
              case "Enter":
              case " ":
                select(index);
                break;
              default:
                return;
            }
            event.preventDefault();
          }}
        >
          {fields.map((field, i) => (
            <div
              role="option"
              tabIndex={-1}
              key={field.id}
              id={optionId(i)}
              aria-selected={field.id === selectedId}
              className={`flex min-h-target cursor-pointer items-center px-switcher wrap-anywhere hover:bg-map aria-selected:font-semibold ${index === i ? "bg-map" : ""}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(i)}
              onKeyDown={(event) => {
                if (event.key === "Enter") select(i);
              }}
            >
              {field.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
