import {
  and,
  eq,
  gte,
  gt,
  inArray,
  lt,
  ne,
  sql,
} from "drizzle-orm";
import { Router, type Request } from "express";

import { requireAuth } from "./auth";
import { db } from "./database";
import {
  agendamento_produtos,
  agendamento_servicos,
  agendamentos,
  bloqueios_agenda,
  clientes,
  profissionais,
  produtos,
  servicos,
} from "./database/schema";

type JsonRecord = Record<string, unknown>;

interface AgendamentoInput {
  cliente_id?: string;
  cliente_novo?: { nome: string; telefone: string; observacoes: string | null };
  profissional_id: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status: "agendado" | "concluido" | "cancelado";
  observacoes: string | null;
  servicos: Array<{ servico_id: string; preco_cobrado?: number }>;
  produtos: Array<{
    produto_id: string;
    quantidade: number;
    preco_unitario?: number;
  }>;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

class RouteError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
  );
}

function parseMoney(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) &&
    parsed >= 0 &&
    parsed <= 99_999_999.99
    ? parsed
    : undefined;
}

function parseInput(
  body: JsonRecord,
  existing?: typeof agendamentos.$inferSelect,
): AgendamentoInput {
  const professionalId =
    body.profissional_id === undefined
      ? existing?.profissional_id
      : body.profissional_id;
  const date = body.data === undefined ? existing?.data : body.data;
  const start = body.hora_inicio === undefined
    ? existing?.hora_inicio
    : body.hora_inicio;
  const end = body.hora_fim === undefined ? existing?.hora_fim : body.hora_fim;
  const status = body.status === undefined ? existing?.status : body.status;
  const notes =
    body.observacoes === undefined
      ? existing?.observacoes ?? null
      : body.observacoes;

  const parsedDate =
    typeof date === "string" ? new Date(`${date}T00:00:00.000Z`) : null;
  if (
    !isUuid(professionalId) ||
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !parsedDate ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date ||
    typeof start !== "string" ||
    typeof end !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(start) ||
    !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(end) ||
    timeSeconds(end) <= timeSeconds(start) ||
    !["agendado", "concluido", "cancelado"].includes(String(status)) ||
    (notes !== null && typeof notes !== "string")
    ||
    (typeof notes === "string" && notes.length > 5000)
  ) {
    throw new RouteError("Informe data, horários, profissional e status válidos.", 400);
  }

  let newClient: AgendamentoInput["cliente_novo"];
  if (body.cliente_novo !== undefined) {
    if (!isRecord(body.cliente_novo)) {
      throw new RouteError("Informe os dados válidos da nova cliente.", 400);
    }
    const name =
      typeof body.cliente_novo.nome === "string"
        ? body.cliente_novo.nome.trim()
        : "";
    const phone =
      typeof body.cliente_novo.telefone === "string"
        ? body.cliente_novo.telefone.trim()
        : "";
    const observations =
      typeof body.cliente_novo.observacoes === "string"
        ? body.cliente_novo.observacoes.trim()
        : null;
    const digits = phone.replace(/\D/g, "");
    if (
      !name ||
      name.length > 150 ||
      digits.length < 10 ||
      digits.length > 13 ||
      (observations?.length ?? 0) > 5000
    ) {
      throw new RouteError("Informe nome e telefone válidos para a nova cliente.", 400);
    }
    newClient = { nome: name, telefone: phone, observacoes: observations };
  }

  const clientId =
    body.cliente_id === undefined ? existing?.cliente_id : body.cliente_id;
  if (body.cliente_novo === undefined && !isUuid(clientId)) {
    throw new RouteError("Selecione uma cliente válida.", 400);
  }

  const serviceValues =
    body.servicos === undefined
      ? undefined
      : Array.isArray(body.servicos)
        ? body.servicos
        : null;
  const productValues =
    body.produtos === undefined
      ? undefined
      : Array.isArray(body.produtos)
        ? body.produtos
        : null;
  if (serviceValues === null || productValues === null) {
    throw new RouteError("A lista de serviços ou produtos é inválida.", 400);
  }

  const services = serviceValues?.map((value) => {
    if (!isRecord(value) || !isUuid(value.servico_id)) {
      throw new RouteError("Foi informado um serviço inválido.", 400);
    }
    const price = parseMoney(value.preco_cobrado);
    if (value.preco_cobrado !== undefined && price === undefined) {
      throw new RouteError("O preço de um serviço é inválido.", 400);
    }
    return { servico_id: value.servico_id, preco_cobrado: price };
  });

  const products = productValues?.map((value) => {
    if (
      !isRecord(value) ||
      !isUuid(value.produto_id) ||
      !Number.isInteger(value.quantidade) ||
      Number(value.quantidade) <= 0 ||
      Number(value.quantidade) > 2_147_483_647
    ) {
      throw new RouteError("Foi informado um produto ou quantidade inválida.", 400);
    }
    const price = parseMoney(value.preco_unitario);
    if (value.preco_unitario !== undefined && price === undefined) {
      throw new RouteError("O preço de um produto é inválido.", 400);
    }
    return {
      produto_id: value.produto_id,
      quantidade: Number(value.quantidade),
      preco_unitario: price,
    };
  });

  return {
    cliente_id: body.cliente_novo === undefined ? String(clientId) : undefined,
    cliente_novo: newClient,
    profissional_id: professionalId,
    data: date,
    hora_inicio: start,
    hora_fim: end,
    status: status as AgendamentoInput["status"],
    observacoes: notes as string | null,
    servicos: services ?? [],
    produtos: products ?? [],
  };
}

