"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { AlertSettings } from "../../lib/api";
import { copy } from "../../lib/copy";
import { PillButton } from "../ui/PillButton";

type Choice = AlertSettings["threshold"] | "off";
const options: Choice[] = ["slightly_drier", "drier", "off"];
export type AlertDialogProps = {
  settings: AlertSettings;
  pending?: boolean;
  save: (settings: AlertSettings) => Promise<unknown>;
};

export function AlertDialog({ settings, pending, save }: AlertDialogProps) {
  const title = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState<Choice>("off");
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timeout = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(timeout);
  }, [saved]);

  function close() {
    dialog.current?.close();
    trigger.current?.focus();
  }

  async function submit() {
    setError(false);
    try {
      await save({
        enabled: choice !== "off",
        threshold: choice === "off" ? settings.threshold : choice,
      });
      if (dialog.current?.open) close();
      setSaved(true);
    } catch {
      setError(true);
    }
  }

  return (
    <>
      <PillButton
        ref={trigger}
        variant="alert"
        aria-haspopup="dialog"
        aria-disabled={pending}
        onClick={() => {
          if (pending) return;
          setSaved(false);
          setError(false);
          const selected = settings.enabled ? settings.threshold : "off";
          setChoice(selected);
          dialog.current?.showModal();
          dialog.current
            ?.querySelector<HTMLInputElement>(`input[value="${selected}"]`)
            ?.focus();
        }}
      >
        {copy.setAlert}
      </PillButton>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="m-auto rounded-map border border-line bg-surface p-page-padding-mobile text-ink backdrop:bg-ink/40"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            close();
            return;
          }
          if (event.key !== "Tab") return;
          const first = event.currentTarget.querySelector(
            "input:checked:enabled",
          );
          const last = event.currentTarget.querySelector("button[type=button]");
          if (
            first instanceof HTMLInputElement &&
            last instanceof HTMLButtonElement
          ) {
            if (event.shiftKey && event.target === first) {
              event.preventDefault();
              last.focus();
            }
            if (!event.shiftKey && event.target === last) {
              event.preventDefault();
              first.focus();
            }
          }
        }}
      >
        <form
          className="flex flex-col gap-inner"
          onSubmit={(event) => {
            event.preventDefault();
            if (!pending) void submit();
          }}
        >
          <h2 className="text-h2" id={title}>
            {copy.setAlert}
          </h2>
          <fieldset disabled={pending}>
            <legend className="text-label text-muted">{copy.alertWhen}</legend>
            {options.map((option) => (
              <label
                key={option}
                className="flex min-h-target cursor-pointer items-center gap-inner text-control"
              >
                <input
                  type="radio"
                  name="threshold"
                  value={option}
                  className="accent-water focus-visible:outline-water"
                  checked={choice === option}
                  onChange={() => setChoice(option)}
                />
                {copy.alertOptions[option]}
              </label>
            ))}
          </fieldset>
          {error && (
            <p role="alert" className="text-label text-dry-text">
              {copy.alertError}
            </p>
          )}
          <div className="flex flex-wrap gap-inner">
            <PillButton type="submit" variant="alert" disabled={pending}>
              {copy.saveAlert}
            </PillButton>
            <PillButton variant="ghost" onClick={close}>
              {copy.cancel}
            </PillButton>
          </div>
        </form>
      </dialog>
      <span
        role="status"
        className="order-last self-center text-label text-ink empty:sr-only"
      >
        {saved ? copy.alertSet : null}
      </span>
    </>
  );
}
