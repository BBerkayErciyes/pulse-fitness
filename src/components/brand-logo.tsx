import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";

/** `header`: smaller on phones, and only the symbol below 375px, to leave room for the menu. */
export function BrandLogo({ className, header = false }: { className?: string; header?: boolean }) {
  return (
    <span className={cn("relative inline-flex items-center gap-2 font-semibold tracking-tight", header && "max-sm:gap-1.5", className)}>
      <span className={cn("grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground", header && "max-sm:size-7")}>
        <Activity className="size-5" strokeWidth={2.5} />
      </span>
      <span className={cn("text-lg", header && "max-sm:text-base max-[374px]:sr-only")}>
        Pulse<span className="text-primary">Fitness</span>
      </span>
    </span>
  );
}
