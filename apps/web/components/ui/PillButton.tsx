import type { ComponentProps } from "react";

const variants = {
  primary: "bg-ink text-surface font-primary px-pill",
  secondary: "bg-surface text-ink border border-line font-normal px-switcher",
  alert: "bg-water text-on-water font-primary px-pill",
  ghost: "bg-transparent text-ink border border-line font-normal px-pill",
};

type PillButtonProps = ComponentProps<"button"> & {
  variant: keyof typeof variants;
};

export function PillButton({
  variant,
  className = "",
  ...props
}: PillButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-target min-w-target items-center justify-center rounded-pill text-control disabled:opacity-disabled ${variants[variant]} ${className}`}
    />
  );
}
