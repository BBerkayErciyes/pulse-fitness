import type { Metadata } from "next";
import { StatusPage } from "@/components/status-page";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/link";
import { getT } from "@/i18n/server";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT("site"))("notFoundTitle") });

export default async function NotFound() {
  const [t, common] = await Promise.all([getT("site"), getT("common")]);
  return (
    <StatusPage code="404" title={t("notFoundTitle")} text={t("notFoundText")}>
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        {common("home")}
      </Link>
      <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "lg" })}>
        {common("memberPanel")}
      </Link>
    </StatusPage>
  );
}
