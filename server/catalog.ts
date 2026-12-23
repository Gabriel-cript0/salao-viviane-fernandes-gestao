import { and, eq, ilike, or, sql } from "drizzle-orm";
import { Router, type Request, type Response } from "express";

import { requireAdmin, requireAuth } from "./auth";
import { db } from "./database";
import {
  agendamento_produtos,
  agendamentos,
  clientes,
  produtos,
  servicos,
} from "./database/schema";

type CatalogRecord = Record<string, unknown>;

function bodyRecord(request: Request): CatalogRecord | null {
  return request.body && typeof request.body === "object"
    ? (request.body as CatalogRecord)
    : null;
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const cleaned = value.trim();
  return cleaned || null;
}

function parseMoney(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isUuid(value: string): boolean {
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function normalizeClientPhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

function phoneIsValid(phone: string): boolean {
  const digits = normalizeClientPhone(phone);
  return digits.length >= 10 && digits.length <= 13;
}

function validEmail(value: string | null): boolean {
  return (
    value === null ||
    (value.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
  );
}

function validPercent(value: number | null): value is number {
  return value !== null && value >= 0 && value <= 100;
}

function validPositiveAmount(value: number | null): value is number {
  return value !== null && value <= 99_999_999.99;
}

function sendConflictOrError(
  error: unknown,
  response: Response,
  next: (error?: unknown) => void,
  message: string,
): void {
  if (isUniqueViolation(error)) {
    response.status(409).json({ message });
    return;
  }
  next(error);
}

export function createCatalogRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/clients", async (request, response, next) => {
    try {
      const filters = [];
      const user = request.authUser;
      const staffView = user?.role !== "admin";
      if (staffView) {
        filters.push(eq(clientes.ativo, true));
      } else {
        const status = request.query.status;
        if (status === "active") {
          filters.push(eq(clientes.ativo, true));
        } else if (status === "inactive") {
          filters.push(eq(clientes.ativo, false));
        }
      }

      const search =
        typeof request.query.search === "string"
          ? request.query.search.trim()
          : "";
      if (search) {
        const searchFilter = or(
          ilike(clientes.nome, `%${search}%`),
          ilike(clientes.telefone, `%${search}%`),
        );
        if (searchFilter) filters.push(searchFilter);
      }

      const list = staffView
        ? await db
            .select({
              id: clientes.id,
              nome: clientes.nome,
              telefone: clientes.telefone,
            })
            .from(clientes)
            .where(filters.length ? and(...filters) : undefined)
            .orderBy(clientes.nome)
        : await db
            .select()
            .from(clientes)
            .where(filters.length ? and(...filters) : undefined)
            .orderBy(clientes.nome);

      response.json({ clients: list });
    } catch (error) {
      next(error);
    }
  });

  router.get(
    "/clients/:clientId/history",
    requireAdmin,
    async (request, response, next) => {
      try {
        const clientId = request.params.clientId;
        if (!isUuid(clientId)) {
          response.status(400).json({ message: "Identificador de cliente inválido." });
          return;
        }

        const [client] = await db
          .select({ id: clientes.id })
          .from(clientes)
          .where(eq(clientes.id, clientId))
          .limit(1);
        if (!client) {
          response.status(404).json({ message: "Cliente não encontrado." });
          return;
        }

        const [summary] = await db
          .select({
            visitas: sql<number>`count(*)::int`,
            ultima_visita: sql<string | null>`max(${agendamentos.data})`,
            total_gasto: sql<string>`coalesce(sum(${agendamentos.valor_total}), 0)`,
          })
          .from(agendamentos)
          .where(
            and(
              eq(agendamentos.cliente_id, clientId),
              eq(agendamentos.status, "concluido"),
            ),
          );
        const visits = await db
          .select({
            id: agendamentos.id,
            data: agendamentos.data,
            hora_inicio: agendamentos.hora_inicio,
            hora_fim: agendamentos.hora_fim,
            valor_total: agendamentos.valor_total,
          })
          .from(agendamentos)
          .where(
            and(
              eq(agendamentos.cliente_id, clientId),
              eq(agendamentos.status, "concluido"),
            ),
          )
          .orderBy(sql`${agendamentos.data} desc`, agendamentos.hora_inicio);

        response.json({
          history: {
            visitas: Number(summary?.visitas ?? 0),
            ultima_visita: summary?.ultima_visita ?? null,
            total_gasto: Number(summary?.total_gasto ?? 0),
            atendimentos: visits.map((visit) => ({
              ...visit,
              valor_total: Number(visit.valor_total),
            })),
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/clients", requireAdmin, async (request, response, next) => {
    const body = bodyRecord(request);
    const nome = cleanText(body?.nome);
    const telefone = cleanText(body?.telefone);
    const email = cleanText(body?.email);
    const nascimento = body?.data_nascimento;
    const observacoes = cleanText(body?.observacoes);
    if (
      !nome ||
      nome.length > 150 ||
      !telefone ||
      !phoneIsValid(telefone) ||
      !validEmail(email) ||
      (nascimento !== undefined &&
        nascimento !== null &&
        nascimento !== "" &&
        !isValidDate(nascimento)) ||
      (observacoes?.length ?? 0) > 5000
    ) {
      response.status(400).json({ message: "Informe nome, telefone e dados válidos para a cliente." });
      return;
    }

    try {
      const [created] = await db
        .insert(clientes)
        .values({
          nome,
          telefone,
          email,
          data_nascimento:
            typeof nascimento === "string" && nascimento ? nascimento : null,
          observacoes,
          ativo: typeof body?.ativo === "boolean" ? body.ativo : true,
        })
        .returning();
      response.status(201).json({ client: created });
    } catch (error) {
      next(error);
    }
  });

  router.patch(
    "/clients/:clientId",
    requireAdmin,
    async (request, response, next) => {
      const clientId = request.params.clientId;
      if (!isUuid(clientId)) {
        response.status(400).json({ message: "Identificador de cliente inválido." });
        return;
      }

      const body = bodyRecord(request);
      if (!body) {
        response.status(400).json({ message: "Informe os dados da cliente." });
        return;
      }
      const changes: Partial<typeof clientes.$inferInsert> = {};
      if ("nome" in body) {
        const nome = cleanText(body.nome);
        if (!nome || nome.length > 150) {
          response.status(400).json({ message: "Informe um nome válido." });
          return;
        }
        changes.nome = nome;
      }
      if ("telefone" in body) {
        const telefone = cleanText(body.telefone);
        if (!telefone || !phoneIsValid(telefone)) {
          response.status(400).json({ message: "Informe um telefone válido." });
          return;
        }
        changes.telefone = telefone;
      }
      if ("email" in body) {
        const email = cleanText(body.email);
        if (!validEmail(email)) {
          response.status(400).json({ message: "Informe um e-mail válido." });
          return;
        }
        changes.email = email;
      }
      if ("data_nascimento" in body) {
        const value = body.data_nascimento;
        if (value !== null && value !== "" && !isValidDate(value)) {
          response.status(400).json({ message: "Informe uma data de nascimento válida." });
          return;
        }
        changes.data_nascimento = typeof value === "string" && value ? value : null;
      }
      if ("observacoes" in body) {
        const value = cleanText(body.observacoes);
        if ((value?.length ?? 0) > 5000) {
          response.status(400).json({ message: "As observações são muito longas." });
          return;
        }
        changes.observacoes = value;
      }
      if ("ativo" in body) {
        if (typeof body.ativo !== "boolean") {
          response.status(400).json({ message: "Informe um status válido." });
          return;
        }
        changes.ativo = body.ativo;
      }
      if (!Object.keys(changes).length) {
        response.status(400).json({ message: "Nenhuma alteração informada." });
        return;
      }

      try {
        const [updated] = await db
          .update(clientes)
          .set(changes)
          .where(eq(clientes.id, clientId))
          .returning();
        if (!updated) {
          response.status(404).json({ message: "Cliente não encontrado." });
          return;
        }
        response.json({ client: updated });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    "/clients/:clientId",
    requireAdmin,
    async (request, response, next) => {
      try {
        const clientId = request.params.clientId;
        if (!isUuid(clientId)) {
          response.status(400).json({ message: "Identificador de cliente inválido." });
          return;
        }
        const [updated] = await db
          .update(clientes)
          .set({ ativo: false })
          .where(eq(clientes.id, clientId))
          .returning({ id: clientes.id });
        if (!updated) {
          response.status(404).json({ message: "Cliente não encontrado." });
          return;
        }
        response.json({ ok: true });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/services", async (request, response, next) => {
    try {
      const staffView = request.authUser?.role !== "admin";
      const status = request.query.status;
      const search =
        typeof request.query.search === "string"
          ? request.query.search.trim()
          : "";
      const filters = [];
      if (staffView || status === "active") {
        filters.push(eq(servicos.ativo, true));
      } else if (status === "inactive") {
        filters.push(eq(servicos.ativo, false));
      }
      if (search) {
        filters.push(ilike(servicos.nome, `%${search}%`));
      }

      const list = staffView
        ? await db
            .select({
              id: servicos.id,
              nome: servicos.nome,
              categoria: servicos.categoria,
              duracao_minutos: servicos.duracao_minutos,
              preco: servicos.preco,
              ativo: servicos.ativo,
            })
            .from(servicos)
            .where(filters.length ? and(...filters) : undefined)
            .orderBy(servicos.nome)
        : await db
            .select()
            .from(servicos)
            .where(filters.length ? and(...filters) : undefined)
            .orderBy(servicos.nome);
      response.json({
        services: list.map((service) => ({
          ...service,
          preco: Number(service.preco),
          ...("comissao_padrao" in service
            ? { comissao_padrao: Number(service.comissao_padrao) }
            : {}),
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/services", requireAdmin, async (request, response, next) => {
    const body = bodyRecord(request);
    const nome = cleanText(body?.nome);
    const categoria = cleanText(body?.categoria);
    const duracao = Number(body?.duracao_minutos);
    const preco = parseMoney(body?.preco);
    const comissao = body?.comissao_padrao === "" || body?.comissao_padrao == null
      ? 0
      : Number(body.comissao_padrao);
    if (
      !nome ||
      nome.length > 150 ||
      (categoria?.length ?? 0) > 100 ||
      !Number.isInteger(duracao) ||
      duracao < 1 ||
      duracao > 1440 ||
      !validPositiveAmount(preco) ||
      !validPercent(comissao)
    ) {
      response.status(400).json({ message: "Preencha nome, duração, preço e comissão válidos." });
      return;
    }
    try {
      const [created] = await db
        .insert(servicos)
        .values({
          nome,
          categoria,
          duracao_minutos: duracao,
          preco: preco.toFixed(2),
          comissao_padrao: comissao.toFixed(2),
          ativo: typeof body?.ativo === "boolean" ? body.ativo : true,
        })
        .returning();
      response.status(201).json({
        service: { ...created, preco: Number(created.preco), comissao_padrao: Number(created.comissao_padrao) },
      });
    } catch (error) {
      sendConflictOrError(error, response, next, "Já existe um serviço com esse nome.");
    }
  });

  router.patch(
    "/services/:serviceId",
    requireAdmin,
    async (request, response, next) => {
      const serviceId = request.params.serviceId;
      if (!isUuid(serviceId)) {
        response.status(400).json({ message: "Identificador de serviço inválido." });
        return;
      }
      const body = bodyRecord(request);
      if (!body) {
        response.status(400).json({ message: "Informe os dados do serviço." });
        return;
      }
      const changes: Partial<typeof servicos.$inferInsert> = {};
      if ("nome" in body) {
        const nome = cleanText(body.nome);
        if (!nome || nome.length > 150) {
          response.status(400).json({ message: "Informe um nome válido." });
          return;
        }
        changes.nome = nome;
      }
      if ("categoria" in body) {
        const categoria = cleanText(body.categoria);
        if ((categoria?.length ?? 0) > 100) {
          response.status(400).json({ message: "A categoria é muito longa." });
          return;
        }
        changes.categoria = categoria;
      }
      if ("duracao_minutos" in body) {
        const duracao = Number(body.duracao_minutos);
        if (!Number.isInteger(duracao) || duracao < 1 || duracao > 1440) {
          response.status(400).json({ message: "Informe uma duração válida." });
          return;
        }
        changes.duracao_minutos = duracao;
      }
      if ("preco" in body) {
        const preco = parseMoney(body.preco);
        if (!validPositiveAmount(preco)) {
          response.status(400).json({ message: "Informe um preço válido." });
          return;
        }
        changes.preco = preco.toFixed(2);
      }
      if ("comissao_padrao" in body) {
        const comissao = body.comissao_padrao === "" || body.comissao_padrao == null
          ? 0
          : Number(body.comissao_padrao);
        if (!validPercent(comissao)) {
          response.status(400).json({ message: "Informe uma comissão de 0 a 100%." });
          return;
        }
        changes.comissao_padrao = comissao.toFixed(2);
      }
      if ("ativo" in body) {
        if (typeof body.ativo !== "boolean") {
          response.status(400).json({ message: "Informe um status válido." });
          return;
        }
        changes.ativo = body.ativo;
      }
      if (!Object.keys(changes).length) {
        response.status(400).json({ message: "Nenhuma alteração informada." });
        return;
      }
      try {
        const [updated] = await db
          .update(servicos)
          .set(changes)
          .where(eq(servicos.id, serviceId))
          .returning();
        if (!updated) {
          response.status(404).json({ message: "Serviço não encontrado." });
          return;
        }
        response.json({
          service: { ...updated, preco: Number(updated.preco), comissao_padrao: Number(updated.comissao_padrao) },
        });
      } catch (error) {
        sendConflictOrError(error, response, next, "Já existe um serviço com esse nome.");
      }
    },
  );

  router.delete(
    "/services/:serviceId",
    requireAdmin,
    async (request, response, next) => {
      try {
        const serviceId = request.params.serviceId;
        if (!isUuid(serviceId)) {
          response.status(400).json({ message: "Identificador de serviço inválido." });
          return;
        }
        const [updated] = await db
          .update(servicos)
          .set({ ativo: false })
          .where(eq(servicos.id, serviceId))
          .returning({ id: servicos.id });
        if (!updated) {
          response.status(404).json({ message: "Serviço não encontrado." });
          return;
        }
        response.json({ ok: true });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/products", async (request, response, next) => {
    try {
      const staffView = request.authUser?.role !== "admin";
      const status = request.query.status;
      const search =
        typeof request.query.search === "string"
          ? request.query.search.trim()
          : "";
      const filters = [];
      if (staffView || status === "active") {
        filters.push(eq(produtos.ativo, true));
      } else if (status === "inactive") {
        filters.push(eq(produtos.ativo, false));
      }
      if (search) {
        filters.push(ilike(produtos.nome, `%${search}%`));
      }

      const list = staffView
        ? await db
            .select({
              id: produtos.id,
              nome: produtos.nome,
              marca: produtos.marca,
              categoria: produtos.categoria,
              preco_venda: produtos.preco_venda,
              quantidade_estoque: produtos.quantidade_estoque,
              estoque_controlado: produtos.estoque_controlado,
              ativo: produtos.ativo,
            })
            .from(produtos)
            .where(filters.length ? and(...filters) : undefined)
            .orderBy(produtos.nome)
        : await db
            .select()
            .from(produtos)
            .where(filters.length ? and(...filters) : undefined)
            .orderBy(produtos.nome);
      response.json({
        products: list.map((product) => ({
          ...product,
          preco_venda: Number(product.preco_venda),
          ...("preco_custo" in product
            ? { preco_custo: product.preco_custo === null ? null : Number(product.preco_custo) }
            : {}),
          ...("comissao_venda" in product
            ? { comissao_venda: Number(product.comissao_venda) }
            : {}),
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/products", requireAdmin, async (request, response, next) => {
    const body = bodyRecord(request);
    const nome = cleanText(body?.nome);
    const marca = cleanText(body?.marca);
    const categoria = cleanText(body?.categoria);
    const precoVenda = parseMoney(body?.preco_venda);
    const precoCusto = parseMoney(body?.preco_custo);
    const quantidade =
      body?.quantidade_estoque === "" || body?.quantidade_estoque == null
        ? 0
        : Number(body.quantidade_estoque);
    const comissao = body?.comissao_venda === "" || body?.comissao_venda == null
      ? 0
      : Number(body.comissao_venda);
    if (
      !nome ||
      nome.length > 150 ||
      (marca?.length ?? 0) > 100 ||
      (categoria?.length ?? 0) > 100 ||
      !validPositiveAmount(precoVenda) ||
      (body?.preco_custo !== "" && body?.preco_custo != null && !validPositiveAmount(precoCusto)) ||
      !Number.isInteger(quantidade) ||
      quantidade < 0 ||
      !validPercent(comissao)
    ) {
      response.status(400).json({ message: "Preencha nome, preços, estoque e comissão válidos." });
      return;
    }
    try {
      const [created] = await db
        .insert(produtos)
        .values({
          nome,
          marca,
          categoria,
          preco_venda: precoVenda.toFixed(2),
          preco_custo: precoCusto === null ? null : precoCusto.toFixed(2),
          quantidade_estoque: quantidade,
          estoque_controlado:
            typeof body?.estoque_controlado === "boolean"
              ? body.estoque_controlado
              : body?.quantidade_estoque !== "" &&
                body?.quantidade_estoque != null,
          comissao_venda: comissao.toFixed(2),
          ativo: typeof body?.ativo === "boolean" ? body.ativo : true,
        })
        .returning();
      response.status(201).json({
        product: {
          ...created,
          preco_venda: Number(created.preco_venda),
          preco_custo: created.preco_custo === null ? null : Number(created.preco_custo),
          comissao_venda: Number(created.comissao_venda),
        },
      });
    } catch (error) {
      sendConflictOrError(error, response, next, "Já existe um produto com esse nome.");
    }
  });

  router.patch(
    "/products/:productId",
    requireAdmin,
    async (request, response, next) => {
      const productId = request.params.productId;
      if (!isUuid(productId)) {
        response.status(400).json({ message: "Identificador de produto inválido." });
        return;
      }
      const body = bodyRecord(request);
      if (!body) {
        response.status(400).json({ message: "Informe os dados do produto." });
        return;
      }
      const changes: Partial<typeof produtos.$inferInsert> = {};
      if ("nome" in body) {
        const nome = cleanText(body.nome);
        if (!nome || nome.length > 150) {
          response.status(400).json({ message: "Informe um nome válido." });
          return;
        }
        changes.nome = nome;
      }
      for (const field of ["marca", "categoria"] as const) {
        if (field in body) {
          const value = cleanText(body[field]);
          if ((value?.length ?? 0) > 100) {
            response.status(400).json({ message: "Marca ou categoria muito longa." });
            return;
          }
          changes[field] = value;
        }
      }
      if ("preco_venda" in body) {
        const value = parseMoney(body.preco_venda);
        if (!validPositiveAmount(value)) {
          response.status(400).json({ message: "Informe um preço de venda válido." });
          return;
        }
        changes.preco_venda = value.toFixed(2);
      }
      if ("preco_custo" in body) {
        const value = parseMoney(body.preco_custo);
        if (body.preco_custo !== "" && body.preco_custo != null && !validPositiveAmount(value)) {
          response.status(400).json({ message: "Informe um preço de custo válido." });
          return;
        }
        changes.preco_custo = value === null ? null : value.toFixed(2);
      }
      if ("quantidade_estoque" in body) {
        const value = Number(body.quantidade_estoque);
        if (!Number.isInteger(value) || value < 0) {
          response.status(400).json({ message: "Informe um estoque inteiro não negativo." });
          return;
        }
        changes.quantidade_estoque = value;
      }
      if ("estoque_controlado" in body) {
        if (typeof body.estoque_controlado !== "boolean") {
          response.status(400).json({ message: "Informe se o estoque deve ser controlado." });
          return;
        }
        changes.estoque_controlado = body.estoque_controlado;
      }
      if ("comissao_venda" in body) {
        const value = body.comissao_venda === "" || body.comissao_venda == null
          ? 0
          : Number(body.comissao_venda);
        if (!validPercent(value)) {
          response.status(400).json({ message: "Informe uma comissão de 0 a 100%." });
          return;
        }
        changes.comissao_venda = value.toFixed(2);
      }
      if ("ativo" in body) {
        if (typeof body.ativo !== "boolean") {
          response.status(400).json({ message: "Informe um status válido." });
          return;
        }
        changes.ativo = body.ativo;
      }
      if (!Object.keys(changes).length) {
        response.status(400).json({ message: "Nenhuma alteração informada." });
        return;
      }
      try {
        const outcome = await db.transaction(async (tx) => {
          const [current] = await tx
            .select({ estoque_controlado: produtos.estoque_controlado })
            .from(produtos)
            .where(eq(produtos.id, productId))
            .for("update")
            .limit(1);
          if (!current) return { kind: "missing" as const };

          if (
            "estoque_controlado" in body &&
            body.estoque_controlado !== current.estoque_controlado
          ) {
            const [completedUse] = await tx
              .select({ id: agendamento_produtos.id })
              .from(agendamento_produtos)
              .innerJoin(
                agendamentos,
                eq(
                  agendamento_produtos.agendamento_id,
                  agendamentos.id,
                ),
              )
              .where(
                and(
                  eq(agendamento_produtos.produto_id, productId),
                  eq(agendamentos.status, "concluido"),
                ),
              )
              .limit(1);
            if (completedUse) return { kind: "has-history" as const };
          }

          const [updated] = await tx
            .update(produtos)
            .set(changes)
            .where(eq(produtos.id, productId))
            .returning();
          return updated
            ? { kind: "updated" as const, product: updated }
            : { kind: "missing" as const };
        });
        if (outcome.kind === "missing") {
          response.status(404).json({ message: "Produto não encontrado." });
          return;
        }
        if (outcome.kind === "has-history") {
          response.status(409).json({
            message:
              "Não é possível alterar o controle de estoque após concluir vendas deste produto.",
          });
          return;
        }
        const updated = outcome.product;
        response.json({
          product: {
            ...updated,
            preco_venda: Number(updated.preco_venda),
            preco_custo: updated.preco_custo === null ? null : Number(updated.preco_custo),
            comissao_venda: Number(updated.comissao_venda),
          },
        });
      } catch (error) {
        sendConflictOrError(error, response, next, "Já existe um produto com esse nome.");
      }
    },
  );

  router.delete(
    "/products/:productId",
    requireAdmin,
    async (request, response, next) => {
      try {
        const productId = request.params.productId;
        if (!isUuid(productId)) {
          response.status(400).json({ message: "Identificador de produto inválido." });
          return;
        }
        const [updated] = await db
          .update(produtos)
          .set({ ativo: false })
          .where(eq(produtos.id, productId))
          .returning({ id: produtos.id });
        if (!updated) {
          response.status(404).json({ message: "Produto não encontrado." });
          return;
        }
        response.json({ ok: true });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
