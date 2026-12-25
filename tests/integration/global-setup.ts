import { spawn } from "node:child_process";
import { connectLocal } from "../../scripts/lib/local.mjs";

const PORT = "12112";

/** One fake Stripe server for the whole run. Tests deliver webhooks themselves. */
export default async function setup() {
  const sql = connectLocal();
  await sql`SELECT 1 FROM public.gate_devices LIMIT 1`.catch((err: Error) => {
    throw new Error(`Local database is not ready (supabase start, then npm run db:migrate:local): ${err.message}`);
  });
  await sql.end();

  const server = spawn(process.execPath, ["scripts/fake-stripe/server.mjs"], {
    stdio: "inherit",
    env: { ...process.env, FAKE_STRIPE_PORT: PORT, FAKE_STRIPE_STATE: "", STRIPE_WEBHOOK_URL: "off" },
  });
  for (let i = 0; ; i++) {
    if (await fetch(`http://localhost:${PORT}/test/health`).then((r) => r.ok, () => false)) break;
    if (i > 50) throw new Error("fake Stripe did not start");
    await new Promise((r) => setTimeout(r, 100));
  }
  return () => void server.kill();
}
