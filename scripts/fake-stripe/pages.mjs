// Plain HTML stand-ins for Stripe's hosted pages. They never ask for card data.
const TEXTS = {
  en: {
    note: "Fake payment page. This is not Stripe: no card details are asked for and no money is charged.",
    checkout: "Demo payment", pay: "Confirm payment", cancel: "Never mind",
    closed: "This payment page is no longer valid", completed: "payment completed", expired: "expired", back: "Back to the site",
    portal: "Demo billing portal", periodEnd: "period ends", payDebt: "Pay the open invoice", resume: "Undo the cancellation",
    cancelAtEnd: "Cancel at period end", invoices: "Invoices", invoice: "Invoice", noValue: "Not a real invoice.",
  },
  tr: {
    note: "Sahte ödeme sayfası. Gerçek Stripe değildir, kart bilgisi istenmez, para çekilmez.",
    checkout: "Demo ödeme", pay: "Ödemeyi onayla", cancel: "Vazgeç",
    closed: "Bu ödeme sayfası artık geçerli değil", completed: "ödeme tamamlandı", expired: "süresi doldu", back: "Siteye dön",
    portal: "Demo fatura portalı", periodEnd: "dönem sonu", payDebt: "Borcu öde", resume: "İptali geri al",
    cancelAtEnd: "Dönem sonunda iptal et", invoices: "Faturalar", invoice: "Fatura", noValue: "Mali değeri yoktur.",
  },
};
const TAGS = { en: "en-GB", tr: "tr-TR" };
const known = (locale) => (locale === "tr" ? "tr" : "en");

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (locale, minor) =>
  new Intl.NumberFormat(TAGS[locale], { style: "currency", currency: "TRY", currencyDisplay: "narrowSymbol" }).format(minor / 100);
const date = (locale, s) => new Intl.DateTimeFormat(TAGS[locale], { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(s * 1000);

const layout = (locale, title, body) => `<!doctype html><html lang="${locale}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>
body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f5f5f4;color:#1c1917}
main{max-width:30rem;margin:2rem auto;background:#fff;padding:1.5rem;border-radius:.75rem}
.note{background:#fef3c7;padding:.75rem;border-radius:.5rem;font-size:.875rem}
button,a.b{font:inherit;padding:.6rem 1rem;border-radius:.5rem;border:1px solid #a8a29e;background:#fff;color:inherit;cursor:pointer;text-decoration:none;display:inline-block}
button.p{background:#1c1917;color:#fff}form{display:inline}li{margin:.25rem 0}</style></head>
<body><main><p class="note">${TEXTS[locale].note}</p>
<h1>${esc(title)}</h1>${body}</main></body></html>`;

export function checkoutPage(session, price) {
  const locale = known(session.locale);
  const t = TEXTS[locale];
  return layout(
    locale,
    t.checkout,
    price
      ? `<p>${esc(price.product.name)}: <strong>${money(locale, price.unit_amount)}</strong></p>
<form method="post"><button class="p" name="action" value="pay">${t.pay}</button>
<button name="action" value="cancel">${t.cancel}</button></form>`
      : `<p>${t.closed} (${session.status === "complete" ? t.completed : t.expired}).</p>
<a class="b" href="${esc(session.cancel_url)}">${t.back}</a>`,
  );
}

export function portalPage(portal, subs, invoices) {
  const locale = known(portal.locale);
  const t = TEXTS[locale];
  return layout(
    locale,
    t.portal,
    subs
      .map(
        (s) => `<p><strong>${esc(s.items.data[0].price.id)}</strong> · ${esc(s.status)} · ${t.periodEnd} ${date(locale, s.items.data[0].current_period_end)}</p>
${s.status === "canceled" ? "" : `<form method="post"><input type="hidden" name="subscription" value="${esc(s.id)}">
${s.status === "past_due" ? `<button class="p" name="action" value="pay">${t.payDebt}</button>` : ""}
${s.cancel_at_period_end ? `<button name="action" value="resume">${t.resume}</button>` : `<button name="action" value="cancel">${t.cancelAtEnd}</button>`}</form>`}`,
      )
      .join("") +
      `<h2>${t.invoices}</h2><ul>${invoices.map((i) => `<li><a href="${esc(i.hosted_invoice_url)}">${esc(i.number)}</a> · ${money(locale, i.total)} · ${esc(i.status)}</li>`).join("")}</ul>
<a class="b" href="${esc(portal.return_url)}">${t.back}</a>`,
  );
}

/** Reached from links that carry no language, so always in English. */
export const invoicePage = (i) =>
  layout("en", `${TEXTS.en.invoice} ${i.number}`, `<p>${date("en", i.created)} · ${money("en", i.total)} · ${esc(i.status)}</p><p>${TEXTS.en.noValue}</p>`);
