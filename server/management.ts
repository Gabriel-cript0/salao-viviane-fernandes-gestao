import { and, eq, gte, lte, sql } from "drizzle-orm";
import { Router, type Request, type Response } from "express";

import { db } from "./database";
import {
  commission_payments,
  expenses,
} from "./database/schema";
import { requireAdmin, requireAuth } from "./auth";
import { gerarRelatorioComissoes } from "./services/financeiro";

interface DateRange {
  start: string;
  end: string;
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function readDateRange(
  request: Request,
  response: Response,
): DateRange | null {
  const start = request.query.start;
  const end = request.query.end;

  if (
    !isValidDate(start) ||
    !isValidDate(end) ||
    start > end
  ) {
    response.status(400).json({
      message: "Informe um período válido no formato YYYY-MM-DD.",
    });
    return null;
  }

  return { start, end };
}

function todayLocal(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function bodyRecord(request: Request): Record<string, unknown> | null {
  if (!request.body || typeof request.body !== "object") {
    return null;
  }

  return request.body as Record<string, unknown>;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function serializeExpense(expense: typeof expenses.$inferSelect) {
  return {
    ...expense,
    valor: Number(expense.valor),
  };
}

export function createManagementRouter(): Router {
  const router = Router();

  router.use(requireAuth);

  router.get("/commissions", async (request, response, next) => {
    try {
      const period = readDateRange(request, response);
      if (!period) {
        return;
      }

      if (request.authUser?.role !== "admin") {
        const professionalId = request.authUser?.profissional_id;
        if (!professionalId) {
          response.status(409).json({
            message:
              "Seu acesso ainda não está vinculado a um perfil profissional. Peça à administradora para vincular seu perfil.",
          });
          return;
        }

        const report = await gerarRelatorioComissoes(
          period.start,
          period.end,
          professionalId,
        );
        const generated = report.totais.total_comissao;
        const [payment] = await db
          .select({ valor: commission_payments.valor })
          .from(commission_payments)
          .where(
            and(
              eq(commission_payments.profissional_id, professionalId),
              eq(commission_payments.data_inicio, period.start),
              eq(commission_payments.data_fim, period.end),
            ),
          )
          .limit(1);
        const paid = payment ? Number(payment.valor) : 0;

        response.json({
          data_inicio: period.start,
          data_fim: period.end,
          comissao_gerada: generated,
          comissao_paga: paid,
          comissao_pendente: Math.max(0, generated - paid),
          atendimentos_concluidos:
            report.totais.quantidade_atendimentos_concluidos,
        });
        return;
      }

      const report = await gerarRelatorioComissoes(
        period.start,
        period.end,
      );
      const payments = await db
        .select()
        .from(commission_payments)
        .where(
          and(
            eq(commission_payments.data_inicio, period.start),
            eq(commission_payments.data_fim, period.end),
          ),
        );

      const paymentByProfessional = new Map(
        payments.map((payment) => [
          payment.profissional_id,
          payment,
        ]),
      );

      response.json({
        ...report,
        profissionais: report.profissionais.map((professional) => {
          const payment = paymentByProfessional.get(
            professional.profissional_id,
          );
          return {
            ...professional,
            status_pagamento: payment
              ? "pago"
              : professional.total_comissao > 0
                ? "pendente"
                : "sem_comissao",
            pagamento_id: payment?.id ?? null,
            pago_em: payment?.pago_em ?? null,
          };
        }),
        total_pago: payments.reduce(
          (total, payment) => total + Number(payment.valor),
          0,
        ),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/commissions/:professionalId/payments",
    requireAdmin,
    async (request, response, next) => {
      try {
        const period = readDateRange(request, response);
        if (!period) {
          return;
        }

        const { professionalId } = request.params;
        if (!isUuid(professionalId)) {
          response.status(400).json({
            message: "Identificador de profissional inválido.",
          });
          return;
        }

        const report = await gerarRelatorioComissoes(
          period.start,
          period.end,
          professionalId,
        );
        const amount = report.profissionais[0]?.total_comissao ?? 0;

        if (amount <= 0) {
          response.status(400).json({
            message: "Não há comissão pendente para este período.",
          });
          return;
        }

        const [payment] = await db
          .insert(commission_payments)
          .values({
            profissional_id: professionalId,
            data_inicio: period.start,
            data_fim: period.end,
            valor: amount.toFixed(2),
            pago_por: request.authUser?.id ?? null,
          })
          .returning();

        if (!payment) {
          throw new Error("Não foi possível registrar o pagamento.");
        }

        response.status(201).json({
          payment: {
            ...payment,
            valor: Number(payment.valor),
          },
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          response.status(409).json({
            message: "A comissão deste período já foi registrada como paga.",
          });
          return;
        }

        next(error);
      }
    },
  );

  router.get("/expenses", requireAdmin, async (_request, response, next) => {
    try {
      const records = await db
        .select()
        .from(expenses)
        .orderBy(expenses.data_vencimento, expenses.criado_em);

      response.json({
        expenses: records.map(serializeExpense),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/expenses",
    requireAdmin,
    async (request, response, next) => {
      try {
        const body = bodyRecord(request);
        const descricao =
          typeof body?.descricao === "string" ? body.descricao.trim() : "";
        const categoria =
          typeof body?.categoria === "string" ? body.categoria.trim() : "";
        const valor = Number(body?.valor);
        const vencimento = body?.data_vencimento;
        const status = body?.status ?? "pendente";

        if (
          descricao.length < 2 ||
          descricao.length > 255 ||
          categoria.length < 2 ||
          categoria.length > 100 ||
          !Number.isFinite(valor) ||
          valor <= 0 ||
          valor > 99_999_999.99 ||
          !isValidDate(vencimento) ||
          (status !== "pendente" && status !== "pago")
        ) {
          response.status(400).json({
            message:
              "Preencha descrição, categoria, valor positivo, vencimento e status válidos.",
          });
          return;
        }

        const [created] = await db
          .insert(expenses)
          .values({
            descricao,
            categoria,
            valor: valor.toFixed(2),
            data_vencimento: vencimento,
            status,
            data_pagamento: status === "pago" ? todayLocal() : null,
            criado_por: request.authUser?.id ?? null,
          })
          .returning();

        if (!created) {
          throw new Error("Não foi possível cadastrar a conta.");
        }

        response.status(201).json({
          expense: serializeExpense(created),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    "/expenses/:expenseId/pay",
    requireAdmin,
    async (request, response, next) => {
      try {
        const [updated] = await db
          .update(expenses)
          .set({
            status: "pago",
            data_pagamento: sql<string>`CURRENT_DATE`,
          })
          .where(
            and(
              eq(expenses.id, request.params.expenseId),
              eq(expenses.status, "pendente"),
            ),
          )
          .returning();

        const [existing] = updated
          ? [updated]
          : await db
              .select()
              .from(expenses)
              .where(eq(expenses.id, request.params.expenseId))
              .limit(1);

        if (!existing) {
          response.status(404).json({
            message: "Conta a pagar não encontrada.",
          });
          return;
        }

        response.json({
          expense: serializeExpense(existing),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/reports", requireAdmin, async (request, response, next) => {
    try {
      const period = readDateRange(request, response);
      if (!period) {
        return;
      }

      const report = await gerarRelatorioComissoes(
        period.start,
        period.end,
      );
      const paidExpenses = await db
        .select({ valor: expenses.valor })
        .from(expenses)
        .where(
          and(
            eq(expenses.status, "pago"),
            gte(expenses.data_pagamento, period.start),
            lte(expenses.data_pagamento, period.end),
          ),
        );

      const totalDespesas = paidExpenses.reduce(
        (total, expense) => total + Number(expense.valor),
        0,
      );
      const totalComissoes = report.totais.total_comissao;

      response.json({
        data_inicio: period.start,
        data_fim: period.end,
        faturamento_bruto: report.totais.total_faturado,
        total_comissoes: totalComissoes,
        total_despesas: Math.round(
          (totalDespesas + Number.EPSILON) * 100,
        ) / 100,
        saldo_liquido: Math.round(
          (report.totais.total_faturado -
            totalComissoes -
            totalDespesas +
            Number.EPSILON) *
            100,
        ) / 100,
        atendimentos_concluidos:
          report.totais.quantidade_atendimentos_concluidos,
        profissionais: report.profissionais,
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
