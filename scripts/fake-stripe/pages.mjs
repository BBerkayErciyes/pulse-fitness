// Plain HTML stand-ins for Stripe's hosted pages. They never ask for card data.
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (minor) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(minor / 100);
const date = (s) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(s * 1000);

const layout = (title, body) => `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>
body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f5f5f4;color:#1c1917}
main{max-width:30rem;margin:2rem auto;background:#fff;padding:1.5rem;border-radius:.75rem}
.note{background:#fef3c7;padding:.75rem;border-radius:.5rem;font-size:.875rem}
button,a.b{font:inherit;padding:.6rem 1rem;border-radius:.5rem;border:1px solid #a8a29e;background:#fff;color:inherit;cursor:pointer;text-decoration:none;display:inline-block}
button.p{background:#1c1917;color:#fff}form{display:inline}li{margin:.25rem 0}</style></head>
<body><main><p class="note">Sahte ödeme sayfası. Gerçek Stripe değildir, kart bilgisi istenmez, para çekilmez.</p>
<h1>${esc(title)}</h1>${body}</main></body></html>`;

export const checkoutPage = (session, price) =>
  layout(
    "Demo ödeme",
    price
      ? `<p>${esc(price.product.name)}: <strong>${money(price.unit_amount)}</strong></p>
<form method="post"><button class="p" name="action" value="pay">Ödemeyi onayla</button>
<button name="action" value="cancel">Vazgeç</button></form>`
      : `<p>Bu ödeme sayfası artık geçerli değil (${session.status === "complete" ? "ödeme tamamlandı" : "süresi doldu"}).</p>
<a class="b" href="${esc(session.cancel_url)}">Siteye dön</a>`,
  );

export const portalPage = (portal, subs, invoices) =>
  layout(
    "Demo fatura portalı",
    subs
      .map(
        (s) => `<p><strong>${esc(s.items.data[0].price.id)}</strong> · ${esc(s.status)} · dönem sonu ${date(s.items.data[0].current_period_end)}</p>
${s.status === "canceled" ? "" : `<form method="post"><input type="hidden" name="subscription" value="${esc(s.id)}">
${s.status === "past_due" ? '<button class="p" name="action" value="pay">Borcu öde</button>' : ""}
${s.cancel_at_period_end ? '<button name="action" value="resume">İptali geri al</button>' : '<button name="action" value="cancel">Dönem sonunda iptal et</button>'}</form>`}`,
      )
      .join("") +
      `<h2>Faturalar</h2><ul>${invoices.map((i) => `<li><a href="${esc(i.hosted_invoice_url)}">${esc(i.number)}</a> · ${money(i.total)} · ${esc(i.status)}</li>`).join("")}</ul>
<a class="b" href="${esc(portal.return_url)}">Siteye dön</a>`,
  );

export const invoicePage = (i) =>
  layout(`Fatura ${i.number}`, `<p>${date(i.created)} · ${money(i.total)} · ${esc(i.status)}</p><p>Mali değeri yoktur.</p>`);
