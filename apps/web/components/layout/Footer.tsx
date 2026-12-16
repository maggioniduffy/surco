import { copy } from "../../lib/copy";

export function Footer({ className = "" }: { className?: string }) {
  return (
    <footer className={`text-caption text-muted ${className}`}>
      {copy.footer}
    </footer>
  );
}
