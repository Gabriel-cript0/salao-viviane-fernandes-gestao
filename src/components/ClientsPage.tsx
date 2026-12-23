import { useEffect, useState, type FormEvent } from "react";
import { MessageCircle, UserRound, X } from "lucide-react";

import CatalogIcon from "./CatalogIcon";
import { catalogApi, type ClientHistory, type ClientRecord } from "../services/api";

const blankClient = {
  nome: "",
  telefone: "",
  email: "",
  data_nascimento: "",
  observacoes: "",
  ativo: true,
};

function telefoneFormatado(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length > 11) digits = digits.slice(2);
  digits = digits.slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function moeda(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function dataFormatada(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString("pt-BR");
}

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [form, setForm] = useState({ ...blankClient });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [history, setHistory] = useState<{
    client: ClientRecord;
    data: ClientHistory;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadClients(): Promise<void> {
    setLoading(true);
    setError("");
    try {
      const result = await catalogApi.listClients(search, status);
      setClients(result.clients);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível carregar as clientes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadClients();
  }, [search, status]);

  function startEdit(client: ClientRecord): void {
    setEditingId(client.id);
    setForm({
      nome: client.nome,
      telefone: client.telefone,
      email: client.email ?? "",
      data_nascimento: client.data_nascimento ?? "",
      observacoes: client.observacoes ?? "",
      ativo: client.ativo,
    });
  }

  function resetForm(): void {
    setEditingId(null);
    setForm({ ...blankClient });
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");
    const payload = {
      nome: form.nome.trim(),
      telefone: form.telefone.trim(),
      email: form.email.trim() || null,
      data_nascimento: form.data_nascimento || null,
      observacoes: form.observacoes.trim() || null,
      ativo: form.ativo,
    };
    try {
      if (editingId) {
        await catalogApi.updateClient(editingId, payload);
      } else {
        await catalogApi.createClient(payload);
      }
      resetForm();
      await loadClients();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar a cliente.");
    }
  }

  async function deactivate(client: ClientRecord): Promise<void> {
    if (!window.confirm(`Desativar o cadastro de ${client.nome}?`)) return;
    setError("");
    try {
      await catalogApi.deactivateClient(client.id);
      await loadClients();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível desativar a cliente.");
    }
  }

  async function showHistory(client: ClientRecord): Promise<void> {
    setError("");
    try {
      const result = await catalogApi.getClientHistory(client.id);
      setHistory({ client, data: result.history });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível carregar o histórico.");
    }
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3">
          <CatalogIcon name="clientes" fallback={UserRound} className="h-7 w-7 object-contain" />
          <div>
            <h2 className="text-2xl font-extrabold text-oliva-escuro">Clientes</h2>
            <p className="mt-1 text-sm text-musgo-suave">Cadastros e histórico de atendimentos.</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            aria-label="Buscar clientes por nome ou telefone"
            className="rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar nome ou telefone"
            value={search}
          />
          <select
            aria-label="Filtrar clientes por status"
            className="rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm"
            onChange={(event) => setStatus(event.target.value)}
            value={status}
          >
            <option value="active">Ativas</option>
            <option value="inactive">Inativas</option>
            <option value="all">Todas</option>
          </select>
        </div>
      </header>

      {error ? <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p> : null}

      <form className="surface-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={submit}>
        <h3 className="text-base font-bold text-oliva-escuro sm:col-span-2 lg:col-span-3">
          {editingId ? "Editar cliente" : "Cadastrar cliente"}
        </h3>
        <input required maxLength={150} className="rounded-lg border border-musgo-suave/40 px-3 py-2" placeholder="Nome completo" value={form.nome} onChange={(event) => setForm({ ...form, nome: event.target.value })} />
        <input required maxLength={30} className="rounded-lg border border-musgo-suave/40 px-3 py-2" placeholder="Telefone / WhatsApp" value={form.telefone} onChange={(event) => setForm({ ...form, telefone: telefoneFormatado(event.target.value) })} />
        <input type="email" maxLength={255} className="rounded-lg border border-musgo-suave/40 px-3 py-2" placeholder="E-mail (opcional)" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        <label className="flex items-center gap-2 text-sm text-musgo-suave">
          Nascimento
          <input type="date" className="min-w-0 flex-1 rounded-lg border border-musgo-suave/40 px-3 py-2 text-oliva-escuro" value={form.data_nascimento} onChange={(event) => setForm({ ...form, data_nascimento: event.target.value })} />
        </label>
        <select className="rounded-lg border border-musgo-suave/40 px-3 py-2" value={form.ativo ? "active" : "inactive"} onChange={(event) => setForm({ ...form, ativo: event.target.value === "active" })}>
          <option value="active">Ativa</option>
          <option value="inactive">Inativa</option>
        </select>
        <textarea maxLength={5000} className="rounded-lg border border-musgo-suave/40 px-3 py-2 sm:col-span-2 lg:col-span-3" placeholder="Observações e preferências (alergias, coloração...)" rows={2} value={form.observacoes} onChange={(event) => setForm({ ...form, observacoes: event.target.value })} />
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
          <button className="rounded-lg bg-oliva-medio px-4 py-2 text-sm font-bold text-white" type="submit">{editingId ? "Salvar alterações" : "Cadastrar cliente"}</button>
          {editingId ? <button className="rounded-lg border border-musgo-suave/40 px-4 py-2 text-sm font-bold" onClick={resetForm} type="button">Cancelar</button> : null}
        </div>
      </form>

      <div className="surface-card overflow-hidden">
        {loading ? <p className="p-5 text-sm text-musgo-suave">Carregando clientes...</p> : clients.length === 0 ? <p className="p-5 text-sm text-musgo-suave">Nenhuma cliente encontrada.</p> : (
          <div className="divide-y divide-musgo-suave/15">
            {clients.map((client) => {
              const phoneDigits = client.telefone.replace(/\D/g, "");
              const whatsappNumber =
                phoneDigits.startsWith("55") ? phoneDigits : `55${phoneDigits}`;
              return (
                <article className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={client.id}>
                  <div className="min-w-0">
                    <h3 className="font-bold text-oliva-escuro">{client.nome}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-musgo-suave">
                      <span>{client.telefone}</span>
                      {phoneDigits ? <a className="inline-flex items-center gap-1 text-oliva-medio hover:underline" href={`https://wa.me/${whatsappNumber}`} rel="noreferrer" target="_blank"><MessageCircle className="h-4 w-4" /> WhatsApp</a> : null}
                      {client.email ? <span>{client.email}</span> : null}
                      <span className={client.ativo ? "text-emerald-700" : "text-red-700"}>{client.ativo ? "Ativa" : "Inativa"}</span>
                    </div>
                    {client.observacoes ? <p className="mt-1 line-clamp-2 text-xs text-musgo-suave">{client.observacoes}</p> : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="rounded-lg border border-oliva-medio/40 px-3 py-2 text-xs font-bold text-oliva-medio" onClick={() => void showHistory(client)} type="button">Histórico</button>
                    <button className="rounded-lg border border-musgo-suave/40 px-3 py-2 text-xs font-bold text-oliva-medio" onClick={() => startEdit(client)} type="button">Editar</button>
                    {client.ativo ? <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700" onClick={() => void deactivate(client)} type="button">Desativar</button> : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {history ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-oliva-escuro/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistory(null); }}>
          <section aria-labelledby="historico-cliente" aria-modal="true" className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-modal" role="dialog">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="text-xl font-extrabold text-oliva-escuro" id="historico-cliente">Histórico — {history.client.nome}</h2><p className="mt-1 text-sm text-musgo-suave">{history.data.visitas} visitas · Última: {history.data.ultima_visita ? dataFormatada(history.data.ultima_visita) : "sem visitas"} · Total gasto: {moeda(history.data.total_gasto)}</p></div>
              <button aria-label="Fechar histórico" className="rounded-lg p-2 text-musgo-suave hover:bg-oliva-claro/20" onClick={() => setHistory(null)} type="button"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 divide-y divide-musgo-suave/15">
              {history.data.atendimentos.map((visit) => <div className="flex justify-between gap-3 py-3 text-sm" key={visit.id}><span>{dataFormatada(visit.data)} · {visit.hora_inicio.slice(0, 5)}–{visit.hora_fim.slice(0, 5)}</span><strong>{moeda(visit.valor_total)}</strong></div>)}
              {history.data.atendimentos.length === 0 ? <p className="py-4 text-sm text-musgo-suave">Ainda não há atendimentos concluídos.</p> : null}
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}
