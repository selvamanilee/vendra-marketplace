import { execFileSync } from "node:child_process";
import pg from "pg";
import type { TestProject } from "vitest/node";

export const WORKERS = 3;

/** Migrates one database, then clones it for each worker. */
export default async function setup(project: TestProject) {
  const url = new URL(project.config.env.DATABASE_URL as string);
  const name = url.pathname.slice(1);
  if (!/^[a-z_]*test[a-z_]*$/.test(name)) throw new Error("Refusing to reset a database whose name does not contain “test”.");
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env: { ...process.env, DATABASE_URL: url.toString(), DIRECT_DATABASE_URL: "" }, stdio: "pipe" });
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  for (let i = 1; i <= WORKERS; i++) {
    await client.query(`DROP DATABASE IF EXISTS "${name}_${i}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}_${i}" TEMPLATE "${name}"`);
  }
  await client.end();
}
