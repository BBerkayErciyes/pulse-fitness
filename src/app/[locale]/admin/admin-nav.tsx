"use client";

import { useT } from "@/i18n/provider";
import { splitLocale } from "@/i18n/config";
import { DoorOpen, ScanLine, TriangleAlert, Users } from "lucide-react";
import { Link } from "@/i18n/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "members", icon: Users },
  { href: "/admin/access-logs", label: "entries", icon: ScanLine },
] as const;
const ADMIN_LINKS = [
  { href: "/admin/gates", label: "gates", icon: DoorOpen },
  { href: "/admin/events", label: "events", icon: TriangleAlert },
] as const;

export function AdminNav({ isAdmin }: { isAdmin: boolean }) {
  const t = useT("admin");
  const pathname = splitLocale(usePathname()).path;

  return (
    <nav aria-label={t("navLabel")} className="-mb-px flex gap-4 overflow-x-auto">
      {[...LINKS, ...(isAdmin ? ADMIN_LINKS : [])].map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href === "/admin" && pathname.startsWith("/admin/members"));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 border-b-2 px-1 pb-2.5 text-sm font-medium transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="hidden size-4 sm:block" /> {t(label)}
          </Link>
        );
      })}
    </nav>
  );
}
