"use client";

import { useRef } from "react";

type SegmentedControlProps = {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (option: string) => void;
};

export function SegmentedControl({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <fieldset
      aria-label={label}
      className="inline-flex gap-segment-gap rounded-pill bg-map p-track"
    >
      {options.map((option, index) => {
        const pressed = option === value;
        return (
          <button
            key={option}
            type="button"
            ref={(node) => {
              buttons.current[index] = node;
            }}
            aria-pressed={pressed}
            tabIndex={pressed ? 0 : -1}
            className="relative min-h-segment min-w-target rounded-pill px-inner text-label text-ink after:absolute after:inset-x-0 after:top-1/2 after:min-h-target after:-translate-y-1/2 aria-pressed:bg-surface"
            onClick={() => onChange(option)}
            onKeyDown={(event) => {
              let next: number;
              switch (event.key) {
                case "ArrowLeft":
                  next = (index + options.length - 1) % options.length;
                  break;
                case "ArrowRight":
                  next = (index + 1) % options.length;
                  break;
                case "Home":
                  next = 0;
                  break;
                case "End":
                  next = options.length - 1;
                  break;
                default:
                  return;
              }
              event.preventDefault();
              const target = buttons.current[next];
              target?.focus();
              target?.click();
            }}
          >
            {option}
          </button>
        );
      })}
    </fieldset>
  );
}
