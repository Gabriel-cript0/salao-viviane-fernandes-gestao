import { useEffect, useMemo, useState } from "react";
import { BadgeDollarSign, Download, ReceiptText } from "lucide-react";

import PeriodSelect from "./PeriodSelect";
import {
  authApi,
  type CommissionReport,
  type ManagementReport,
  type PersonalCommissionReport,
} from "../services/api";
import {
  getCurrentMonthRange,
  getCurrentWeekRange,
  getMonthLabel,
  getPeriodRange,
  type PeriodPreset,
} from "../lib/datePeriods";
import type { AuthenticatedUser } from "../types";

interface CommissionsPageProps {
  user: AuthenticatedUser;
}

function formatCurrency(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function downloadCsv(report: CommissionReport): void {
  const rows = [
    [
      "Profissional",
      "Atendimentos concluídos",
      "Faturamento serviços",
      "Faturamento produtos",
      "Comissão serviços",
      "Comissão produtos",
      "Comissão total",
      "Status",
    ],
    ...report.profissionais.map((professional) => [
      professional.profissional_nome,
      String(professional.quantidade_atendimentos_concluidos),
      String(professional.total_faturado_servicos),
      String(professional.total_faturado_produtos),
      String(professional.total_comissao_servicos),
      String(professional.total_comissao_produtos),
      String(professional.total_comissao),
      professional.status_pagamento,
    ]),
  ];

  const csv = `\uFEFF${rows
    .map((row) =>
      row
        .map((value) => `"${value.replace(/"/g, '""')}"`)
        .join(";"),
    )
    .join("\r\n")}`;
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `comissoes-${report.data_inicio}-${report.data_fim}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function MetricCard({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <article
      className={[
        "surface-card min-w-0 p-4 sm:p-5",
        accent ? "border-emerald-700/25 bg-emerald-50/80" : "",
      ].join(" ")}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-musgo-suave">
        {label}
      </p>
      <p
        className={[
          "mt-2 break-words text-xl font-extrabold sm:text-2xl",
          accent ? "text-emerald-800" : "text-oliva-escuro",
        ].join(" ")}
      >
        {value}
      </p>
    </article>
  );
}

