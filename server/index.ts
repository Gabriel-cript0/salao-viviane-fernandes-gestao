import "dotenv/config";

import express, {
  type ErrorRequestHandler,
} from "express";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createAuthRouter } from "./auth";
import { createAgendaRouter } from "./agenda";
import { createCatalogRouter } from "./catalog";
import { pool } from "./database";
import { createManagementRouter } from "./management";

const app = express();
const port = Number(process.env.PORT || 3001);
const projectRoot = resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "..",
);

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "16kb" }));
app.use("/api/auth", createAuthRouter());
app.use("/api/agenda", createAgendaRouter());
app.use("/api/catalog", createCatalogRouter());
app.use("/api/management", createManagementRouter());
app.use("/api", (_request, response) => {
  response.status(404).json({ message: "Rota da API não encontrada." });
});

app.use(express.static(resolve(projectRoot, "dist")));
app.get("*", (_request, response, next) => {
  response.sendFile(resolve(projectRoot, "dist", "index.html"), (error) => {
    if (error) {
      next(error);
    }
  });
});

function getErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }

  if ("cause" in error) {
    return getErrorCode(error.cause);
  }

  return undefined;
}

const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  console.error("Erro não tratado na API:", error);
  const code = getErrorCode(error);
  const databaseUnavailableCodes = new Set([
    "ECONNREFUSED",
    "ECONNRESET",
    "ETIMEDOUT",
    "ENOTFOUND",
    "28P01",
    "3D000",
    "42P01",
    "08000",
    "08003",
    "08006",
  ]);
  const databaseUnavailable = code
    ? databaseUnavailableCodes.has(code)
    : false;

  response.status(databaseUnavailable ? 503 : 500).json({
    message: databaseUnavailable
      ? "PostgreSQL indisponível ou sem o esquema necessário. Confira DATABASE_URL e execute database/schema.sql."
      : "Ocorreu um erro interno. Tente novamente.",
  });
};

app.use(handleError);

const server = app.listen(port, "0.0.0.0", () => {
  console.log(`API disponível na porta ${port}.`);
});

function shutdown(): void {
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);