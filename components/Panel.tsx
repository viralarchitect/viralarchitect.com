import type { ReactNode } from "react";

type PanelProps = {
  children: ReactNode;
  className?: string;
};

/** Cut-corner console panel: accent shell + inset inner surface. */
export function Panel({ children, className }: PanelProps) {
  return (
    <div className={`panel ${className ?? ""}`.trim()}>
      <div className="panel-inner">
        <span className="ch ch-tl" aria-hidden="true">
          +
        </span>
        <span className="ch ch-tr" aria-hidden="true">
          +
        </span>
        <span className="ch ch-bl" aria-hidden="true">
          +
        </span>
        <span className="ch ch-br" aria-hidden="true">
          +
        </span>
        {children}
      </div>
    </div>
  );
}
