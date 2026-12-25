// Starts the whole demo: migrations, fake Stripe, seed data and the app.
//   npm run demo                 fresh demo data, development server
//   npm run demo -- --keep       keep the data of the last run
//   npm run demo -- --production serve an existing production build
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { connectLocal } from "../lib/local.mjs";

const keep = process.argv.includes("--keep");
const production = process.argv.includes("--production");
const STATE = ".demo/stripe.json";
const children = [];

const start = (args, env = {}) => {
  const child = spawn(process.execPath, args, { stdio: "inherit", env: { ...process.env, ...env } });
  children.push(child);
  return child;
};
const run = (args) =>
  new Promise((resolve, reject) =>
    start(args).on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args[0]} exited with ${code}`)))),
  );
const stop = () => children.forEach((c) => c.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);

async function waitFor(url) {
  for (let i = 0; i < 50; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${url} did not answer`);
}

try {
  // Also checks that this is a local database.
  const sql = connectLocal();
  await sql`SELECT 1`.catch(() => {
    throw new Error("The local database does not answer. Start it with `npx supabase start`.");
  });
  await sql.end();
  await run(["node_modules/drizzle-kit/bin.cjs", "migrate"]);

  if (!keep) rmSync(STATE, { force: true });
  start(["scripts/fake-stripe/server.mjs"], { FAKE_STRIPE_STATE: STATE });
  await waitFor(`${process.env.STRIPE_API_BASE}/test/health`);
  if (!keep) await run(["scripts/demo/seed.mjs"]);

  start(["node_modules/next/dist/bin/next", production ? "start" : "dev"]).on("exit", (code) => process.exit(code ?? 0));
} catch (err) {
  console.error(`[demo] ${err.message}`);
  process.exit(1);
}