function timeSeconds(value: string): number {
  const [hours, minutes, seconds = 0] = value.split(":").map(Number);
  return hours * 3600 + minutes * 60 + seconds;
}

function uniqueIds<T extends { servico_id?: string; produto_id?: string }>(
  lines: T[],
  key: "servico_id" | "produto_id",
): boolean {
  return new Set(lines.map((line) => line[key])).size === lines.length;
}

async function loadAppointment(id: string) {
  const [row] = await db
    .select({
      id: agendamentos.id,
      cliente_id: agendamentos.cliente_id,
      profissional_id: agendamentos.profissional_id,
      data: agendamentos.data,
      hora_inicio: agendamentos.hora_inicio,
      hora_fim: agendamentos.hora_fim,
      status: agendamentos.status,
      observacoes: agendamentos.observacoes,
      valor_total: agendamentos.valor_total,
      criado_em: agendamentos.criado_em,
      atualizado_em: agendamentos.atualizado_em,
      cliente: {
        id: clientes.id,
        nome: clientes.nome,
        telefone: clientes.telefone,
      },
      profissional: {
        id: profissionais.id,
        nome: profissionais.nome,
        cor_agenda: profissionais.cor_agenda,
        porcentagem_comissao: profissionais.porcentagem_comissao,
        horario_inicio: profissionais.horario_inicio,
        horario_fim: profissionais.horario_fim,
        ativo: profissionais.ativo,
        criado_em: profissionais.criado_em,
      },
    })
    .from(agendamentos)
    .innerJoin(clientes, eq(agendamentos.cliente_id, clientes.id))
    .innerJoin(
      profissionais,
      eq(agendamentos.profissional_id, profissionais.id),
    )
    .where(eq(agendamentos.id, id))
    .limit(1);
  if (!row) return null;

  const [serviceLines, productLines] = await Promise.all([
    db
      .select({
        servico_id: agendamento_servicos.servico_id,
        preco_cobrado: agendamento_servicos.preco_cobrado,
        servico: {
          id: servicos.id,
          nome: servicos.nome,
          categoria: servicos.categoria,
          duracao_minutos: servicos.duracao_minutos,
          preco: servicos.preco,
          ativo: servicos.ativo,
        },
      })
      .from(agendamento_servicos)
      .innerJoin(
        servicos,
        eq(agendamento_servicos.servico_id, servicos.id),
      )
      .where(eq(agendamento_servicos.agendamento_id, id)),
    db
      .select({
        produto_id: agendamento_produtos.produto_id,
        quantidade: agendamento_produtos.quantidade,
        preco_unitario: agendamento_produtos.preco_unitario,
        produto: {
          id: produtos.id,
          nome: produtos.nome,
          marca: produtos.marca,
          categoria: produtos.categoria,
          preco_venda: produtos.preco_venda,
          quantidade_estoque: produtos.quantidade_estoque,
          estoque_controlado: produtos.estoque_controlado,
          ativo: produtos.ativo,
        },
      })
      .from(agendamento_produtos)
      .innerJoin(
        produtos,
        eq(agendamento_produtos.produto_id, produtos.id),
      )
      .where(eq(agendamento_produtos.agendamento_id, id)),
  ]);

  return {
    ...row,
    valor_total: Number(row.valor_total),
    profissional: {
      ...row.profissional,
      porcentagem_comissao: Number(row.profissional.porcentagem_comissao),
    },
    servicos: serviceLines.map((line) => ({
      ...line,
      preco_cobrado: Number(line.preco_cobrado),
      servico: {
        ...line.servico,
        preco: Number(line.servico.preco),
      },
    })),
    produtos: productLines.map((line) => ({
      ...line,
      preco_unitario: Number(line.preco_unitario),
      produto: {
        ...line.produto,
        preco_venda: Number(line.produto.preco_venda),
      },
    })),
  };
}

