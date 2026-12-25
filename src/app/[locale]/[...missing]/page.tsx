import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getT("site"))("notFoundTitle") });

/** Unknown addresses: without this route Next.js answers them outside the language layout. */
export default function MissingPage() {
  notFound();
}
