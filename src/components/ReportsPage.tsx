import { useEffect, useMemo, useState } from "react";
import { ChartColumnIncreasing } from "lucide-react";

import PeriodSelect from "./PeriodSelect";
import { authApi, type ManagementReport } from "../services/api";
import {
  getPeriodRange,
  getMonthLabel,
  type PeriodPreset,
} from "../lib/datePeriods";

function formatCurrency(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<PeriodPreset>("this_month");
  const [report, setReport] = useState<ManagementReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const range = useMemo(() => getPeriodRange(period), [period]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setReport(null);

    authApi
      .getManagementReport(range.start, range.end)
      .then((result) => {
        if (active) {
          setReport(result);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível carregar o relatório.",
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
  }, [range]);

  const metrics = [
    { label: "Faturamento bruto", value: report?.faturamento_bruto ?? 0 },
    { label: "Total de comissões", value: report?.total_comissoes ?? 0 },
    { label: "Despesas pagas", value: report?.total_despesas ?? 0 },
    { label: "Saldo líquido", value: report?.saldo_liquido ?? 0 },
  ];

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-musgo-suave">
            {getMonthLabel()}
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-oliva-escuro sm:text-3xl">
            Relatório
          </h2>
        </div>
        <PeriodSelect value={period} onChange={setPeriod} />
      </header>

      <p className="text-sm text-musgo-suave">
        Período:{" "}
        {new Date(`${range.start}T00:00:00`).toLocaleDateString("pt-BR")} a{" "}
        {new Date(`${range.end}T00:00:00`).toLocaleDateString("pt-BR")}
      </p>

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
          Carregando relatório do banco...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metrics.map((metric, index) => (
              <article
                className={[
                  "surface-card min-w-0 p-4 sm:p-5",
                  index === 3 ? "border-emerald-700/25 bg-emerald-50/80" : "",
                ].join(" ")}
                key={metric.label}
              >
                <p className="text-xs font-bold uppercase tracking-wide text-musgo-suave">
                  {metric.label}
                </p>
                <p
                  className={[
                    "mt-2 break-words text-xl font-extrabold sm:text-2xl",
                    index === 3 ? "text-emerald-800" : "text-oliva-escuro",
                  ].join(" ")}
                >
                  {formatCurrency(metric.value)}
                </p>
              </article>
            ))}
            <article className="surface-card col-span-2 flex items-center gap-4 border-oliva-claro/40 bg-white p-5 xl:col-span-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-oliva-claro/20 text-oliva-medio">
                <ChartColumnIncreasing
                  className="h-5 w-5"
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-musgo-suave">
                  Atendimentos concluídos
                </p>
                <p className="mt-1 text-2xl font-extrabold text-oliva-escuro">
                  {report?.atendimentos_concluidos ?? 0}
                </p>
              </div>
            </article>
          </div>

          <section className="surface-card overflow-hidden">
            <div className="border-b border-musgo-suave/15 px-5 py-4">
              <h3 className="font-bold text-oliva-escuro">
                Atendimentos por profissional
              </h3>
              <p className="mt-1 text-xs text-musgo-suave">
                Resumo baseado nos atendimentos concluídos do banco de dados
              </p>
            </div>

            {report?.profissionais.length ? (
              <div className="divide-y divide-musgo-suave/15">
                {report.profissionais.map((professional) => (
                  <article
                    className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"
                    key={professional.profissional_id}
                  >
                    <h4 className="truncate font-bold text-oliva-escuro">
                      {professional.profissional_nome}
                    </h4>
                    <span className="text-sm text-musgo-suave">
                      {professional.quantidade_atendimentos_concluidos}{" "}
                      atendimento(s)
                    </span>
                    <span className="font-bold text-oliva-escuro">
                      {formatCurrency(professional.total_faturado)}
                    </span>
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
