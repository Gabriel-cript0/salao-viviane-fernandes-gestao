import { useEffect, useState, type FormEvent } from "react";
import { Package } from "lucide-react";

import CatalogIcon from "./CatalogIcon";
import { catalogApi, type ProductRecord } from "../services/api";

const emptyProduct = {
  nome: "",
  marca: "",
  categoria: "",
  preco_venda: 0,
  preco_custo: null as number | null,
  quantidade_estoque: null as number | null,
  estoque_controlado: false,
  comissao_venda: 0,
  ativo: true,
};

function money(value: number | null): string {
  if (value === null) return "—";
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function ProductsPage() {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [form, setForm] = useState({ ...emptyProduct });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadProducts(): Promise<void> {
    setLoading(true);
    setError("");
    try {
      const result = await catalogApi.listProducts(search, status);
      setProducts(result.products);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível carregar os produtos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadProducts(); }, [search, status]);

  function edit(product: ProductRecord): void {
    setEditingId(product.id);
    setForm({
      nome: product.nome,
      marca: product.marca ?? "",
      categoria: product.categoria ?? "",
      preco_venda: product.preco_venda,
      preco_custo: product.preco_custo,
      quantidade_estoque: product.estoque_controlado ? product.quantidade_estoque : null,
      estoque_controlado: product.estoque_controlado,
      comissao_venda: product.comissao_venda,
      ativo: product.ativo,
    });
  }

  function reset(): void {
    setEditingId(null);
    setForm({ ...emptyProduct });
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");
    const payload = {
      ...form,
      nome: form.nome.trim(),
      marca: form.marca.trim() || null,
      categoria: form.categoria.trim() || null,
      quantidade_estoque: form.estoque_controlado ? form.quantidade_estoque ?? 0 : 0,
    };
    try {
      if (editingId) await catalogApi.updateProduct(editingId, payload);
      else await catalogApi.createProduct(payload);
      reset();
      await loadProducts();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar o produto.");
    }
  }

  async function deactivate(product: ProductRecord): Promise<void> {
    if (!window.confirm(`Desativar o produto ${product.nome}?`)) return;
    setError("");
    try {
      await catalogApi.deactivateProduct(product.id);
      await loadProducts();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível desativar o produto.");
    }
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3"><CatalogIcon name="produtos" fallback={Package} className="h-7 w-7 object-contain" /><div><h2 className="text-2xl font-extrabold text-oliva-escuro">Produtos</h2><p className="mt-1 text-sm text-musgo-suave">Produtos, preços, comissão e controle de estoque.</p></div></div>
        <div className="flex flex-col gap-2 sm:flex-row"><input aria-label="Buscar produtos" className="rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm" onChange={(event) => setSearch(event.target.value)} placeholder="Buscar produto" value={search} /><select aria-label="Filtrar produtos por status" className="rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm" onChange={(event) => setStatus(event.target.value)} value={status}><option value="active">Ativos</option><option value="inactive">Inativos</option><option value="all">Todos</option></select></div>
      </header>
      {error ? <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p> : null}
      <form className="surface-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={submit}>
        <h3 className="text-base font-bold text-oliva-escuro sm:col-span-2 lg:col-span-3">{editingId ? "Editar produto" : "Cadastrar produto"}</h3>
        <input required maxLength={150} className="rounded-lg border border-musgo-suave/40 px-3 py-2" placeholder="Nome do produto" value={form.nome} onChange={(event) => setForm({ ...form, nome: event.target.value })} />
        <input maxLength={100} className="rounded-lg border border-musgo-suave/40 px-3 py-2" placeholder="Marca (opcional)" value={form.marca} onChange={(event) => setForm({ ...form, marca: event.target.value })} />
        <input maxLength={100} className="rounded-lg border border-musgo-suave/40 px-3 py-2" placeholder="Categoria (opcional)" value={form.categoria} onChange={(event) => setForm({ ...form, categoria: event.target.value })} />
        <label className="flex items-center gap-2 text-sm text-musgo-suave">Venda (R$)<input required type="number" min={0} step="0.01" className="min-w-0 flex-1 rounded-lg border border-musgo-suave/40 px-3 py-2 text-oliva-escuro" value={form.preco_venda} onChange={(event) => setForm({ ...form, preco_venda: Number(event.target.value) })} /></label>
        <label className="flex items-center gap-2 text-sm text-musgo-suave">Custo (R$)<input type="number" min={0} step="0.01" className="min-w-0 flex-1 rounded-lg border border-musgo-suave/40 px-3 py-2 text-oliva-escuro" value={form.preco_custo ?? ""} onChange={(event) => setForm({ ...form, preco_custo: event.target.value === "" ? null : Number(event.target.value) })} /></label>
        <label className="flex items-center gap-2 text-sm text-musgo-suave">Comissão (%)<input type="number" min={0} max={100} step="0.01" className="min-w-0 flex-1 rounded-lg border border-musgo-suave/40 px-3 py-2 text-oliva-escuro" value={form.comissao_venda} onChange={(event) => setForm({ ...form, comissao_venda: Number(event.target.value) })} /></label>
        <label className="flex items-center gap-2 text-sm text-musgo-suave"><input checked={form.estoque_controlado} onChange={(event) => setForm({ ...form, estoque_controlado: event.target.checked, quantidade_estoque: event.target.checked ? form.quantidade_estoque ?? 0 : null })} type="checkbox" /> Controlar estoque</label>
        <label className="flex items-center gap-2 text-sm text-musgo-suave">Estoque<input disabled={!form.estoque_controlado} type="number" min={0} step={1} className="min-w-0 flex-1 rounded-lg border border-musgo-suave/40 px-3 py-2 text-oliva-escuro disabled:bg-gray-100" value={form.quantidade_estoque ?? ""} onChange={(event) => setForm({ ...form, quantidade_estoque: event.target.value === "" ? null : Number(event.target.value) })} /></label>
        <select className="rounded-lg border border-musgo-suave/40 px-3 py-2" value={form.ativo ? "active" : "inactive"} onChange={(event) => setForm({ ...form, ativo: event.target.value === "active" })}><option value="active">Ativo</option><option value="inactive">Inativo</option></select>
        <p className="text-xs text-musgo-suave sm:col-span-2 lg:col-span-3">Sem controle de estoque, a venda não altera a quantidade disponível. Produtos controlados só baixam ao concluir o atendimento.</p>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3"><button className="rounded-lg bg-oliva-medio px-4 py-2 text-sm font-bold text-white" type="submit">{editingId ? "Salvar alterações" : "Cadastrar produto"}</button>{editingId ? <button className="rounded-lg border border-musgo-suave/40 px-4 py-2 text-sm font-bold" onClick={reset} type="button">Cancelar</button> : null}</div>
      </form>
      <div className="surface-card overflow-hidden">{loading ? <p className="p-5 text-sm text-musgo-suave">Carregando produtos...</p> : products.length === 0 ? <p className="p-5 text-sm text-musgo-suave">Nenhum produto encontrado.</p> : <div className="divide-y divide-musgo-suave/15">{products.map((product) => <article className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" key={product.id}><div><h3 className="font-bold text-oliva-escuro">{product.nome}</h3><p className="mt-1 text-sm text-musgo-suave">{[product.marca, product.categoria].filter(Boolean).join(" · ") || "Sem marca/categoria"} · Venda {money(product.preco_venda)} · Custo {money(product.preco_custo)} · Comissão {product.comissao_venda}% · {product.estoque_controlado ? `${product.quantidade_estoque} em estoque` : "Estoque não controlado"} · <span className={product.ativo ? "text-emerald-700" : "text-red-700"}>{product.ativo ? "Ativo" : "Inativo"}</span></p></div><div className="flex gap-2"><button className="rounded-lg border border-musgo-suave/40 px-3 py-2 text-xs font-bold text-oliva-medio" onClick={() => edit(product)} type="button">Editar</button>{product.ativo ? <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700" onClick={() => void deactivate(product)} type="button">Desativar</button> : null}</div></article>)}</div>}</div>
    </section>
  );
}
