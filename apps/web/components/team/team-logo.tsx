import Image from "next/image";
import { cn } from "@/lib/utils";

/** Team logo (PandaScore CDN, used with their permission) or an initials badge in our HUD style. */
export function TeamLogo({ src, name, size = 28, className }: { src: string | null; name: string; size?: number; className?: string }) {
  if (src) {
    return (
      <Image
        src={src}
        alt=""
        width={size}
        height={size}
        sizes={`${size * 2}px`}
        className={cn("shrink-0 object-contain", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  const initials = name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-game border border-line bg-surface-2 font-stat font-bold text-muted", className)}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials || "?"}
    </span>
  );
}
