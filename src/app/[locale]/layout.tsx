import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DemoNotice } from "@/components/site-chrome";
import { ThemeScript } from "@/components/theme-script";
import { ClientMessages } from "@/i18n/client-messages";
import { LOCALES } from "@/i18n/config";
import { getLocale, getT } from "@/i18n/server";
import { SITE, siteUrl, socialMetadata } from "@/lib/site";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("site");
  return {
    metadataBase: siteUrl(),
    title: { default: t("title"), template: `%s · ${SITE.name}` },
    description: t("description"),
    applicationName: SITE.name,
    keywords: t("keywords"),
    authors: [{ name: SITE.name }],
    creator: SITE.name,
    publisher: SITE.name,
    formatDetection: { telephone: false, email: false, address: false },
    ...socialMetadata(t.locale, "/", t("title"), t("description")),
    appleWebApp: { title: SITE.name, statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: SITE.themeColor,
};

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <html
      lang={await getLocale()}
      // The theme script changes class and style before hydration.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-full flex flex-col">
        <ClientMessages namespaces={["common", "errors"]}>
          <DemoNotice />
          {children}
        </ClientMessages>
      </body>
    </html>
  );
}
