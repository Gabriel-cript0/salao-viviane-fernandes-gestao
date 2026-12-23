import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import {
  and,
  eq,
  gt,
  lte,
  ne,
  sql,
} from "drizzle-orm";
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import rateLimit from "express-rate-limit";

import { db } from "./database";
import {
  auth_sessions,
  profissionais,
  users,
} from "./database/schema";
import type { AuthenticatedUser } from "../src/types";

const scrypt = promisify(scryptCallback);
const SESSION_COOKIE = "viviane_session";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 12;

interface LoginInput {
  email: string;
  senha: string;
}

interface CreateUserInput extends LoginInput {
  nome: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
      sessionTokenHash?: string;
    }
  }
}

function asyncHandler(
  handler: (
    request: Request,
    response: Response,
    next: (error?: unknown) => void,
  ) => Promise<void>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validateCredentials(
  value: unknown,
  requiresName: boolean,
): { input?: CreateUserInput; error?: string } {
  if (!value || typeof value !== "object") {
    return { error: "Preencha os campos obrigatórios." };
  }

  const body = value as Record<string, unknown>;
  const nome = typeof body.nome === "string" ? body.nome.trim() : "";
  const email =
    typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const senha = typeof body.senha === "string" ? body.senha : "";

  if (
    (requiresName && (nome.length < 2 || nome.length > 150)) ||
    (requiresName && !nome) ||
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    senha.length < 12 ||
    senha.length > 128
  ) {
    return {
      error:
        "Informe nome e e-mail válidos e uma senha entre 12 e 128 caracteres.",
    };
  }

  return {
    input: {
      nome,
      email,
      senha,
    },
  };
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const [saltHex, keyHex] = storedHash.split(":");

  if (
    !saltHex ||
    !keyHex ||
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !/^[a-f0-9]{128}$/i.test(keyHex)
  ) {
    return false;
  }

  const expectedKey = Buffer.from(keyHex, "hex");
  const actualKey = (await scrypt(
    password,
    Buffer.from(saltHex, "hex"),
    expectedKey.length,
  )) as Buffer;

  return timingSafeEqual(actualKey, expectedKey);
}

function getSessionToken(request: Request): string | undefined {
  const cookie = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));

  const token = cookie?.slice(SESSION_COOKIE.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function setSessionCookie(response: Response, token: string): void {
  response.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_MS,
  });
}

function clearSessionCookie(response: Response): void {
  response.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

async function findSessionUser(
  request: Request,
): Promise<AuthenticatedUser | null> {
  const token = getSessionToken(request);

  if (!token) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const result = await db
    .select({
      id: users.id,
      nome: users.nome,
      email: users.email,
      role: users.role,
      profissional_id: users.profissional_id,
    })
    .from(auth_sessions)
    .innerJoin(users, eq(auth_sessions.user_id, users.id))
    .where(
      and(
        eq(auth_sessions.token_hash, tokenHash),
        gt(auth_sessions.expires_at, new Date()),
      ),
    )
    .limit(1);

  const user = result[0];
  if (!user) {
    return null;
  }

  request.sessionTokenHash = tokenHash;
  return user;
}

export const requireAuth: RequestHandler = (request, response, next) => {
  void findSessionUser(request)
    .then((user) => {
      if (!user) {
        response.status(401).json({ message: "Faça login para continuar." });
        return;
      }

      request.authUser = user;
      next();
    })
    .catch(next);
};

export const requireAdmin: RequestHandler = (request, response, next) => {
  if (request.authUser?.role !== "admin") {
    response.status(403).json({
      message: "Somente a administradora pode gerenciar usuários.",
    });
    return;
  }

  next();
};

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Muitas tentativas. Tente novamente mais tarde." },
});

