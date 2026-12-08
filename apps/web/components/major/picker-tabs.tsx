"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Segmented tabs; panels are rendered on the server and only toggled here. */
export function PickerTabs({ tabs }: { tabs: { id: string; label: ReactNode; panel: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  return (
    <div>
      <div role="tablist" aria-label="Whose picks" className="inline-flex rounded-game border border-line bg-bg p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setActive(t.id)}
            className={cn(
              "rounded-game px-4 py-1.5 font-mono text-xs uppercase tracking-widest transition-colors",
              active === t.id ? "bg-primary text-primary-fg" : "text-muted hover:text-fg",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={active !== t.id}>
          {t.panel}
        </div>
      ))}
    </div>
  );
}
