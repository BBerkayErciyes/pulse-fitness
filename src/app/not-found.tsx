import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage } from "@/components/status-page";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <StatusPage code="404" title="Sayfa bulunamadı" text="Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir.">
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        Ana sayfa
      </Link>
      <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "lg" })}>
        Üye paneli
      </Link>
    </StatusPage>
  );
}