export function createAuthRouter(): Router {
  const router = Router();

  router.get(
    "/status",
    asyncHandler(async (request, response) => {
      const account = await db
        .select({ id: users.id })
        .from(users)
        .limit(1);
      const user = await findSessionUser(request);

      response.json({
        setupRequired: account.length === 0,
        user,
      });
    }),
  );

  router.post(
    "/setup",
    authRateLimit,
    asyncHandler(async (request, response) => {
      const validated = validateCredentials(request.body, true);
      if (!validated.input) {
        response.status(400).json({ message: validated.error });
        return;
      }

      const senhaHash = await hashPassword(validated.input.senha);
      const sessionToken = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

      const created = await db.transaction(async (transaction) => {
        await transaction.execute(
          sql`SELECT pg_advisory_xact_lock(78120425)`,
        );

        const existingUser = await transaction
          .select({ id: users.id })
          .from(users)
          .limit(1);

        if (existingUser.length > 0) {
          return null;
        }

        const insertedUsers = await transaction
          .insert(users)
          .values({
            nome: validated.input!.nome,
            email: validated.input!.email,
            senha_hash: senhaHash,
            role: "admin",
          })
          .returning({
            id: users.id,
            nome: users.nome,
            email: users.email,
            role: users.role,
            profissional_id: users.profissional_id,
          });

        const user = insertedUsers[0];
        if (!user) {
          throw new Error("Não foi possível criar a conta administradora.");
        }

        await transaction.insert(auth_sessions).values({
          token_hash: hashSessionToken(sessionToken),
          user_id: user.id,
          expires_at: expiresAt,
        });

        return user;
      });

      if (!created) {
        response.status(409).json({
          message: "A conta inicial já foi criada. Entre com seu e-mail.",
        });
        return;
      }

      setSessionCookie(response, sessionToken);
      response.status(201).json({ user: created });
    }),
  );

  router.post(
    "/login",
    authRateLimit,
    asyncHandler(async (request, response) => {
      const validated = validateCredentials(request.body, false);
      if (!validated.input) {
        response.status(400).json({ message: validated.error });
        return;
      }

      const foundUsers = await db
        .select({
          id: users.id,
          nome: users.nome,
          email: users.email,
          role: users.role,
          profissional_id: users.profissional_id,
          senha_hash: users.senha_hash,
        })
        .from(users)
        .where(eq(users.email, validated.input.email))
        .limit(1);

      const user = foundUsers[0];
      if (!user || !(await verifyPassword(validated.input.senha, user.senha_hash))) {
        response.status(401).json({ message: "E-mail ou senha incorretos." });
        return;
      }

      const sessionToken = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

      await db
        .delete(auth_sessions)
        .where(lte(auth_sessions.expires_at, new Date()));
      await db.insert(auth_sessions).values({
        token_hash: hashSessionToken(sessionToken),
        user_id: user.id,
        expires_at: expiresAt,
      });

      setSessionCookie(response, sessionToken);
      response.json({
        user: {
          id: user.id,
          nome: user.nome,
          email: user.email,
          role: user.role,
          profissional_id: user.profissional_id,
        },
      });
    }),
  );

  router.post(
    "/logout",
    requireAuth,
    asyncHandler(async (request, response) => {
      if (request.sessionTokenHash) {
        await db
          .delete(auth_sessions)
          .where(eq(auth_sessions.token_hash, request.sessionTokenHash));
      }

      clearSessionCookie(response);
      response.json({ ok: true });
    }),
  );

  router.patch(
    "/me",
    authRateLimit,
    requireAuth,
    asyncHandler(async (request, response) => {
      const currentUser = request.authUser;
      const currentSessionHash = request.sessionTokenHash;
      const body =
        request.body && typeof request.body === "object"
          ? (request.body as Record<string, unknown>)
          : null;
      const senhaAtual =
        typeof body?.senhaAtual === "string" ? body.senhaAtual : "";
      const emailFoiEnviado =
        Boolean(body) && Object.prototype.hasOwnProperty.call(body, "email");
      const senhaFoiEnviada =
        Boolean(body) && Object.prototype.hasOwnProperty.call(body, "novaSenha");

      if (!currentUser || !currentSessionHash) {
        response.status(401).json({ message: "Faça login para continuar." });
        return;
      }

      if (
        !body ||
        !senhaAtual ||
        (!emailFoiEnviado && !senhaFoiEnviada)
      ) {
        response.status(400).json({
          message: "Informe sua senha atual e os dados que deseja alterar.",
        });
        return;
      }

      if (senhaAtual.length > 128) {
        response.status(400).json({
          message: "A senha atual informada não é válida.",
        });
        return;
      }

      let novoEmail: string | undefined;
      if (emailFoiEnviado) {
        if (typeof body.email !== "string") {
          response.status(400).json({ message: "Informe um e-mail válido." });
          return;
        }

        novoEmail = normalizeEmail(body.email);
        if (
          novoEmail.length > 255 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novoEmail)
        ) {
          response.status(400).json({ message: "Informe um e-mail válido." });
          return;
        }
      }

      let novaSenha: string | undefined;
      if (senhaFoiEnviada) {
        if (typeof body.novaSenha !== "string") {
          response.status(400).json({
            message: "Informe uma nova senha entre 12 e 128 caracteres.",
          });
          return;
        }

        if (
          body.novaSenha.length < 12 ||
          body.novaSenha.length > 128
        ) {
          response.status(400).json({
            message: "A nova senha deve ter entre 12 e 128 caracteres.",
          });
          return;
        }

        if (
          typeof body.confirmarNovaSenha !== "string" ||
          body.confirmarNovaSenha !== body.novaSenha
        ) {
          response.status(400).json({
            message: "A confirmação da nova senha não corresponde.",
          });
          return;
        }
        novaSenha = body.novaSenha;
      }

      const [account] = await db
        .select({ senha_hash: users.senha_hash })
        .from(users)
        .where(eq(users.id, currentUser.id))
        .limit(1);

      if (!account || !(await verifyPassword(senhaAtual, account.senha_hash))) {
        response.status(401).json({
          message: "A senha atual está incorreta.",
        });
        return;
      }

      const senhaHash = novaSenha ? await hashPassword(novaSenha) : undefined;

      try {
        const updatedUser = await db.transaction(async (transaction) => {
          if (novoEmail) {
            const existingAccount = await transaction
              .select({ id: users.id })
              .from(users)
              .where(
                and(
                  sql`lower(btrim(${users.email})) = ${novoEmail}`,
                  ne(users.id, currentUser.id),
                ),
              )
              .limit(1);

            if (existingAccount.length > 0) {
              return null;
            }
          }

          const updates: {
            email?: string;
            senha_hash?: string;
          } = {};
          if (novoEmail) {
            updates.email = novoEmail;
          }
          if (senhaHash) {
            updates.senha_hash = senhaHash;
          }

          const [user] = await transaction
            .update(users)
            .set(updates)
            .where(eq(users.id, currentUser.id))
            .returning({
              id: users.id,
              nome: users.nome,
              email: users.email,
              role: users.role,
              profissional_id: users.profissional_id,
            });

          if (senhaHash) {
            await transaction
              .delete(auth_sessions)
              .where(
                and(
                  eq(auth_sessions.user_id, currentUser.id),
                  ne(auth_sessions.token_hash, currentSessionHash),
                ),
              );
          }

          return user ?? null;
        });

        if (!updatedUser) {
          response.status(409).json({
            message: "Este e-mail já está sendo usado por outra conta.",
          });
          return;
        }

        response.json({ user: updatedUser });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "23505"
        ) {
          response.status(409).json({
            message: "Este e-mail já está sendo usado por outra conta.",
          });
          return;
        }
        throw error;
      }
    }),
  );

  router.get(
    "/users",
    requireAuth,
    requireAdmin,
    asyncHandler(async (_request, response) => {
      const accountList = await db
        .select({
          id: users.id,
          nome: users.nome,
          email: users.email,
          role: users.role,
          profissional_id: users.profissional_id,
          criado_em: users.criado_em,
        })
        .from(users)
        .orderBy(users.nome);

      response.json({ users: accountList });
    }),
  );

  router.get(
    "/professionals",
    requireAuth,
    asyncHandler(async (request, response) => {
      const user = request.authUser;
      if (user?.role !== "admin" && !user?.profissional_id) {
        response.json({ professionalLinked: false, professionals: [] });
        return;
      }

      const filters = [eq(profissionais.ativo, true)];
      if (user?.role !== "admin" && user?.profissional_id) {
        filters.push(eq(profissionais.id, user.profissional_id));
      }

      const professionalList = await db
        .select()
        .from(profissionais)
        .where(and(...filters))
        .orderBy(profissionais.nome);

      response.json({
        professionalLinked:
          user?.role === "admin" || professionalList.length === 1,
        professionals: professionalList.map((professional) => ({
          ...professional,
          porcentagem_comissao: Number(
            professional.porcentagem_comissao,
          ),
        })),
      });
    }),
  );

  router.post(
    "/users",
    requireAuth,
    requireAdmin,
    asyncHandler(async (request, response) => {
      const validated = validateCredentials(request.body, true);
      if (!validated.input) {
        response.status(400).json({ message: validated.error });
        return;
      }

      const senhaHash = await hashPassword(validated.input.senha);

      try {
        const createdUser = await db.transaction(async (transaction) => {
          const matchingProfiles = await transaction
            .select({
              id: profissionais.id,
              ativo: profissionais.ativo,
            })
            .from(profissionais)
            .where(
              sql`lower(btrim(${profissionais.nome})) = lower(btrim(${validated.input!.nome}))`,
            );

          if (matchingProfiles.length > 1) {
            throw new Error(
              "Há mais de um perfil com esse nome. Corrija os perfis antes de cadastrar a conta.",
            );
          }

          const matchingProfile = matchingProfiles[0];
          if (matchingProfile && !matchingProfile.ativo) {
            throw new Error(
              "Já existe um perfil inativo com esse nome. Reative-o ou escolha outro nome.",
            );
          }

          const [professional] = matchingProfile
            ? [matchingProfile]
            : await transaction
                .insert(profissionais)
                .values({ nome: validated.input!.nome })
                .returning({
                  id: profissionais.id,
                  ativo: profissionais.ativo,
                });

          if (!professional) {
            throw new Error("Não foi possível vincular o perfil profissional.");
          }

          const [created] = await transaction
            .insert(users)
            .values({
              nome: validated.input!.nome,
              email: validated.input!.email,
              senha_hash: senhaHash,
              role: "profissional",
              profissional_id: professional.id,
            })
            .returning({
              id: users.id,
              nome: users.nome,
              email: users.email,
              role: users.role,
              profissional_id: users.profissional_id,
              criado_em: users.criado_em,
            });

          return created;
        });

        response.status(201).json({ user: createdUser });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "23505"
        ) {
          response.status(409).json({
            message: "Já existe um usuário com esse e-mail ou perfil vinculado.",
          })
          return;
        }
        if (error instanceof Error && error.message.startsWith("Há mais de um perfil")) {
          response.status(409).json({ message: error.message });
          return;
        }
        if (error instanceof Error && error.message.startsWith("Já existe um perfil inativo")) {
          response.status(409).json({ message: error.message });
          return;
        }

        throw error;
      }
    }),
  );

  router.patch(
    "/users/:userId/professional",
    requireAuth,
    requireAdmin,
    asyncHandler(async (request, response) => {
      const { userId } = request.params;
      const professionalId =
        request.body && typeof request.body.profissional_id === "string"
          ? request.body.profissional_id
          : "";

      if (
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(userId) ||
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(
          professionalId,
        )
      ) {
        response.status(400).json({
          message: "Informe uma conta e um perfil válidos.",
        });
        return;
      }

      let updated:
        | { id: string; profissional_id: string | null }
        | undefined;
      try {
        [updated] = await db
          .update(users)
          .set({ profissional_id: professionalId })
          .where(
            and(
              eq(users.id, userId),
              eq(users.role, "profissional"),
              sql`exists (
                select 1 from ${profissionais}
                where ${profissionais.id} = ${professionalId}
                  and ${profissionais.ativo} = true
              )`,
            ),
          )
          .returning({
            id: users.id,
            profissional_id: users.profissional_id,
          });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "23505"
        ) {
          response.status(409).json({
            message: "Esse perfil já está vinculado a outra conta.",
          });
          return;
        }
        throw error;
      }

      if (!updated) {
        const [target] = await db
          .select({ id: users.id })
          .from(users)
          .where(
            and(
              eq(users.id, userId),
              eq(users.role, "profissional"),
            ),
          )
          .limit(1);
        response.status(target ? 400 : 404).json({
          message: target
            ? "O perfil selecionado não existe ou está inativo."
            : "Conta profissional não encontrada.",
        });
        return;
      }

      response.json({ user: updated });
    }),
  );

  router.delete(
    "/users/:userId",
    requireAuth,
    requireAdmin,
    asyncHandler(async (request, response) => {
      const { userId } = request.params;
      if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(userId)) {
        response.status(400).json({ message: "Usuário inválido." });
        return;
      }

      const result = await db.transaction(async (transaction) => {
        const [target] = await transaction
          .select({
            id: users.id,
            nome: users.nome,
            role: users.role,
            profissional_id: users.profissional_id,
          })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);

        if (!target) {
          return "not_found";
        }
        if (target.role !== "profissional") {
          return "forbidden";
        }

        if (target.profissional_id) {
          await transaction
            .update(profissionais)
            .set({ ativo: false })
            .where(eq(profissionais.id, target.profissional_id));
        }

        await transaction.delete(users).where(eq(users.id, target.id));
        return "deleted";
      });

      if (result === "not_found") {
        response.status(404).json({ message: "Usuário não encontrado." });
        return;
      }
      if (result === "forbidden") {
        response.status(403).json({
          message: "A conta administradora não pode ser excluída por aqui.",
        });
        return;
      }
      response.json({ ok: true });
    }),
  );

  router.delete(
    "/professionals/:professionalId",
    requireAuth,
    requireAdmin,
    asyncHandler(async (request, response) => {
      const { professionalId } = request.params;
      if (
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(professionalId)
      ) {
        response.status(400).json({ message: "Profissional inválida." });
        return;
      }

      const result = await db.transaction(async (transaction) => {
        const [target] = await transaction
          .select({
            id: profissionais.id,
          })
          .from(profissionais)
          .where(eq(profissionais.id, professionalId))
          .limit(1);

        if (!target) {
          return "not_found";
        }

        const matchingUser = await transaction
          .select({
            id: users.id,
          })
          .from(users)
          .where(eq(users.profissional_id, target.id))
          .limit(1);

        await transaction
          .update(profissionais)
          .set({ ativo: false })
          .where(eq(profissionais.id, target.id));

        if (matchingUser[0]) {
          await transaction
            .delete(users)
            .where(eq(users.id, matchingUser[0].id));
        }
        return "deleted";
      });

      if (result === "not_found") {
        response.status(404).json({
          message: "Profissional não encontrada.",
        });
        return;
      }
      response.json({ ok: true });
    }),
  );

  return router;
}
