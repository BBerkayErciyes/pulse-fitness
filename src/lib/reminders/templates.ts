import type { Locale } from "@/i18n/config";
import { formatLongDate } from "@/i18n/format";
import { translator } from "@/i18n/translator";
import { PAST_DUE_GRACE_DAYS } from "@/lib/access/rules";

export type ReminderKind = "renewal" | "ending" | "past_due";

export interface ReminderContext {
  firstName: string;
  planName: string;
  /** Formatted price, e.g. "₺499.00 / month"; null if Stripe could not be reached. */
  price: string | null;
  periodEnd: Date;
  dashboardUrl: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

interface Copy {
  subject: string;
  heading: string;
  body: string[];
  cta: string;
}

function copyFor(kind: ReminderKind, locale: Locale, ctx: ReminderContext): Copy {
  const t = translator(locale, "email");
  const vars = { date: formatLongDate(locale, ctx.periodEnd), plan: ctx.planName };
  switch (kind) {
    case "renewal":
      return {
        subject: t("renewalSubject", vars),
        heading: t("renewalHeading"),
        body: [
          ctx.price ? t("renewalBodyPrice", { ...vars, price: ctx.price }) : t("renewalBody", vars),
          t("renewalHint"),
        ],
        cta: t("renewalCta"),
      };
    case "ending":
      return {
        subject: t("endingSubject", vars),
        heading: t("endingHeading"),
        body: [
          t("endingBody", vars),
          t("endingHint"),
        ],
        cta: t("endingCta"),
      };
    case "past_due":
      return {
        subject: t("pastDueSubject"),
        heading: t("pastDueHeading"),
        body: [
          t("pastDueBody", vars),
          t("pastDueHint", { days: PAST_DUE_GRACE_DAYS }),
        ],
        cta: t("pastDueCta"),
      };
  }
}

export function renderReminder(kind: ReminderKind, locale: Locale, ctx: ReminderContext) {
  const t = translator(locale, "email");
  const copy = copyFor(kind, locale, ctx);
  const greeting = t("greeting", { name: ctx.firstName || t("fallbackName") });

  const text = [greeting, "", ...copy.body, "", `${copy.cta}: ${ctx.dashboardUrl}`, "", "Pulse Fitness"].join("\n");
  const html = `<!doctype html>
<html lang="${locale}"><body style="margin:0;background:#f5f5f4;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px">
<tr><td style="font-size:18px;font-weight:600;padding-bottom:24px">Pulse<span style="color:#e8452c">Fitness</span></td></tr>
<tr><td style="font-size:20px;font-weight:600;padding-bottom:12px">${escapeHtml(copy.heading)}</td></tr>
<tr><td style="font-size:15px;line-height:1.6;padding-bottom:8px">${escapeHtml(greeting)}</td></tr>
${copy.body.map((p) => `<tr><td style="font-size:15px;line-height:1.6;padding-bottom:8px">${escapeHtml(p)}</td></tr>`).join("\n")}
<tr><td style="padding-top:16px"><a href="${escapeHtml(ctx.dashboardUrl)}" style="display:inline-block;background:#e8452c;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:8px">${escapeHtml(copy.cta)}</a></td></tr>
<tr><td style="font-size:12px;color:#78716c;padding-top:32px">${t("footer")}</td></tr>
</table></td></tr></table></body></html>`;

  return { subject: copy.subject, html, text };
}
