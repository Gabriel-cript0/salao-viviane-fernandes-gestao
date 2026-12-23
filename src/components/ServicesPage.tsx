import { useEffect, useState, type FormEvent } from "react";
import { Scissors } from "lucide-react";

import CatalogIcon from "./CatalogIcon";
import { catalogApi, type ServiceRecord } from "../services/api";

const emptyService = {
  nome: "",
  categoria: "",
  duracao_minutos: 60,
  preco: 0,
  comissao_padrao: 0,
  ativo: true,
};

function money(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function ServicesPage() {
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [form, setForm] = useState({ ...emptyService });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadServices(): Promise<void> {
    setLoading(true);
    setError("");
    try {
      const result = await catalogApi.listServices(search, status);
      setServices(result.services);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível carregar os serviços.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadServices(); }, [search, status]);

  function edit(service: ServiceRecord): void {
    setEditingId(service.id);
    setForm({
      nome: service.nome,
      categoria: service.categoria ?? "",
      duracao_minutos: service.duracao_minutos,
      preco: service.preco,
      comissao_padrao: service.comissao_padrao,
      ativo: service.ativo,
    });
  }

  function reset(): void {
    setEditingId(null);
    setForm({ ...emptyService });
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");
    const payload = { ...form, nome: form.nome.trim(), categoria: form.categoria.trim() || null };
    try {
      if (editingId) await catalogApi.updateService(editingId, payload);
      else await catalogApi.createService(payload);
      reset();
      await loadServices();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar o serviço.");
    }
  }

  async function deactivate(service: ServiceRecord): Promise<void> {
    if (!window.confirm(`Desativar o serviço ${service.nome}?`)) return;
    setError("");
    try {
      await catalogApi.deactivateService(service.id);
      await loadServices();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível desativar o serviço.");
    }
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3"><CatalogIcon name="servicos" fallback={Scissors} className="h-7 w-7 object-contain" /><div><h2 className="text-2xl font-extrabold text-oliva-escuro">Serviços</h2><p className="mt-1 text-sm text-musgo-suave">Tabela de serviços, duração e comissão padrão.</p></div></div>
        <div className="flex flex-col gap-2 sm:flex-row"><input aria-label="Buscar serviços" className="rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar serviço" value={search} /><select aria-label="Filtrar serviços por status" className="rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm" onChange={(event) => setStatus(event.target.value)} value={status}><option value="active">Ativos</option><option value="inactive">Inativos</option><option value="all">Todos</option></select></div>
      </header>
      {error ? <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p> : null}
      <form className="surface-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={submit}>
        <h3 className="text-base font-bold text-oliva-escuro sm:col-span-2 lg:col-span-3">{editingId ? "Editar serviço" : "Cadastrar serviço"}</h3>
        <input required maxLength={150} className="rounded-lg border border-musgo-suave/40 px-3 py-2" placeholder="Nome do serviço" value={form.nome} onChange={(event) => setForm({ ...form, nome: event.target.value })} />
        <input maxLength={100} className="rounded-lg border border-musgo-suave/40 px-3 py-2" placeholder="Categoria (ex.: Cabelo)" value={form.categoria} onChange={(event) => setForm({ ...form, categoria: event.target.value })} />
        <label className="flex items-center gap-2 text-sm text-musgo-suave">Duração (min)<input required type="number" min={1} max={1440} className="min-w-0 flex-1 rounded-lg border border-musgo-suave/40 px-3 py-2 text-oliva-escuro" value={form.duracao_minutos} onChange={(event) => setForm({ ...form, duracao_minutos: Number(event.target.value) })} /></label>
        <label className="flex items-center gap-2 text-sm text-musgo-suave">Preço (R$)<input required type="number" min={0} step="0.01" className="min-w-0 flex-1 rounded-lg border border-musgo-suave/40 px-3 py-2 text-oliva-escuro" value={form.preco} onChange={(event) => setForm({ ...form, preco: Number(event.target.value) })} /></label>
        <label className="flex items-center gap-2 text-sm text-musgo-suave">Comissão padrão (%)<input type="number" min={0} max={100} step="0.01" className="min-w-0 flex-1 rounded-lg border border-musgo-suave/40 px-3 py-2 text-oliva-escuro" value={form.comissao_padrao} onChange={(event) => setForm({ ...form, comissao_padrao: Number(event.target.value) })} /></label>
        <select className="rounded-lg border border-musgo-suave/40 px-3 py-2" value={form.ativo ? "active" : "inactive"} onChange={(event) => setForm({ ...form, ativo: event.target.value === "active" })}><option value="active">Ativo</option><option value="inactive">Inativo</option></select>
        <p className="text-xs text-musgo-suave sm:col-span-2 lg:col-span-3">Quando a comissão padrão for 0% ou não definida, vale a porcentagem configurada para a profissional.</p>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3"><button className="rounded-lg bg-oliva-medio px-4 py-2 text-sm font-bold text-white" type="submit">{editingId ? "Salvar alterações" : "Cadastrar serviço"}</button>{editingId ? <button className="rounded-lg border border-musgo-suave/40 px-4 py-2 text-sm font-bold" onClick={reset} type="button">Cancelar</button> : null}</div>
      </form>
      <div className="surface-card overflow-hidden">{loading ? <p className="p-5 text-sm text-musgo-suave">Carregando serviços...</p> : services.length === 0 ? <p className="p-5 text-sm text-musgo-suave">Nenhum serviço encontrado.</p> : <div className="divide-y divide-musgo-suave/15">{services.map((service) => <article className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={service.id}><div><h3 className="font-bold text-oliva-escuro">{service.nome}</h3><p className="mt-1 text-sm text-musgo-suave">{service.categoria ?? "Sem categoria"} · {service.duracao_minutos} min · {money(service.preco)} · Comissão: {service.comissao_padrao > 0 ? `${service.comissao_padrao}%` : "da profissional"} · <span className={service.ativo ? "text-emerald-700" : "text-red-700"}>{service.ativo ? "Ativo" : "Inativo"}</span></p></div><div className="flex gap-2"><button className="rounded-lg border border-musgo-suave/40 px-3 py-2 text-xs font-bold text-oliva-medio" onClick={() => edit(service)} type="button">Editar</button>{service.ativo ? <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700" onClick={() => void deactivate(service)} type="button">Desativar</button> : null}</div></article>)}</div>}</div>
    </section>
  );
}
