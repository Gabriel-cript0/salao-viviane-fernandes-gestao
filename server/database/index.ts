import "dotenv/config";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "A variável de ambiente DATABASE_URL não foi configurada.",
  );
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: {
    rejectUnauthorized: false,
  },
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on("error", (error: Error) => {
  console.error(
    "Erro inesperado no pool de conexões do PostgreSQL:",
    error,
  );
});

export const db = drizzle(pool, {
  schema,
});

export { pool };