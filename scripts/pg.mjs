// Starts a persistent local PostgreSQL instance (embedded binaries, no admin rights needed).
// Usage: npm run db:pg:start   (keep the terminal open; Ctrl+C stops the server)
import "dotenv/config";
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(".pgdata");
const port = Number(process.env.PG_PORT ?? 5433);
const dbName = process.env.PG_DB ?? "almasi";
const alreadyInit = fs.existsSync(path.join(dir, "PG_VERSION"));

const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
});

if (!alreadyInit) {
  console.log("Initialising local PostgreSQL data directory (.pgdata) ...");
  await pg.initialise();
}

await pg.start();

try {
  await pg.createDatabase(dbName);
  console.log(`Created database "${dbName}".`);
} catch {
  // Database already exists.
}

console.log(`Local PostgreSQL is ready at 127.0.0.1:${port}/${dbName}. Press Ctrl+C to stop.`);

let stopping = false;
const shutdown = async () => {
  if (stopping) return;
  stopping = true;
  try {
    await pg.stop();
  } catch {
    // Ignore shutdown errors.
  }
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => {}, 1 << 30);