export function createAgendaRouter(): Router {
  const router = Router();

  router.use(requireAuth);

  router.get("/", async (request, response, next) => {
    try {
      const user = request.authUser;
      if (user?.role !== "admin" && !user?.profissional_id) {
        response.status(409).json({
          message:
            "Seu acesso ainda não está vinculado a um perfil profissional. Peça à administradora para vincular seu perfil.",
        });
        return;
      }
      if (user?.role !== "admin" && user?.profissional_id) {
        const [professional] = await db
          .select({ id: profissionais.id })
          .from(profissionais)
          .where(
            and(
              eq(profissionais.id, user.profissional_id),
              eq(profissionais.ativo, true),
            ),
          )
          .limit(1);
        if (!professional) {
          response.status(409).json({
            message:
              "Seu perfil profissional está inativo. Peça à administradora para revisar seu vínculo.",
          });
          return;
        }
      }

      const appointmentFilters =
        user?.role === "admin"
          ? []
          : [eq(agendamentos.profissional_id, user!.profissional_id!)];
      const blockFilters =
        user?.role === "admin"
          ? []
          : [eq(bloqueios_agenda.profissional_id, user!.profissional_id!)];

      const ids = await db
        .select({
          id: agendamentos.id,
          cliente_id: agendamentos.cliente_id,
          profissional_id: agendamentos.profissional_id,
          data: agendamentos.data,
          hora_inicio: agendamentos.hora_inicio,
          hora_fim: agendamentos.hora_fim,
          status: agendamentos.status,
          observacoes: agendamentos.observacoes,
          valor_total: agendamentos.valor_total,
          criado_em: agendamentos.criado_em,
          atualizado_em: agendamentos.atualizado_em,
          cliente: {
            id: clientes.id,
            nome: clientes.nome,
            telefone: clientes.telefone,
          },
          profissional: {
            id: profissionais.id,
            nome: profissionais.nome,
            cor_agenda: profissionais.cor_agenda,
            porcentagem_comissao: profissionais.porcentagem_comissao,
            horario_inicio: profissionais.horario_inicio,
            horario_fim: profissionais.horario_fim,
            ativo: profissionais.ativo,
            criado_em: profissionais.criado_em,
          },
        })
        .from(agendamentos)
        .innerJoin(clientes, eq(agendamentos.cliente_id, clientes.id))
        .innerJoin(
          profissionais,
          eq(agendamentos.profissional_id, profissionais.id),
        )
        .where(
          appointmentFilters.length ? and(...appointmentFilters) : undefined,
        )
        .orderBy(agendamentos.data, agendamentos.hora_inicio);
      const appointmentIds = ids.map(({ id }) => id);
      const [serviceLines, productLines] = appointmentIds.length
        ? await Promise.all([
            db
              .select({
                agendamento_id: agendamento_servicos.agendamento_id,
                servico_id: agendamento_servicos.servico_id,
                preco_cobrado: agendamento_servicos.preco_cobrado,
                servico: {
                  id: servicos.id,
                  nome: servicos.nome,
                  categoria: servicos.categoria,
                  duracao_minutos: servicos.duracao_minutos,
                  preco: servicos.preco,
                  ativo: servicos.ativo,
                },
              })
              .from(agendamento_servicos)
              .innerJoin(
                servicos,
                eq(agendamento_servicos.servico_id, servicos.id),
              )
              .where(inArray(agendamento_servicos.agendamento_id, appointmentIds)),
            db
              .select({
                agendamento_id: agendamento_produtos.agendamento_id,
                produto_id: agendamento_produtos.produto_id,
                quantidade: agendamento_produtos.quantidade,
                preco_unitario: agendamento_produtos.preco_unitario,
                produto: {
                  id: produtos.id,
                  nome: produtos.nome,
                  marca: produtos.marca,
                  categoria: produtos.categoria,
                  preco_venda: produtos.preco_venda,
                  quantidade_estoque: produtos.quantidade_estoque,
                  estoque_controlado: produtos.estoque_controlado,
                  ativo: produtos.ativo,
                },
              })
              .from(agendamento_produtos)
              .innerJoin(
                produtos,
                eq(agendamento_produtos.produto_id, produtos.id),
              )
              .where(inArray(agendamento_produtos.agendamento_id, appointmentIds)),
          ])
        : [[], []];
      const servicesByAppointment = new Map<string, typeof serviceLines>();
      for (const line of serviceLines) {
        const lines = servicesByAppointment.get(line.agendamento_id) ?? [];
        lines.push(line);
        servicesByAppointment.set(line.agendamento_id, lines);
      }
      const productsByAppointment = new Map<string, typeof productLines>();
      for (const line of productLines) {
        const lines = productsByAppointment.get(line.agendamento_id) ?? [];
        lines.push(line);
        productsByAppointment.set(line.agendamento_id, lines);
      }
      const appointments = ids.map((row) => ({
        ...row,
        valor_total: Number(row.valor_total),
        profissional: {
          ...row.profissional,
          porcentagem_comissao: Number(row.profissional.porcentagem_comissao),
        },
        servicos: (servicesByAppointment.get(row.id) ?? []).map((line) => ({
            ...line,
            preco_cobrado: Number(line.preco_cobrado),
            servico: { ...line.servico, preco: Number(line.servico.preco) },
          })),
        produtos: (productsByAppointment.get(row.id) ?? []).map((line) => ({
            ...line,
            preco_unitario: Number(line.preco_unitario),
            produto: {
              ...line.produto,
              preco_venda: Number(line.produto.preco_venda),
            },
          })),
      }));
      const blocks = await db
        .select()
        .from(bloqueios_agenda)
        .where(blockFilters.length ? and(...blockFilters) : undefined)
        .orderBy(bloqueios_agenda.data, bloqueios_agenda.hora_inicio);

      response.json({ appointments, blocks });
    } catch (error) {
      next(error);
    }
  });

  async function saveAppointment(
    request: Request,
    response: import("express").Response,
    next: (error?: unknown) => void,
    appointmentId?: string,
  ) {
    if (appointmentId !== undefined && !isUuid(appointmentId)) {
      response.status(400).json({ message: "Identificador de agendamento inválido." });
      return;
    }
    if (!isRecord(request.body)) {
      response.status(400).json({ message: "Informe os dados do agendamento." });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        const [existing] = appointmentId
          ? await tx
              .select()
              .from(agendamentos)
              .where(eq(agendamentos.id, appointmentId))
              .for("update")
              .limit(1)
          : [];
        if (appointmentId && !existing) {
          throw new RouteError("Agendamento não encontrado.", 404);
        }
        const user = request.authUser;
        if (
          existing &&
          user?.role !== "admin" &&
          existing.profissional_id !== user?.profissional_id
        ) {
          throw new RouteError("Você não pode alterar este agendamento.", 403);
        }

        const existingServices = existing
          ? await tx
              .select({
                servico_id: agendamento_servicos.servico_id,
                preco_cobrado: agendamento_servicos.preco_cobrado,
              })
              .from(agendamento_servicos)
              .where(eq(agendamento_servicos.agendamento_id, existing.id))
          : [];
        const existingProducts = existing
          ? await tx
              .select({
                produto_id: agendamento_produtos.produto_id,
                quantidade: agendamento_produtos.quantidade,
                preco_unitario: agendamento_produtos.preco_unitario,
              })
              .from(agendamento_produtos)
              .where(eq(agendamento_produtos.agendamento_id, existing.id))
          : [];
        const effectiveBody = {
          ...request.body,
          ...(existing && request.body.servicos === undefined
            ? {
                servicos: existingServices.map((item) => ({
                  servico_id: item.servico_id,
                  preco_cobrado: Number(item.preco_cobrado),
                })),
              }
            : {}),
          ...(existing && request.body.produtos === undefined
            ? {
                produtos: existingProducts.map((item) => ({
                  produto_id: item.produto_id,
                  quantidade: item.quantidade,
                  preco_unitario: Number(item.preco_unitario),
                })),
              }
            : {}),
        };
        const input = parseInput(effectiveBody, existing);
        if (
          user?.role !== "admin" &&
          (!user?.profissional_id ||
            input.profissional_id !== user.profissional_id)
        ) {
          throw new RouteError("Você só pode agendar para o seu próprio perfil.", 403);
        }
        if (
          input.servicos.length === 0 &&
          !existing
        ) {
          throw new RouteError("Adicione pelo menos um serviço ao agendamento.", 400);
        }
        if (
          !uniqueIds(input.servicos, "servico_id") ||
          !uniqueIds(input.produtos, "produto_id")
        ) {
          throw new RouteError("Não repita o mesmo serviço ou produto.", 400);
        }

        const [professional] = await tx
          .select({ id: profissionais.id })
          .from(profissionais)
          .where(
            and(
              eq(profissionais.id, input.profissional_id),
              eq(profissionais.ativo, true),
            ),
          )
          .for("update")
          .limit(1);
        if (!professional) {
          throw new RouteError("O perfil profissional não está ativo.", 400);
        }

        const clientId = input.cliente_novo
          ? (
              await tx
                .insert(clientes)
                .values({
                  nome: input.cliente_novo.nome,
                  telefone: input.cliente_novo.telefone,
                  observacoes: input.cliente_novo.observacoes,
                  ativo: true,
                })
                .returning({ id: clientes.id })
            )[0].id
          : input.cliente_id!;
        const [client] = await tx
          .select({ id: clientes.id, ativo: clientes.ativo })
          .from(clientes)
          .where(eq(clientes.id, clientId))
          .limit(1);
        if (!client || (!client.ativo && clientId !== existing?.cliente_id)) {
          throw new RouteError("A cliente selecionada não está ativa.", 400);
        }

        const serviceIds = input.servicos.map((item) => item.servico_id);
        const productIds = input.produtos.map((item) => item.produto_id);
        const [serviceRecords, productRecords] = await Promise.all([
          serviceIds.length
            ? tx
                .select({
                  id: servicos.id,
                  preco: servicos.preco,
                  ativo: servicos.ativo,
                })
                .from(servicos)
                .where(inArray(servicos.id, serviceIds))
            : Promise.resolve([]),
          productIds.length
            ? tx
                .select({
                  id: produtos.id,
                  preco_venda: produtos.preco_venda,
                  ativo: produtos.ativo,
                })
                .from(produtos)
                .where(inArray(produtos.id, productIds))
            : Promise.resolve([]),
        ]);
        if (
          serviceRecords.length !== serviceIds.length ||
          productRecords.length !== productIds.length
        ) {
          throw new RouteError("Um serviço ou produto não foi encontrado.", 400);
        }
        const existingServiceIds = new Set(
          existingServices.map((line) => line.servico_id),
        );
        const existingProductIds = new Set(
          existingProducts.map((line) => line.produto_id),
        );
        if (
          input.servicos.some(
            (line) =>
              !serviceRecords.find((record) => record.id === line.servico_id)
                ?.ativo &&
              !existingServiceIds.has(line.servico_id),
          ) ||
          input.produtos.some(
            (line) =>
              !productRecords.find((record) => record.id === line.produto_id)
                ?.ativo &&
              !existingProductIds.has(line.produto_id),
          )
        ) {
          throw new RouteError("Não é possível adicionar um item inativo.", 400);
        }

        const servicesWithPrice = input.servicos.map((line) => {
          const record = serviceRecords.find(
            (item) => item.id === line.servico_id,
          )!;
          return {
            servico_id: line.servico_id,
            preco_cobrado: roundMoney(
              user?.role === "admin" && line.preco_cobrado !== undefined
                ? line.preco_cobrado
                : Number(record.preco),
            ),
          };
        });
        const productsWithPrice = input.produtos.map((line) => {
          const record = productRecords.find(
            (item) => item.id === line.produto_id,
          )!;
          return {
            produto_id: line.produto_id,
            quantidade: line.quantidade,
            preco_unitario: roundMoney(
              user?.role === "admin" && line.preco_unitario !== undefined
                ? line.preco_unitario
                : Number(record.preco_venda),
            ),
          };
        });

        const productIdsToLock = Array.from(
          new Set([
            ...existingProducts.map((item) => item.produto_id),
            ...productsWithPrice.map((item) => item.produto_id),
          ]),
        );
        if (productIdsToLock.length) {
          const stockProducts = await tx
            .select({
              id: produtos.id,
              nome: produtos.nome,
              quantidade_estoque: produtos.quantidade_estoque,
              estoque_controlado: produtos.estoque_controlado,
            })
            .from(produtos)
            .where(inArray(produtos.id, productIdsToLock))
            .for("update");
          const oldQuantities = new Map(
            existingProducts.map((item) => [item.produto_id, item.quantidade]),
          );
          const newQuantities = new Map(
            productsWithPrice.map((item) => [
              item.produto_id,
              item.quantidade,
            ]),
          );
          for (const product of stockProducts) {
            if (!product.estoque_controlado) continue;
            const oldQuantity =
              existing?.status === "concluido"
                ? oldQuantities.get(product.id) ?? 0
                : 0;
            const newQuantity =
              input.status === "concluido"
                ? newQuantities.get(product.id) ?? 0
                : 0;
            const difference = newQuantity - oldQuantity;
            if (difference > 0) {
              const [updatedStock] = await tx
                .update(produtos)
                .set({
                  quantidade_estoque: sql`${produtos.quantidade_estoque} - ${difference}`,
                })
                .where(
                  and(
                    eq(produtos.id, product.id),
                    gte(produtos.quantidade_estoque, difference),
                  ),
                )
                .returning({ id: produtos.id });
              if (!updatedStock) {
                throw new RouteError(
                  `Estoque insuficiente para "${product.nome}".`,
                  409,
                );
              }
            } else if (difference < 0) {
              await tx
                .update(produtos)
                .set({
                  quantidade_estoque: sql`${produtos.quantidade_estoque} + ${Math.abs(difference)}`,
                })
                .where(eq(produtos.id, product.id));
            }
          }
        }

        if (input.status !== "cancelado") {
          const conflict = await tx
            .select({ id: agendamentos.id })
            .from(agendamentos)
            .where(
              and(
                eq(agendamentos.profissional_id, input.profissional_id),
                eq(agendamentos.data, input.data),
                ne(agendamentos.status, "cancelado"),
                lt(agendamentos.hora_inicio, input.hora_fim),
                gt(agendamentos.hora_fim, input.hora_inicio),
                ...(existing ? [ne(agendamentos.id, existing.id)] : []),
              ),
            )
            .limit(1);
          const blockConflict = await tx
            .select({ id: bloqueios_agenda.id })
            .from(bloqueios_agenda)
            .where(
              and(
                eq(bloqueios_agenda.profissional_id, input.profissional_id),
                eq(bloqueios_agenda.data, input.data),
                lt(bloqueios_agenda.hora_inicio, input.hora_fim),
                gt(bloqueios_agenda.hora_fim, input.hora_inicio),
              ),
            )
            .limit(1);
          if (conflict.length || blockConflict.length) {
            throw new RouteError("Este horário conflita com outro atendimento ou bloqueio.", 409);
          }
        }

        const total = roundMoney([
          ...servicesWithPrice.map((item) => item.preco_cobrado),
          ...productsWithPrice.map(
            (item) => item.preco_unitario * item.quantidade,
          ),
        ].reduce((sum, item) => sum + item, 0));
        if (total > 99_999_999.99) {
          throw new RouteError("O total do atendimento ultrapassa o limite permitido.", 400);
        }
        let savedId = existing?.id;
        if (existing) {
          await tx
            .update(agendamentos)
            .set({
              cliente_id: clientId,
              profissional_id: input.profissional_id,
              data: input.data,
              hora_inicio: input.hora_inicio,
              hora_fim: input.hora_fim,
              status: input.status,
              observacoes: input.observacoes,
              valor_total: total.toFixed(2),
              atualizado_em: new Date(),
            })
            .where(eq(agendamentos.id, existing.id));
        } else {
          const [created] = await tx
            .insert(agendamentos)
            .values({
              cliente_id: clientId,
              profissional_id: input.profissional_id,
              data: input.data,
              hora_inicio: input.hora_inicio,
              hora_fim: input.hora_fim,
              status: input.status,
              observacoes: input.observacoes,
              valor_total: total.toFixed(2),
            })
            .returning({ id: agendamentos.id });
          savedId = created.id;
        }
        if (!savedId) throw new Error("Não foi possível salvar o agendamento.");

        await tx
          .delete(agendamento_servicos)
          .where(eq(agendamento_servicos.agendamento_id, savedId));
        await tx
          .delete(agendamento_produtos)
          .where(eq(agendamento_produtos.agendamento_id, savedId));
        if (servicesWithPrice.length) {
          await tx.insert(agendamento_servicos).values(
            servicesWithPrice.map((item) => ({
              agendamento_id: savedId!,
              servico_id: item.servico_id,
              preco_cobrado: item.preco_cobrado.toFixed(2),
            })),
          );
        }
        if (productsWithPrice.length) {
          await tx.insert(agendamento_produtos).values(
            productsWithPrice.map((item) => ({
              agendamento_id: savedId!,
              produto_id: item.produto_id,
              quantidade: item.quantidade,
              preco_unitario: item.preco_unitario.toFixed(2),
            })),
          );
        }
        return savedId;
      }).then(async (savedId) => {
        const appointment = await loadAppointment(savedId);
        if (!appointment) {
          throw new Error("O agendamento salvo não pôde ser carregado.");
        }
        response.status(appointmentId ? 200 : 201).json({ appointment });
      });
    } catch (error) {
      if (error instanceof RouteError) {
        response.status(error.status).json({ message: error.message });
        return;
      }
      next(error);
    }
  }

  router.post("/", (request, response, next) =>
    saveAppointment(request, response, next),
  );
  router.patch("/:appointmentId", (request, response, next) =>
    saveAppointment(request, response, next, request.params.appointmentId),
  );
  router.delete("/:appointmentId", async (request, response, next) => {
    try {
      if (!isUuid(request.params.appointmentId)) {
        response.status(400).json({ message: "Identificador de agendamento inválido." });
        return;
      }
      const [appointment] = await db
        .select({
          id: agendamentos.id,
          status: agendamentos.status,
          profissional_id: agendamentos.profissional_id,
        })
        .from(agendamentos)
        .where(eq(agendamentos.id, request.params.appointmentId))
        .limit(1);
      if (!appointment) {
        response.status(404).json({ message: "Agendamento não encontrado." });
        return;
      }
      if (
        request.authUser?.role !== "admin" &&
        appointment.profissional_id !== request.authUser?.profissional_id
      ) {
        response.status(403).json({ message: "Você não pode excluir este agendamento." });
        return;
      }
      if (appointment.status === "concluido") {
        response.status(409).json({
          message: "Atendimentos concluídos não podem ser excluídos. Altere o status para cancelado.",
        });
        return;
      }
      await db.delete(agendamentos).where(eq(agendamentos.id, appointment.id));
      response.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
