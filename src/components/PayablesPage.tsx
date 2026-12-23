import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CirclePlus, CircleCheck, Wallet } from "lucide-react";

import { authApi, type ExpenseRecord } from "../services/api";
import { getTodayLocalDate } from "../lib/datePeriods";
import type { UserRole } from "../types";

type ExpenseFilter = "all" | "pending" | "paid" | "overdue";

interface PayablesPageProps {
  role: UserRole;
}

function formatCurrency(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function isOverdue(expense: ExpenseRecord, today: string): boolean {
  return expense.status === "pendente" && expense.data_vencimento < today;
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <article className="surface-card p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-musgo-suave">
        {label}
      </p>
      <p className="mt-2 text-2xl font-extrabold text-oliva-escuro">
        {formatCurrency(value)}
      </p>
    </article>
  );
}

export default function PayablesPage({ role }: PayablesPageProps) {
  const [records, setRecords] = useState<ExpenseRecord[]>([]);
  const [filter, setFilter] = useState<ExpenseFilter>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [payingId, setPayingId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [descricao, setDescricao] = useState("");
  const [categoria, setCategoria] = useState("");
  const [valor, setValor] = useState("");
  const [vencimento, setVencimento] = useState(getTodayLocalDate());
  const [status, setStatus] = useState<"pendente" | "pago">("pendente");
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    authApi
      .listExpenses()
      .then(({ expenses }) => {
        if (active) {
          setRecords(expenses);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Não foi possível carregar as contas.",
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
  }, [refreshKey]);

  const today = getTodayLocalDate();
  const currentMonth = today.slice(0, 7);
  const summary = useMemo(() => {
    const pending = records
      .filter((record) => record.status === "pendente")
      .reduce((total, record) => total + Number(record.valor), 0);
    const paidThisMonth = records
      .filter(
        (record) =>
          record.status === "pago" &&
          record.data_pagamento?.startsWith(currentMonth),
      )
      .reduce((total, record) => total + Number(record.valor), 0);

    return { pending, paidThisMonth };
  }, [records, currentMonth]);

  const filteredRecords = useMemo(
    () =>
      records.filter((record) => {
        if (filter === "pending") {
          return record.status === "pendente" && !isOverdue(record, today);
        }
        if (filter === "paid") {
          return record.status === "pago";
        }
        if (filter === "overdue") {
          return isOverdue(record, today);
        }
        return true;
      }),
    [filter, records, today],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await authApi.createExpense({
        descricao,
        categoria,
        valor: Number(valor),
        data_vencimento: vencimento,
        status,
      });
      setDescricao("");
      setCategoria("");
      setValor("");
      setVencimento(getTodayLocalDate());
      setStatus("pendente");
      setShowForm(false);
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível cadastrar a conta.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function markAsPaid(expenseId: string): Promise<void> {
    setPayingId(expenseId);
    setError("");
    try {
      const { expense } = await authApi.payExpense(expenseId);
      setRecords((current) =>
        current.map((record) =>
          record.id === expense.id ? expense : record,
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível registrar o pagamento.",
      );
    } finally {
      setPayingId("");
    }
  }

  const filterOptions: Array<{ key: ExpenseFilter; label: string }> = [
    { key: "all", label: "Todas" },
    { key: "pending", label: "Pendentes" },
    { key: "paid", label: "Pagas" },
    { key: "overdue", label: "Vencidas" },
  ];

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-musgo-suave">
            Financeiro
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-oliva-escuro sm:text-3xl">
            Contas a Pagar
          </h2>
        </div>
        {role === "admin" ? (
          <button
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-oliva-medio px-4 py-2.5 text-sm font-bold text-white transition hover:bg-oliva-escuro"
            onClick={() => setShowForm((current) => !current)}
            type="button"
          >
            <CirclePlus className="h-4 w-4" aria-hidden="true" />
            {showForm ? "Fechar cadastro" : "Nova conta"}
          </button>
        ) : null}
      </header>

      {error ? (
        <div
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
          role="alert"
        >
          {error}
        </div>
      ) : null}

      {showForm && role === "admin" ? (
        <form
          className="surface-card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={handleSubmit}
        >
          <div className="sm:col-span-2 lg:col-span-3">
            <h3 className="font-bold text-oliva-escuro">
              Cadastrar nova conta
            </h3>
            <p className="mt-1 text-xs text-musgo-suave">
              O registro será salvo no banco de dados do salão.
            </p>
          </div>
          <label className="space-y-1.5 text-sm font-semibold text-oliva-escuro">
            <span>Descrição</span>
            <input
              className="w-full rounded-lg border bg-white px-3 py-2"
              maxLength={255}
              minLength={2}
              onChange={(event) => setDescricao(event.target.value)}
              required
              value={descricao}
            />
          </label>
          <label className="space-y-1.5 text-sm font-semibold text-oliva-escuro">
            <span>Categoria</span>
            <input
              className="w-full rounded-lg border bg-white px-3 py-2"
              maxLength={100}
              minLength={2}
              onChange={(event) => setCategoria(event.target.value)}
              placeholder="Ex.: Aluguel, Produtos"
              required
              value={categoria}
            />
          </label>
          <label className="space-y-1.5 text-sm font-semibold text-oliva-escuro">
            <span>Valor (R$)</span>
            <input
              className="w-full rounded-lg border bg-white px-3 py-2"
              min="0.01"
              onChange={(event) => setValor(event.target.value)}
              required
              step="0.01"
              type="number"
              value={valor}
            />
          </label>
          <label className="space-y-1.5 text-sm font-semibold text-oliva-escuro">
            <span>Vencimento</span>
            <input
              className="w-full rounded-lg border bg-white px-3 py-2"
              onChange={(event) => setVencimento(event.target.value)}
              required
              type="date"
              value={vencimento}
            />
          </label>
          <label className="space-y-1.5 text-sm font-semibold text-oliva-escuro">
            <span>Status</span>
            <select
              className="w-full rounded-lg border bg-white px-3 py-2"
              onChange={(event) =>
                setStatus(event.target.value as "pendente" | "pago")
              }
              value={status}
            >
              <option value="pendente">Pendente</option>
              <option value="pago">Pago</option>
            </select>
          </label>
          <div className="flex items-end sm:col-span-2 lg:col-span-1">
            <button
              className="w-full rounded-lg bg-oliva-medio px-4 py-2.5 text-sm font-bold text-white transition hover:bg-oliva-escuro disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? "Salvando..." : "Salvar conta"}
            </button>
          </div>
        </form>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <SummaryCard label="Total Pendente" value={summary.pending} />
        <SummaryCard label="Pago no Mês" value={summary.paidThisMonth} />
      </div>

      <section className="surface-card overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-musgo-suave/15 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-oliva-claro/20 text-oliva-medio">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-bold text-oliva-escuro">Despesas</h3>
              <p className="text-xs text-musgo-suave">
                {filteredRecords.length} conta(s)
              </p>
            </div>
          </div>
          <div
            aria-label="Filtrar contas"
            className="flex flex-wrap gap-2"
            role="group"
          >
            {filterOptions.map((option) => (
              <button
                aria-pressed={filter === option.key}
                className={[
                  "rounded-full border px-3 py-1.5 text-xs font-bold transition",
                  filter === option.key
                    ? "border-oliva-medio bg-lima-vibrante/30 text-oliva-escuro"
                    : "border-musgo-suave/30 bg-white text-musgo-suave hover:bg-oliva-claro/15",
                ].join(" ")}
                key={option.key}
                onClick={() => setFilter(option.key)}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="px-5 py-8 text-center text-sm text-musgo-suave">
            Carregando contas...
          </p>
        ) : filteredRecords.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-musgo-suave">
            Nenhuma conta encontrada para este filtro.
          </p>
        ) : (
          <div className="divide-y divide-musgo-suave/15">
            {filteredRecords.map((record) => {
              const overdue = isOverdue(record, today);
              return (
                <article
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  key={record.id}
                >
                  <div className="min-w-0">
                    <h4 className="truncate font-bold text-oliva-escuro">
                      {record.descricao}
                    </h4>
                    <p className="mt-1 text-xs text-musgo-suave">
                      {record.categoria} <span className="px-1">·</span>
                      Vencimento{" "}
                      {new Date(
                        `${record.data_vencimento}T00:00:00`,
                      ).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                    <span className="font-extrabold text-oliva-escuro">
                      {formatCurrency(record.valor)}
                    </span>
                    <span
                      className={[
                        "rounded-full px-2.5 py-1 text-xs font-bold",
                        overdue
                          ? "bg-red-100 text-red-800"
                          : record.status === "pago"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-lima-vibrante/30 text-oliva-escuro",
                      ].join(" ")}
                    >
                      {overdue
                        ? "Vencida"
                        : record.status === "pago"
                          ? "Paga"
                          : "Pendente"}
                    </span>
                    {record.status === "pago" ? (
                      <CircleCheck
                        className="h-5 w-5 text-emerald-700"
                        aria-label="Pagamento registrado"
                      />
                    ) : role === "admin" ? (
                      <button
                        className="rounded-lg border border-musgo-suave/40 px-3 py-2 text-xs font-bold text-oliva-medio transition hover:bg-oliva-claro/20 disabled:opacity-60"
                        disabled={Boolean(payingId)}
                        onClick={() => void markAsPaid(record.id)}
                        type="button"
                      >
                        {payingId === record.id
                          ? "Atualizando..."
                          : "Marcar paga"}
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
