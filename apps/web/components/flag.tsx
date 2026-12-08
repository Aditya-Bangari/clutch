import type { ComponentType, SVGProps } from "react";
import * as FLAGS from "country-flag-icons/react/3x2";
import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * Server-only by convention: importing this into a "use client" file would
 * ship every country's flag to the browser. Render <Flag> on the server and
 * pass the element down as a prop instead.
 */
const FLAG = FLAGS as unknown as Record<string, ComponentType<SVGProps<SVGSVGElement> & { title?: string }>>;
const regionName = new Intl.DisplayNames(["en"], { type: "region" });

/** Country flag as SVG (flag emoji don't render on Windows); globe if unknown. */
export function Flag({ code, dim, className }: { code: string | null; dim?: boolean; className?: string }) {
  const Svg = code ? FLAG[code] : undefined;
  const label = code ? (regionName.of(code) ?? code) : "International";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "grid h-5 w-[30px] shrink-0 place-items-center overflow-hidden rounded-[3px] ring-1 ring-white/15",
        dim && "opacity-40 grayscale",
        className,
      )}
    >
      {Svg ? <Svg aria-hidden className="h-full w-full" /> : <Globe className="h-4 w-4 text-muted" aria-hidden />}
    </span>
  );
}
