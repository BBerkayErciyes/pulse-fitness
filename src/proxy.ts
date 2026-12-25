import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALE_HEADER, localePath, splitLocale } from "@/i18n/config";

const PROTECTED_PREFIXES = ["/dashboard", "/admin"];
const ADMIN_PREFIX = "/admin";
// Everything else is a page and lives under app/[locale].
const NOT_A_PAGE = /^\/(?:(?:api|auth)(?:\/|$)|robots\.txt$|sitemap\.xml$)/;

// Maps public URLs to app/[locale], refreshes the Supabase session cookie on
// every page request (Server Components cannot write cookies) and gates
// protected pages. The admin check here is only an optimistic redirect; /admin
// pages re-verify with requireStaff()/requireAdmin().
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const { locale, path, prefixed } = splitLocale(pathname);

  const redirectTo = (target: string, search = "") => {
    const url = request.nextUrl.clone();
    url.pathname = localePath(locale, target);
    url.search = search;
    return NextResponse.redirect(url);
  };

  // One address per page: English has no prefix.
  if (prefixed && locale === DEFAULT_LOCALE) return redirectTo(path, request.nextUrl.search);

  /** Built again after a cookie change, so the page sees the new cookies. */
  const next = () => {
    const headers = new Headers(request.headers);
    headers.set(LOCALE_HEADER, locale);
    if (prefixed || NOT_A_PAGE.test(pathname)) return NextResponse.next({ request: { headers } });
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${path === "/" ? "" : path}`;
    return NextResponse.rewrite(url, { request: { headers } });
  };
  let response = next();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = next();
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  const isSignedIn = Boolean(userId);

  if (!isSignedIn && PROTECTED_PREFIXES.some((p) => path.startsWith(p))) {
    return redirectTo("/login", `?next=${encodeURIComponent(pathname)}`);
  }
  if (userId && path.startsWith(ADMIN_PREFIX)) {
    // RLS lets a user read their own row; `role` is not in the JWT, so a
    // demotion takes effect immediately instead of at token refresh.
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", userId)
      .maybeSingle();
    // Front-desk staff may enter the panel; finance and subscription changes
    // inside it are gated per component/action.
    if (profile?.role !== "admin" && profile?.role !== "staff") return redirectTo("/dashboard");
  }
  // Setting a new password needs the recovery session from /auth/confirm.
  if (!isSignedIn && path === "/reset-password") return redirectTo("/forgot-password", "?error=link_invalid");
  if (isSignedIn && (path === "/login" || path === "/signup")) return redirectTo("/dashboard");

  return response;
}

export const config = {
  matcher: [
    // Skip static assets and machine-to-machine endpoints (Stripe, gate hardware, cron).
    "/((?!_next/static|_next/image|favicon.ico|api/webhooks|api/access/validate|api/gate|api/cron|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
