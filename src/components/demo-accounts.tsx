import { Link } from "@/i18n/link";
import { getT } from "@/i18n/server";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, demoEmail, isDemoMode } from "@/lib/demo";

const STAFF = [
  { key: "admin", note: "admin" },
  { key: "staff", note: "staff" },
] as const;

/** Listed under the login form in demo mode. The accounts exist only in the seeded demo database. */
export async function DemoAccounts() {
  if (!isDemoMode()) return null;
  const t = await getT("demo");
  return (
    <details className="rounded-xl border bg-card p-4 text-sm">
      <summary className="cursor-pointer font-medium">{t("accounts")}</summary>
      <p className="mt-3 text-muted-foreground">
        {t.rich("samePassword", { password: <code className="font-mono text-foreground">{DEMO_PASSWORD}</code> })}
      </p>
      <ul className="mt-3 space-y-2">
        {[...STAFF, ...DEMO_ACCOUNTS.filter((a) => a.login)].map((a) => (
          <li key={a.key}>
            <code className="font-mono text-xs break-all">{demoEmail(a.key)}</code>
            <span className="block text-xs text-muted-foreground">{t(a.note)}</span>
          </li>
        ))}
      </ul>
      <Link href="/simulator" className="mt-3 inline-block font-medium text-primary underline-offset-4 hover:underline">
        {t("openSimulator")}
      </Link>
    </details>
  );
}