export default function CommissionsPage({ user }: CommissionsPageProps) {
  const [period, setPeriod] = useState<PeriodPreset>("this_month");
  const [report, setReport] = useState<CommissionReport | null>(null);
  const [weeklyReport, setWeeklyReport] = useState<CommissionReport | null>(null);
  const [monthlyReport, setMonthlyReport] = useState<CommissionReport | null>(null);
  const [personalWeek, setPersonalWeek] =
    useState<PersonalCommissionReport | null>(null);
  const [personalMonth, setPersonalMonth] =
    useState<PersonalCommissionReport | null>(null);
  const [managementReport, setManagementReport] =
    useState<ManagementReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [payingProfessional, setPayingProfessional] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const selectedRange = useMemo(() => getPeriodRange(period), [period]);

  useEffect(() => {
    let active = true;
    const week = getCurrentWeekRange();
    const month = getCurrentMonthRange();
    setLoading(true);
    setError("");
    setReport(null);
    setWeeklyReport(null);
    setMonthlyReport(null);
    setManagementReport(null);
    setPersonalWeek(null);
    setPersonalMonth(null);

    if (user.role !== "admin") {
      if (!user.profissional_id) {
        setError(
          "Seu acesso ainda não está vinculado a um perfil profissional. Peça à administradora para vincular seu perfil.",
        );
        setLoading(false);
        return () => {
          active = false;
        };
      }

      Promise.all([
        authApi.listPersonalCommissions(month.start, month.end),
        authApi.listPersonalCommissions(week.start, week.end),
      ])
        .then(([currentMonth, currentWeek]) => {
          if (active) {
            setPersonalMonth(currentMonth);
            setPersonalWeek(currentWeek);
          }
        })
        .catch((cause: unknown) => {
          if (active) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Não foi possível carregar sua comissão.",
            );
          }
        })
        .finally(() => {
          if (active) {
            setLoading(false);
          }
        });

      return () => {
        active = false;
      };
    }

    Promise.all([
      authApi.listCommissions(selectedRange.start, selectedRange.end),
      authApi.listCommissions(week.start, week.end),
      authApi.listCommissions(month.start, month.end),
      authApi.getManagementReport(selectedRange.start, selectedRange.end),
    ])
      .then(([selected, currentWeek, currentMonth, consolidated]) => {
        if (!active) {
          return;
        }
        setReport(selected);
        setWeeklyReport(currentWeek);
        setMonthlyReport(currentMonth);
        setManagementReport(consolidated);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível carregar as comissões.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [selectedRange, refreshKey, user.profissional_id, user.role]);

  async function registerPayment(professionalId: string): Promise<void> {
    setPayingProfessional(professionalId);
    setError("");
    try {
      await authApi.payCommission(
        professionalId,
        selectedRange.start,
        selectedRange.end,
      );
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível registrar o pagamento.",
      );
    } finally {
      setPayingProfessional("");
    }
  }

  const totals = report?.totais;
  const totalCommission = Number(totals?.total_comissao ?? 0);
  const paidTotal = Number(report?.total_pago ?? 0);
  const percentPaid =
    totalCommission > 0
      ? Math.min(100, Math.round((paidTotal / totalCommission) * 100))
      : 0;
  const pendingProfessionals =
    report?.profissionais.filter(
      (professional) =>
        professional.status_pagamento === "pendente" &&
        professional.total_comissao > 0,
    ) ?? [];
  const pendingServiceCommission = pendingProfessionals.reduce(
    (total, professional) =>
      total + Number(professional.total_comissao_servicos ?? 0),
    0,
  );
  const pendingProductCommission = pendingProfessionals.reduce(
    (total, professional) =>
      total + Number(professional.total_comissao_produtos ?? 0),
    0,
  );
  const pendingTotal = pendingProfessionals.reduce(
    (total, professional) =>
      total + Number(professional.total_comissao ?? 0),
    0,
  );
  const daysInMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth() + 1,
    0,
  ).getDate();
  const elapsedDays = Math.max(new Date().getDate(), 1);
  const monthCommission = Number(
    monthlyReport?.totais.total_comissao ?? 0,
  );
  const monthEstimate = Math.round(
    (monthCommission / elapsedDays) * daysInMonth * 100,
  ) / 100;

  if (user.role !== "admin") {
    return (
      <section className="space-y-6">
        <header>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-musgo-suave">
            {getMonthLabel()}
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-oliva-escuro sm:text-3xl">
            Comissão de ganhos
          </h2>
        </header>

        {error ? (
          <div
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="surface-card p-8 text-center text-sm text-musgo-suave">
            Carregando seus valores de comissão...
          </div>
        ) : user.profissional_id ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <MetricCard
              label="Total a receber"
              value={formatCurrency(
                personalMonth?.comissao_pendente ?? 0,
              )}
            />
            <MetricCard
              label="Total da semana"
              value={formatCurrency(
                personalWeek?.comissao_gerada ?? 0,
              )}
            />
            <MetricCard
              label="Total do mês"
              value={formatCurrency(
                personalMonth?.comissao_gerada ?? 0,
              )}
            />
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-musgo-suave">
            {getMonthLabel()}
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-oliva-escuro sm:text-3xl">
            Comissões
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PeriodSelect value={period} onChange={setPeriod} />
          <button
            className="inline-flex items-center gap-2 rounded-lg border border-musgo-suave/40 bg-superficie px-3 py-2 text-sm font-bold text-oliva-medio transition hover:bg-oliva-claro/20 disabled:opacity-50"
            disabled={!report || loading}
            onClick={() => report && downloadCsv(report)}
            type="button"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Exportar CSV
          </button>
        </div>
      </header>

      {error ? (
        <div
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
          role="alert"
        >
          {error}
        </div>
      ) : null}

      {loading && !report ? (
        <div className="surface-card p-8 text-center text-sm text-musgo-suave">
          Carregando dados financeiros do banco...
        </div>
      ) : (
        <>
          <article className="surface-card overflow-hidden border-oliva-claro/50 bg-gradient-to-br from-white via-white to-lima-vibrante/15 p-5 sm:p-7">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-musgo-suave">
                  Total a pagar
                </p>
                <p className="mt-2 break-words text-4xl font-black tracking-tight text-oliva-escuro sm:text-5xl">
                  {formatCurrency(pendingTotal)}
                </p>
                <p className="mt-2 text-sm text-musgo-suave">
                  {pendingProfessionals.length} profissional(is) aguardando pagamento
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <span className="rounded-full border border-oliva-claro/50 bg-oliva-claro/15 px-3 py-1.5 text-xs font-bold text-oliva-escuro">
                    Serviços {formatCurrency(pendingServiceCommission)}
                  </span>
                  <span className="rounded-full border border-lima-vibrante/70 bg-lima-vibrante/20 px-3 py-1.5 text-xs font-bold text-oliva-escuro">
                    Produtos {formatCurrency(pendingProductCommission)}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-4">
                <div className="relative h-28 w-28">
                  <svg
                    className="-rotate-90"
                    viewBox="0 0 100 100"
                    aria-label={`${percentPaid}% pago`}
                    role="img"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="#BFBA6F"
                      strokeOpacity="0.35"
                      strokeWidth="9"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="#575925"
                      strokeDasharray={`${(percentPaid / 100) * 263.89} 263.89`}
                      strokeLinecap="round"
                      strokeWidth="9"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold text-oliva-escuro">
                      {percentPaid}%
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-musgo-suave">
                      Pago
                    </span>
                  </div>
                </div>
                <div className="hidden max-w-36 text-xs leading-5 text-musgo-suave sm:block">
                  {formatCurrency(paidTotal)} pagos de{" "}
                  {formatCurrency(totalCommission)} em comissões no período.
                </div>
              </div>
            </div>
          </article>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-5">
            <MetricCard
              label="Comissão Total"
              value={formatCurrency(totalCommission)}
            />
            <MetricCard
              label="Esta Semana"
              value={formatCurrency(
                weeklyReport?.totais.total_comissao ?? 0,
              )}
            />
            <MetricCard
              label="Estimativa do Mês"
              value={formatCurrency(monthEstimate)}
            />
            <MetricCard
              label="Faturamento"
              value={formatCurrency(totals?.total_faturado ?? 0)}
            />
            <MetricCard
              accent
              label="Margem após despesas"
              value={formatCurrency(
                managementReport?.saldo_liquido ?? 0,
              )}
            />
          </div>

          <section className="surface-card overflow-hidden">
            <div className="flex items-center gap-3 border-b border-musgo-suave/15 px-5 py-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-oliva-claro/20 text-oliva-medio">
                <BadgeDollarSign className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-bold text-oliva-escuro">Profissionais</h3>
                <p className="text-xs text-musgo-suave">
                  Valores calculados com atendimentos concluídos no banco
                </p>
              </div>
              <ReceiptText
                className="ml-auto hidden h-5 w-5 text-musgo-suave sm:block"
                aria-hidden="true"
              />
            </div>

            {report?.profissionais.length ? (
              <div className="divide-y divide-musgo-suave/15">
                {report.profissionais.map((professional) => (
                  <article
                    className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                    key={professional.profissional_id}
                  >
                    <div className="min-w-0">
                      <h4 className="truncate font-bold text-oliva-escuro">
                        {professional.profissional_nome}
                      </h4>
                      <p className="mt-1 text-xs text-musgo-suave">
                        Gerado: {formatCurrency(professional.total_faturado)}{" "}
                        <span className="px-1">·</span>
                        Serviços:{" "}
                        {formatCurrency(professional.total_faturado_servicos)}{" "}
                        <span className="px-1">·</span>
                        Produtos:{" "}
                        {formatCurrency(professional.total_faturado_produtos)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                      <span className="font-extrabold text-oliva-escuro">
                        {formatCurrency(professional.total_comissao)}
                      </span>
                      <span
                        className={[
                          "rounded-full px-2.5 py-1 text-xs font-bold",
                          professional.status_pagamento === "pago"
                            ? "bg-emerald-100 text-emerald-800"
                            : professional.status_pagamento === "pendente"
                              ? "bg-lima-vibrante/30 text-oliva-escuro"
                              : "bg-oliva-claro/20 text-musgo-suave",
                        ].join(" ")}
                      >
                        {professional.status_pagamento === "pago"
                          ? "Pago"
                          : professional.status_pagamento === "pendente"
                            ? "Pendente"
                            : "Sem comissão"}
                      </span>
                      {user.role === "admin" &&
                      professional.status_pagamento === "pendente" ? (
                        <button
                          className="rounded-lg bg-oliva-medio px-3 py-2 text-xs font-bold text-white transition hover:bg-oliva-escuro disabled:opacity-60"
                          disabled={Boolean(payingProfessional)}
                          onClick={() =>
                            void registerPayment(
                              professional.profissional_id,
                            )
                          }
                          type="button"
                        >
                          {payingProfessional === professional.profissional_id
                            ? "Registrando..."
                            : "Registrar pagamento"}
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-musgo-suave">
                Nenhum atendimento concluído neste período.
              </p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
