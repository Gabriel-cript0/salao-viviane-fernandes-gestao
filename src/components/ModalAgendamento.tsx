import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import type {
  AgendamentoStatus,
  Profissional,
} from "../types";
import type {
  AppointmentClient,
  AppointmentProduct,
  AppointmentService,
} from "../services/api";

interface ItemServicoAgendamento {
  servico_id: string;
  preco_cobrado: number;
  servico?: AppointmentService;
}

interface ItemProdutoAgendamento {
  produto_id: string;
  quantidade: number;
  preco_unitario: number;
  produto?: AppointmentProduct;
}

export interface DadosClienteRapido {
  nome: string;
  telefone: string;
  observacoes?: string | null;
}

export interface DadosModalAgendamento {
  id?: string;
  cliente_id?: string;
  cliente_novo?: DadosClienteRapido;
  profissional_id: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status: AgendamentoStatus;
  observacoes: string;
  servicos: ItemServicoAgendamento[];
  produtos: ItemProdutoAgendamento[];
  valor_total: number;
}

export interface ModalAgendamentoInicial {
  id?: string;
  cliente_id?: string;
  cliente_novo?: DadosClienteRapido;
  profissional_id?: string;
  data?: string;
  hora_inicio?: string;
  hora_fim?: string;
  status?: AgendamentoStatus;
  observacoes?: string | null;
  servicos?: ItemServicoAgendamento[];
  produtos?: ItemProdutoAgendamento[];
  valor_total?: number;
}

interface ModalAgendamentoProps {
  aberto: boolean;
  profissionalBloqueado?: boolean;
  agendamento?: ModalAgendamentoInicial | null;
  clientes: AppointmentClient[];
  profissionais: Profissional[];
  servicos: AppointmentService[];
  produtos: AppointmentProduct[];
  onFechar: () => void;
  onSalvar: (
    dados: DadosModalAgendamento,
  ) => Promise<void> | void;
  onConcluir: (
    dados: DadosModalAgendamento,
  ) => Promise<void> | void;
  onCancelarAgendamento: (
    agendamentoId: string,
  ) => Promise<void> | void;
  onExcluir: (
    agendamentoId: string,
  ) => Promise<void> | void;
}

interface ServicoSelecionado {
  servico_id: string;
  preco_cobrado: number;
  servico?: AppointmentService;
}

interface ProdutoSelecionado {
  produto_id: string;
  quantidade: number;
  preco_unitario: number;
  produto?: AppointmentProduct;
}

const HORARIO_PADRAO_INICIO = "08:00";
const INTERVALO_HORARIO_MINUTOS = 15;

function obterDataHoje(): string {
  const hoje = new Date();

  return [
    hoje.getFullYear(),
    String(hoje.getMonth() + 1).padStart(2, "0"),
    String(hoje.getDate()).padStart(2, "0"),
  ].join("-");
}

function converterHoraParaMinutos(hora: string): number {
  const [horas, minutos] = hora.split(":").map(Number);

  return (horas ?? 0) * 60 + (minutos ?? 0);
}

function formatarMinutosComoHora(
  minutosDoDia: number,
): string {
  const minutosNormalizados =
    ((minutosDoDia % 1440) + 1440) % 1440;

  const horas = Math.floor(minutosNormalizados / 60);
  const minutos = minutosNormalizados % 60;

  return `${String(horas).padStart(2, "0")}:${String(
    minutos,
  ).padStart(2, "0")}`;
}

function gerarHorarios(): string[] {
  const horarios: string[] = [];

  for (
    let minutos = 0;
    minutos < 24 * 60;
    minutos += INTERVALO_HORARIO_MINUTOS
  ) {
    horarios.push(formatarMinutosComoHora(minutos));
  }

  return horarios;
}

function formatarMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function converterValorNumerico(
  valor: string | number | undefined,
): number {
  if (valor === undefined) {
    return 0;
  }

  if (typeof valor === "number") {
    return Number.isFinite(valor) ? valor : 0;
  }

  const valorNormalizado = valor
    .replace(/\s/g, "")
    .replace(/\./g, "")
    .replace(",", ".");

  const numero = Number(valorNormalizado);

  return Number.isFinite(numero) ? numero : 0;
}

function arredondarMoeda(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

function calcularHoraFim(
  horaInicio: string,
  duracaoTotalMinutos: number,
): string {
  const minutosInicio =
    converterHoraParaMinutos(horaInicio);

  return formatarMinutosComoHora(
    minutosInicio + duracaoTotalMinutos,
  );
}

export default function ModalAgendamento({
  aberto,
  profissionalBloqueado = false,
  agendamento,
  clientes,
  profissionais,
  servicos,
  produtos,
  onFechar,
  onSalvar,
  onConcluir,
  onCancelarAgendamento,
  onExcluir,
}: ModalAgendamentoProps) {
  const [clienteId, setClienteId] = useState(
    agendamento?.cliente_id ?? "",
  );

  const [clienteNovo, setClienteNovo] =
    useState<DadosClienteRapido>({
      nome: agendamento?.cliente_novo?.nome ?? "",
      telefone: agendamento?.cliente_novo?.telefone ?? "",
      observacoes:
        agendamento?.cliente_novo?.observacoes ?? "",
    });

  const [cadastrarNovoCliente, setCadastrarNovoCliente] =
    useState(Boolean(agendamento?.cliente_novo));

  const [profissionalId, setProfissionalId] = useState(
    agendamento?.profissional_id ??
      profissionais[0]?.id ??
      "",
  );

  const [data, setData] = useState(
    agendamento?.data ?? obterDataHoje(),
  );

  const [horaInicio, setHoraInicio] = useState(
    agendamento?.hora_inicio ?? HORARIO_PADRAO_INICIO,
  );
  const [horaFim, setHoraFim] = useState(
    agendamento?.hora_fim ?? HORARIO_PADRAO_INICIO,
  );
  const [buscaCliente, setBuscaCliente] = useState("");

  const [observacoes, setObservacoes] = useState(
    agendamento?.observacoes ?? "",
  );

  const [status, setStatus] = useState<AgendamentoStatus>(
    agendamento?.status ?? "agendado",
  );

  const [servicosSelecionados, setServicosSelecionados] =
    useState<ServicoSelecionado[]>(
      agendamento?.servicos ?? [],
    );

  const [produtosSelecionados, setProdutosSelecionados] =
    useState<ProdutoSelecionado[]>(
      agendamento?.produtos ?? [],
    );

  const [servicoParaAdicionar, setServicoParaAdicionar] =
    useState("");

  const [produtoParaAdicionar, setProdutoParaAdicionar] =
    useState("");

  const [quantidadeProduto, setQuantidadeProduto] =
    useState(1);

  const [erro, setErro] = useState("");

  const [salvando, setSalvando] = useState(false);

  const horarios = useMemo(() => gerarHorarios(), []);

  const servicosDoAgendamento = useMemo(
    () =>
      servicosSelecionados
        .map((item) => {
          const servico = servicos.find(
            (itemServico) =>
              itemServico.id === item.servico_id,
          ) ?? item.servico;

          if (!servico) {
            return null;
          }

          return {
            item,
            servico,
          };
        })
        .filter(
          (
            item,
          ): item is {
            item: ServicoSelecionado;
            servico: AppointmentService;
          } => item !== null,
        ),
    [servicos, servicosSelecionados],
  );

  const produtosDoAgendamento = useMemo(
    () =>
      produtosSelecionados
        .map((item) => {
          const produto = produtos.find(
            (itemProduto) =>
              itemProduto.id === item.produto_id,
          ) ?? item.produto;

          if (!produto) {
            return null;
          }

          return {
            item,
            produto,
          };
        })
        .filter(
          (
            item,
          ): item is {
            item: ProdutoSelecionado;
            produto: AppointmentProduct;
          } => item !== null,
        ),
    [produtos, produtosSelecionados],
  );

  const duracaoTotalMinutos = useMemo(
    () =>
      servicosDoAgendamento.reduce(
        (total, item) =>
          total + item.servico.duracao_minutos,
        0,
      ),
    [servicosDoAgendamento],
  );

  const horaFimCalculada = useMemo(
    () =>
      calcularHoraFim(
        horaInicio,
        duracaoTotalMinutos,
      ),
    [horaInicio, duracaoTotalMinutos],
  );

  const clientesFiltrados = useMemo(() => {
    const termo = buscaCliente.trim().toLocaleLowerCase("pt-BR");
    if (!termo) return clientes;
    return clientes.filter(
      (cliente) =>
        cliente.nome.toLocaleLowerCase("pt-BR").includes(termo) ||
        cliente.telefone.toLocaleLowerCase("pt-BR").includes(termo),
    );
  }, [buscaCliente, clientes]);

  const valorTotalServicos = useMemo(
    () =>
      servicosDoAgendamento.reduce(
        (total, item) =>
          total + converterValorNumerico(
            item.item.preco_cobrado,
          ),
        0,
      ),
    [servicosDoAgendamento],
  );

  const valorTotalProdutos = useMemo(
    () =>
      produtosDoAgendamento.reduce(
        (total, item) =>
          total +
          item.item.quantidade *
            converterValorNumerico(
              item.item.preco_unitario,
            ),
        0,
      ),
    [produtosDoAgendamento],
  );

  const valorTotal = useMemo(
    () =>
      arredondarMoeda(
        valorTotalServicos + valorTotalProdutos,
      ),
    [valorTotalServicos, valorTotalProdutos],
  );

  useEffect(() => {
    if (!aberto) {
      return;
    }

    setClienteId(agendamento?.cliente_id ?? "");

    setClienteNovo({
      nome: agendamento?.cliente_novo?.nome ?? "",
      telefone: agendamento?.cliente_novo?.telefone ?? "",
      observacoes:
        agendamento?.cliente_novo?.observacoes ?? "",
    });

    setCadastrarNovoCliente(
      Boolean(agendamento?.cliente_novo),
    );

    setProfissionalId(
      agendamento?.profissional_id ??
        profissionais[0]?.id ??
        "",
    );

    setData(agendamento?.data ?? obterDataHoje());

    setHoraInicio(
      agendamento?.hora_inicio ?? HORARIO_PADRAO_INICIO,
    );
    setHoraFim(
      agendamento?.hora_fim ??
        calcularHoraFim(
          agendamento?.hora_inicio ?? HORARIO_PADRAO_INICIO,
          0,
        ),
    );
    setBuscaCliente("");

    setObservacoes(agendamento?.observacoes ?? "");

    setStatus(agendamento?.status ?? "agendado");

    setServicosSelecionados(agendamento?.servicos ?? []);

    setProdutosSelecionados(agendamento?.produtos ?? []);

    setServicoParaAdicionar("");
    setProdutoParaAdicionar("");
    setQuantidadeProduto(1);
    setErro("");
    setSalvando(false);
  }, [aberto, agendamento, profissionais]);

  useEffect(() => {
    if (clienteId) {
      setCadastrarNovoCliente(false);
    }
  }, [clienteId]);

  if (!aberto) {
    return null;
  }

  function adicionarServico(): void {
    if (!servicoParaAdicionar) {
      return;
    }

    const servico = servicos.find(
      (item) => item.id === servicoParaAdicionar,
    );

    if (!servico) {
      return;
    }

    const servicoJaAdicionado =
      servicosSelecionados.some(
        (item) =>
          item.servico_id === servicoParaAdicionar,
      );

    if (servicoJaAdicionado) {
      setErro("Este serviço já foi adicionado.");
      return;
    }

    const novosItens = [
      ...servicosSelecionados,
      {
        servico_id: servico.id,
        preco_cobrado: converterValorNumerico(servico.preco),
        servico,
      },
    ];
    setServicosSelecionados(novosItens);
    setHoraFim(
      calcularHoraFim(
        horaInicio,
        novosItens.reduce((duration, item) => {
          const selected =
            servicos.find((candidate) => candidate.id === item.servico_id) ??
            item.servico;
          return duration + (selected?.duracao_minutos ?? 0);
        }, 0),
      ),
    );

    setServicoParaAdicionar("");
    setErro("");
  }

  function removerServico(servicoId: string): void {
    const novosItens = servicosSelecionados.filter(
      (item) => item.servico_id !== servicoId,
    );
    setServicosSelecionados(novosItens);
    setHoraFim(
      calcularHoraFim(
        horaInicio,
        novosItens.reduce((duration, item) => {
          const selected =
            servicos.find((candidate) => candidate.id === item.servico_id) ??
            item.servico;
          return duration + (selected?.duracao_minutos ?? 0);
        }, 0),
      ),
    );
  }

  function alterarPrecoServico(
    servicoId: string,
    valor: string,
  ): void {
    const preco = converterValorNumerico(valor);

    setServicosSelecionados((itensAtuais) =>
      itensAtuais.map((item) =>
        item.servico_id === servicoId
          ? {
              ...item,
              preco_cobrado: preco,
            }
          : item,
      ),
    );
  }

  function adicionarProduto(): void {
    if (!produtoParaAdicionar) {
      return;
    }

    const produto = produtos.find(
      (item) => item.id === produtoParaAdicionar,
    );

    if (!produto) {
      return;
    }

    if (quantidadeProduto <= 0) {
      setErro(
        "A quantidade do produto deve ser maior que zero.",
      );
      return;
    }

    const produtoJaAdicionado =
      produtosSelecionados.some(
        (item) =>
          item.produto_id === produtoParaAdicionar,
      );

    if (produtoJaAdicionado) {
      setProdutosSelecionados((itensAtuais) =>
        itensAtuais.map((item) =>
          item.produto_id === produtoParaAdicionar
            ? {
                ...item,
                quantidade:
                  item.quantidade + quantidadeProduto,
              }
            : item,
        ),
      );
    } else {
      setProdutosSelecionados((itensAtuais) => [
        ...itensAtuais,
        {
          produto_id: produto.id,
          quantidade: quantidadeProduto,
          preco_unitario: converterValorNumerico(
            produto.preco_venda,
          ),
        },
      ]);
    }

    setProdutoParaAdicionar("");
    setQuantidadeProduto(1);
    setErro("");
  }

  function removerProduto(produtoId: string): void {
    setProdutosSelecionados((itensAtuais) =>
      itensAtuais.filter(
        (item) => item.produto_id !== produtoId,
      ),
    );
  }

  function alterarQuantidadeProduto(
    produtoId: string,
    quantidade: number,
  ): void {
    const quantidadeNormalizada = Math.max(
      1,
      Math.floor(quantidade),
    );

    setProdutosSelecionados((itensAtuais) =>
      itensAtuais.map((item) =>
        item.produto_id === produtoId
          ? {
              ...item,
              quantidade: quantidadeNormalizada,
            }
          : item,
      ),
    );
  }

  function alterarPrecoProduto(
    produtoId: string,
    valor: string,
  ): void {
    const preco = converterValorNumerico(valor);

    setProdutosSelecionados((itensAtuais) =>
      itensAtuais.map((item) =>
        item.produto_id === produtoId
          ? {
              ...item,
              preco_unitario: preco,
            }
          : item,
      ),
    );
  }

  function validarFormulario(): boolean {
    if (!profissionalId) {
      setErro("Selecione um profissional.");
      return false;
    }

    if (!data) {
      setErro("Selecione uma data.");
      return false;
    }

    if (!horaInicio) {
      setErro("Selecione o horário de início.");
      return false;
    }

    if (cadastrarNovoCliente) {
      if (!clienteNovo.nome.trim()) {
        setErro("Informe o nome do novo cliente.");
        return false;
      }

      if (!clienteNovo.telefone.trim()) {
        setErro("Informe o telefone do novo cliente.");
        return false;
      }

    } else if (!clienteId) {
      setErro("Selecione um cliente.");
      return false;
    }

    if (servicosSelecionados.length === 0) {
      setErro(
        "Adicione pelo menos um serviço ao agendamento.",
      );
      return false;
    }

    if (duracaoTotalMinutos <= 0) {
      setErro("A duração total dos serviços é inválida.");
      return false;
    }

    if (duracaoTotalMinutos > 24 * 60) {
      setErro(
        "A duração total dos serviços não pode ultrapassar 24 horas.",
      );
      return false;
    }

    if (
      !horaFim ||
      converterHoraParaMinutos(horaFim) <=
        converterHoraParaMinutos(horaInicio)
    ) {
      setErro("A hora de fim deve ser posterior à hora de início.");
      return false;
    }

    for (const produto of produtosSelecionados) {
      if (produto.quantidade <= 0) {
        setErro(
          "Todos os produtos devem ter quantidade maior que zero.",
        );
        return false;
      }
    }

    setErro("");
    return true;
  }

  async function montarDados(): Promise<DadosModalAgendamento | null> {
    if (!validarFormulario()) {
      return null;
    }

    return {
      id: agendamento?.id,
      cliente_id: cadastrarNovoCliente ? undefined : clienteId || undefined,
      cliente_novo: cadastrarNovoCliente
        ? {
            nome: clienteNovo.nome.trim(),
            telefone: clienteNovo.telefone.trim(),
            observacoes:
              clienteNovo.observacoes?.trim() || null,
          }
        : undefined,
      profissional_id: profissionalId,
      data,
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      status,
      observacoes: observacoes.trim(),
      servicos: servicosSelecionados.map((item) => ({
        servico_id: item.servico_id,
        preco_cobrado: arredondarMoeda(
          converterValorNumerico(item.preco_cobrado),
        ),
      })),
      produtos: produtosSelecionados.map((item) => ({
        produto_id: item.produto_id,
        quantidade: item.quantidade,
        preco_unitario: arredondarMoeda(
          converterValorNumerico(item.preco_unitario),
        ),
      })),
      valor_total: valorTotal,
    };
  }

  async function tratarSalvar(
    evento: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    evento.preventDefault();

    if (salvando) {
      return;
    }

    setSalvando(true);
    setErro("");

    try {
      const dados = await montarDados();

      if (!dados) {
        setSalvando(false);
        return;
      }

      await onSalvar(dados);
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o agendamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function tratarConcluir(): Promise<void> {
    if (salvando) {
      return;
    }

    setSalvando(true);
    setErro("");

    try {
      const dados = await montarDados();

      if (!dados) {
        setSalvando(false);
        return;
      }

      await onConcluir({
        ...dados,
        status: "concluido",
      });
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível concluir o atendimento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function tratarCancelar(): Promise<void> {
    if (!agendamento?.id || salvando) {
      return;
    }

    setSalvando(true);
    setErro("");

    try {
      await onCancelarAgendamento(agendamento.id);
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível cancelar o agendamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function tratarExcluir(): Promise<void> {
    if (!agendamento?.id || salvando) {
      return;
    }

    setSalvando(true);
    setErro("");

    try {
      await onExcluir(agendamento.id);
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível excluir o agendamento.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      className={[
        "fixed inset-0 z-50 flex items-end justify-center",
        "bg-oliva-escuro/60 p-0 backdrop-blur-sm",
        "sm:items-center sm:p-4",
      ].join(" ")}
      role="presentation"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) {
          onFechar();
        }
      }}
    >
      <div
        className={[
          "flex max-h-[96vh] w-full max-w-5xl flex-col",
          "overflow-hidden rounded-t-2xl bg-fundo-app shadow-modal",
          "sm:max-h-[92vh] sm:rounded-2xl",
        ].join(" ")}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-agendamento-titulo"
      >
        <div className="flex items-start justify-between border-b border-musgo-suave/25 bg-superficie px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-musgo-suave">
              Agenda
            </p>

            <h2
              id="modal-agendamento-titulo"
              className="mt-1 text-xl font-bold text-oliva-escuro"
            >
              {agendamento?.id
                ? "Editar agendamento"
                : "Novo agendamento"}
            </h2>
          </div>

          <button
            type="button"
            className={[
              "rounded-lg p-2 text-xl leading-none",
              "text-musgo-suave transition hover:bg-oliva-claro/30",
              "hover:text-oliva-escuro focus:outline-none",
              "focus:ring-2 focus:ring-lima-vibrante",
            ].join(" ")}
            onClick={onFechar}
            aria-label="Fechar modal"
          >
            ×
          </button>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={tratarSalvar}
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {erro ? (
              <div
                className={[
                  "mb-5 rounded-xl border border-red-300",
                  "bg-red-50 px-4 py-3 text-sm font-medium",
                  "text-red-700",
                ].join(" ")}
                role="alert"
              >
                {erro}
              </div>
            ) : null}

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="space-y-4">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-oliva-escuro">
                    Dados do atendimento
                  </h3>

                  <div className="mt-3 h-px bg-musgo-suave/20" />
                </div>

                <div>
                  <label
                    className="mb-1.5 block text-sm font-semibold text-oliva-escuro"
                    htmlFor="agendamento-cliente"
                  >
                    Cliente
                  </label>

                  {!cadastrarNovoCliente ? (
                    <div className="space-y-2">
                      <input
                        aria-label="Buscar cliente por nome ou telefone"
                        className="w-full rounded-lg border border-musgo-suave/50 bg-superficie px-3 py-2 text-sm text-oliva-escuro"
                        onChange={(evento) => setBuscaCliente(evento.target.value)}
                        placeholder="Buscar por nome ou telefone"
                        value={buscaCliente}
                      />
                      <div className="flex gap-2">
                        <select
                          id="agendamento-cliente"
                          value={clienteId}
                          onChange={(evento) =>
                            setClienteId(evento.target.value)
                          }
                          className={[
                            "min-w-0 flex-1 rounded-lg border",
                            "border-musgo-suave/50 bg-superficie",
                            "px-3 py-2.5 text-sm text-oliva-escuro",
                            "focus:border-oliva-medio focus:outline-none",
                            "focus:ring-2 focus:ring-lima-vibrante",
                          ].join(" ")}
                        >
                          <option value="">Selecione um cliente</option>
                          {clientesFiltrados.map((cliente) => (
                            <option key={cliente.id} value={cliente.id}>
                              {cliente.nome} — {cliente.telefone}
                            </option>
                          ))}
                          {clienteId &&
                          !clientesFiltrados.some((client) => client.id === clienteId) ? (
                            <option value={clienteId}>
                              Cliente deste agendamento
                            </option>
                          ) : null}
                        </select>
                        <button
                          type="button"
                          className={[
                            "shrink-0 rounded-lg border",
                            "border-oliva-medio px-3 py-2",
                            "text-sm font-bold text-oliva-medio",
                            "transition hover:bg-oliva-claro/25",
                          ].join(" ")}
                          onClick={() => {
                            setCadastrarNovoCliente(true);
                            setClienteId("");
                          }}
                        >
                          + Nova cliente
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-oliva-claro bg-oliva-claro/15 p-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            className="mb-1 block text-xs font-semibold text-oliva-medio"
                            htmlFor="cliente-novo-nome"
                          >
                            Nome
                          </label>

                          <input
                            id="cliente-novo-nome"
                            type="text"
                            value={clienteNovo.nome}
                            onChange={(evento) =>
                              setClienteNovo((atual) => ({
                                ...atual,
                                nome: evento.target.value,
                              }))
                            }
                            placeholder="Nome completo"
                            className={[
                              "w-full rounded-lg border",
                              "border-musgo-suave/50 bg-superficie",
                              "px-3 py-2 text-sm text-oliva-escuro",
                              "focus:border-oliva-medio",
                              "focus:outline-none focus:ring-2",
                              "focus:ring-lima-vibrante",
                            ].join(" ")}
                          />
                        </div>

                        <div>
                          <label
                            className="mb-1 block text-xs font-semibold text-oliva-medio"
                            htmlFor="cliente-novo-telefone"
                          >
                            Telefone
                          </label>

                          <input
                            id="cliente-novo-telefone"
                            type="tel"
                            value={clienteNovo.telefone}
                            onChange={(evento) =>
                              setClienteNovo((atual) => ({
                                ...atual,
                                telefone: evento.target.value,
                              }))
                            }
                            placeholder="(00) 00000-0000"
                            className={[
                              "w-full rounded-lg border",
                              "border-musgo-suave/50 bg-superficie",
                              "px-3 py-2 text-sm text-oliva-escuro",
                              "focus:border-oliva-medio",
                              "focus:outline-none focus:ring-2",
                              "focus:ring-lima-vibrante",
                            ].join(" ")}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        className="mt-2 text-xs font-bold text-oliva-medio underline underline-offset-2"
                        onClick={() => {
                          setCadastrarNovoCliente(false);
                          setClienteNovo({
                            nome: "",
                            telefone: "",
                            observacoes: "",
                          });
                        }}
                      >
                        Usar cliente já cadastrado
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      className="mb-1.5 block text-sm font-semibold text-oliva-escuro"
                      htmlFor="agendamento-profissional"
                    >
                      Profissional
                    </label>

                    <select
                      id="agendamento-profissional"
                      value={profissionalId}
                      disabled={profissionalBloqueado}
                      onChange={(evento) =>
                        setProfissionalId(evento.target.value)
                      }
                      className={[
                        "w-full rounded-lg border",
                        "border-musgo-suave/50 bg-superficie",
                        "px-3 py-2.5 text-sm text-oliva-escuro",
                        profissionalBloqueado ? "opacity-70" : "",
                        "focus:border-oliva-medio focus:outline-none",
                        "focus:ring-2 focus:ring-lima-vibrante",
                      ].join(" ")}
                    >
                      <option value="">
                        Selecione
                      </option>

                      {profissionais
                        .filter((profissional) => profissional.ativo)
                        .map((profissional) => (
                          <option
                            key={profissional.id}
                            value={profissional.id}
                          >
                            {profissional.nome}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className="mb-1.5 block text-sm font-semibold text-oliva-escuro"
                      htmlFor="agendamento-data"
                    >
                      Data
                    </label>

                    <input
                      id="agendamento-data"
                      type="date"
                      value={data}
                      onChange={(evento) =>
                        setData(evento.target.value)
                      }
                      className={[
                        "w-full rounded-lg border",
                        "border-musgo-suave/50 bg-superficie",
                        "px-3 py-2.5 text-sm text-oliva-escuro",
                        "focus:border-oliva-medio focus:outline-none",
                        "focus:ring-2 focus:ring-lima-vibrante",
                      ].join(" ")}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      className="mb-1.5 block text-sm font-semibold text-oliva-escuro"
                      htmlFor="agendamento-hora-inicio"
                    >
                      Hora de início
                    </label>

                    <select
                      id="agendamento-hora-inicio"
                      value={horaInicio}
                      onChange={(evento) =>
                        (() => {
                          const nextStart = evento.target.value;
                          setHoraInicio(nextStart);
                          setHoraFim(
                            calcularHoraFim(
                              nextStart,
                              duracaoTotalMinutos,
                            ),
                          );
                        })()
                      }
                      className={[
                        "w-full rounded-lg border",
                        "border-musgo-suave/50 bg-superficie",
                        "px-3 py-2.5 text-sm text-oliva-escuro",
                        "focus:border-oliva-medio focus:outline-none",
                        "focus:ring-2 focus:ring-lima-vibrante",
                      ].join(" ")}
                    >
                      {horarios.map((horario) => (
                        <option key={horario} value={horario}>
                          {horario}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className="mb-1.5 block text-sm font-semibold text-oliva-escuro"
                      htmlFor="agendamento-hora-fim"
                    >
                      Hora de fim
                    </label>

                    <input
                      id="agendamento-hora-fim"
                      type="time"
                      value={horaFim}
                      onChange={(evento) => setHoraFim(evento.target.value)}
                      className={[
                        "w-full rounded-lg border",
                        "border-oliva-claro bg-oliva-claro/20",
                        "px-3 py-2.5 text-sm font-bold",
                        "text-oliva-escuro",
                      ].join(" ")}
                    />

                    <p className="mt-1 text-xs text-musgo-suave">
                      {duracaoTotalMinutos} minutos de serviços (sugestão: {horaFimCalculada})
                    </p>
                  </div>
                </div>

                <div>
                  <label
                    className="mb-1.5 block text-sm font-semibold text-oliva-escuro"
                    htmlFor="agendamento-observacoes"
                  >
                    Observações
                  </label>

                  <textarea
                    id="agendamento-observacoes"
                    value={observacoes}
                    onChange={(evento) =>
                      setObservacoes(evento.target.value)
                    }
                    rows={3}
                    placeholder="Observações do atendimento"
                    className={[
                      "w-full resize-y rounded-lg border",
                      "border-musgo-suave/50 bg-superficie",
                      "px-3 py-2.5 text-sm text-oliva-escuro",
                      "focus:border-oliva-medio focus:outline-none",
                      "focus:ring-2 focus:ring-lima-vibrante",
                    ].join(" ")}
                  />
                </div>

                <div>
                  <label
                    className="mb-1.5 block text-sm font-semibold text-oliva-escuro"
                    htmlFor="agendamento-status"
                  >
                    Status
                  </label>

                  <select
                    id="agendamento-status"
                    value={status}
                    onChange={(evento) =>
                      setStatus(
                        evento.target.value as AgendamentoStatus,
                      )
                    }
                    className={[
                      "w-full rounded-lg border",
                      "border-musgo-suave/50 bg-superficie",
                      "px-3 py-2.5 text-sm text-oliva-escuro",
                      "focus:border-oliva-medio focus:outline-none",
                      "focus:ring-2 focus:ring-lima-vibrante",
                    ].join(" ")}
                  >
                    <option value="agendado">Agendado</option>
                    <option value="concluido">Concluído</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                </div>
              </section>

              <section className="space-y-5">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-oliva-escuro">
                      Serviços
                    </h3>

                    <span className="rounded-full bg-oliva-claro/40 px-2.5 py-1 text-xs font-bold text-oliva-medio">
                      {servicosDoAgendamento.length}{" "}
                      selecionado(s)
                    </span>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <select
                      value={servicoParaAdicionar}
                      onChange={(evento) =>
                        setServicoParaAdicionar(
                          evento.target.value,
                        )
                      }
                      className={[
                        "min-w-0 flex-1 rounded-lg border",
                        "border-musgo-suave/50 bg-superficie",
                        "px-3 py-2.5 text-sm text-oliva-escuro",
                        "focus:border-oliva-medio focus:outline-none",
                        "focus:ring-2 focus:ring-lima-vibrante",
                      ].join(" ")}
                    >
                      <option value="">
                        Escolha um serviço
                      </option>

                      {servicos
                        .filter((servico) => servico.ativo)
                        .map((servico) => (
                          <option
                            key={servico.id}
                            value={servico.id}
                          >
                            {                            servico.nome} —{" "}
                            {formatarMoeda(
                              converterValorNumerico(
                                servico.preco,
                              ),
                            )}
                          </option>
                        ))}
                    </select>

                    <button
                      type="button"
                      className={[
                        "rounded-lg bg-oliva-medio px-3 py-2",
                        "text-sm font-bold text-white transition",
                        "hover:bg-oliva-escuro",
                        "focus:outline-none focus:ring-2",
                        "focus:ring-lima-vibrante",
                      ].join(" ")}
                      onClick={adicionarServico}
                    >
                      Adicionar
                    </button>
                  </div>

                  <div className="mt-3 space-y-2">
                    {servicosDoAgendamento.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-musgo-suave/40 bg-superficie p-4 text-center text-sm text-musgo-suave">
                        Nenhum serviço adicionado.
                      </div>
                    ) : (
                      servicosDoAgendamento.map(
                        ({ item, servico }) => (
                          <div
                            key={servico.id}
                            className="rounded-xl border border-musgo-suave/20 bg-superficie p-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-oliva-escuro">
                                  {servico.nome}
                                </p>

                                <p className="mt-0.5 text-xs text-musgo-suave">
                                  {servico.duracao_minutos}{" "}
                                  minutos
                                </p>
                              </div>

                              <button
                                type="button"
                                className="shrink-0 text-xs font-bold text-red-600 hover:underline"
                                onClick={() =>
                                  removerServico(servico.id)
                                }
                              >
                                Remover
                              </button>
                            </div>

                            <div className="mt-2 flex items-center gap-2">
                              <label
                                className="text-xs font-semibold text-musgo-suave"
                                htmlFor={`preco-servico-${servico.id}`}
                              >
                                Preço:
                              </label>

                              <input
                                id={`preco-servico-${servico.id}`}
                                type="text"
                                inputMode="decimal"
                                disabled={profissionalBloqueado}
                                value={String(
                                  item.preco_cobrado,
                                ).replace(".", ",")}
                                onChange={(evento) =>
                                  alterarPrecoServico(
                                    servico.id,
                                    evento.target.value,
                                  )
                                }
                                className={[
                                  "w-28 rounded-lg border",
                                  "border-musgo-suave/40",
                                  "px-2 py-1.5 text-sm",
                                  "text-oliva-escuro",
                                  "focus:border-oliva-medio",
                                  "focus:outline-none focus:ring-2",
                                  "focus:ring-lima-vibrante",
                                ].join(" ")}
                              />

                              <span className="ml-auto text-sm font-bold text-oliva-medio">
                                {formatarMoeda(
                                  converterValorNumerico(
                                    item.preco_cobrado,
                                  ),
                                )}
                              </span>
                            </div>
                          </div>
                        ),
                      )
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-oliva-escuro">
                      Produtos vendidos
                    </h3>

                    <span className="rounded-full bg-oliva-claro/40 px-2.5 py-1 text-xs font-bold text-oliva-medio">
                      {produtosDoAgendamento.length}{" "}
                      produto(s)
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_80px_auto]">
                    <select
                      value={produtoParaAdicionar}
                      onChange={(evento) =>
                        setProdutoParaAdicionar(
                          evento.target.value,
                        )
                      }
                      className={[
                        "min-w-0 rounded-lg border",
                        "border-musgo-suave/50 bg-superficie",
                        "px-3 py-2.5 text-sm text-oliva-escuro",
                        "focus:border-oliva-medio focus:outline-none",
                        "focus:ring-2 focus:ring-lima-vibrante",
                      ].join(" ")}
                    >
                      <option value="">
                        Escolha um produto
                      </option>

                      {produtos
                        .filter((produto) => produto.ativo)
                        .map((produto) => (
                          <option
                            key={produto.id}
                            value={produto.id}
                          >
                            {produto.nome} —{" "}
                            {formatarMoeda(
                              converterValorNumerico(
                                produto.preco_venda,
                              ),
                            )}
                          </option>
                        ))}
                    </select>

                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={quantidadeProduto}
                      onChange={(evento) =>
                        setQuantidadeProduto(
                          Math.max(
                            1,
                            Number(evento.target.value),
                          ),
                        )
                      }
                      aria-label="Quantidade do produto"
                      className={[
                        "w-full rounded-lg border",
                        "border-musgo-suave/50 bg-superficie",
                        "px-3 py-2.5 text-center text-sm",
                        "text-oliva-escuro focus:border-oliva-medio",
                        "focus:outline-none focus:ring-2",
                        "focus:ring-lima-vibrante",
                      ].join(" ")}
                    />

                    <button
                      type="button"
                      className={[
                        "rounded-lg bg-oliva-medio px-3 py-2",
                        "text-sm font-bold text-white transition",
                        "hover:bg-oliva-escuro",
                        "focus:outline-none focus:ring-2",
                        "focus:ring-lima-vibrante",
                      ].join(" ")}
                      onClick={adicionarProduto}
                    >
                      Adicionar
                    </button>
                  </div>

                  <div className="mt-3 space-y-2">
                    {produtosDoAgendamento.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-musgo-suave/40 bg-superficie p-4 text-center text-sm text-musgo-suave">
                        Nenhum produto adicionado.
                      </div>
                    ) : (
                      produtosDoAgendamento.map(
                        ({ item, produto }) => (
                          <div
                            key={produto.id}
                            className="rounded-xl border border-musgo-suave/20 bg-superficie p-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-oliva-escuro">
                                  {produto.nome}
                                </p>

                                <p className="mt-0.5 text-xs text-musgo-suave">
                                  Estoque atual:{" "}
                                  {produto.quantidade_estoque}
                                </p>
                              </div>

                              <button
                                type="button"
                                className="shrink-0 text-xs font-bold text-red-600 hover:underline"
                                onClick={() =>
                                  removerProduto(produto.id)
                                }
                              >
                                Remover
                              </button>
                            </div>

                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <div>
                                <label
                                  className="mb-1 block text-xs font-semibold text-musgo-suave"
                                  htmlFor={`quantidade-produto-${produto.id}`}
                                >
                                  Quantidade
                                </label>

                                <input
                                  id={`quantidade-produto-${produto.id}`}
                                  type="number"
                                  min={1}
                                  step={1}
                                  value={item.quantidade}
                                  onChange={(evento) =>
                                    alterarQuantidadeProduto(
                                      produto.id,
                                      Number(
                                        evento.target.value,
                                      ),
                                    )
                                  }
                                  className={[
                                    "w-full rounded-lg border",
                                    "border-musgo-suave/40",
                                    "px-2 py-1.5 text-sm",
                                    "text-oliva-escuro",
                                    "focus:border-oliva-medio",
                                    "focus:outline-none",
                                    "focus:ring-2",
                                    "focus:ring-lima-vibrante",
                                  ].join(" ")}
                                />
                              </div>

                              <div>
                                <label
                                  className="mb-1 block text-xs font-semibold text-musgo-suave"
                                  htmlFor={`preco-produto-${produto.id}`}
                                >
                                  Preço unitário
                                </label>

                                <input
                                  id={`preco-produto-${produto.id}`}
                                  type="text"
                                  inputMode="decimal"
                                  disabled={profissionalBloqueado}
                                  value={String(
                                    item.preco_unitario,
                                  ).replace(".", ",")}
                                  onChange={(evento) =>
                                    alterarPrecoProduto(
                                      produto.id,
                                      evento.target.value,
                                    )
                                  }
                                  className={[
                                    "w-full rounded-lg border",
                                    "border-musgo-suave/40",
                                    "px-2 py-1.5 text-sm",
                                    "text-oliva-escuro",
                                    "focus:border-oliva-medio",
                                    "focus:outline-none",
                                    "focus:ring-2",
                                    "focus:ring-lima-vibrante",
                                  ].join(" ")}
                                />
                              </div>
                            </div>

                            <p className="mt-2 text-right text-sm font-bold text-oliva-medio">
                              Subtotal:{" "}
                              {formatarMoeda(
                                item.quantidade *
                                  converterValorNumerico(
                                    item.preco_unitario,
                                  ),
                              )}
                            </p>
                          </div>
                        ),
                      )
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-oliva-claro bg-oliva-claro/20 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-musgo-suave">
                        Resumo financeiro
                      </p>

                      <p className="mt-1 text-sm text-oliva-medio">
                        Serviços:{" "}
                        {formatarMoeda(valorTotalServicos)}
                      </p>

                      <p className="text-sm text-oliva-medio">
                        Produtos:{" "}
                        {formatarMoeda(valorTotalProdutos)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs font-bold uppercase tracking-wide text-musgo-suave">
                        Valor total
                      </p>

                      <p className="mt-1 text-2xl font-extrabold text-oliva-escuro">
                        {formatarMoeda(valorTotal)}
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-musgo-suave/25 bg-superficie px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              {agendamento?.id ? (
                <>
                  <button
                    type="button"
                    disabled={salvando}
                    className={[
                      "rounded-lg border border-red-300",
                      "px-3 py-2 text-sm font-bold text-red-600",
                      "transition hover:bg-red-50",
                      "disabled:cursor-not-allowed",
                      "disabled:opacity-50",
                    ].join(" ")}
                    onClick={tratarExcluir}
                  >
                    Excluir
                  </button>

                  <button
                    type="button"
                    disabled={salvando || status === "cancelado"}
                    className={[
                      "rounded-lg border border-orange-300",
                      "px-3 py-2 text-sm font-bold text-orange-700",
                      "transition hover:bg-orange-50",
                      "disabled:cursor-not-allowed",
                      "disabled:opacity-50",
                    ].join(" ")}
                    onClick={tratarCancelar}
                  >
                    Cancelar Agendamento
                  </button>
                </>
              ) : null}

              <div className="flex-1" />

              <button
                type="button"
                disabled={salvando}
                className={[
                  "rounded-lg border border-musgo-suave/40",
                  "px-4 py-2 text-sm font-bold text-oliva-medio",
                  "transition hover:bg-oliva-claro/25",
                  "disabled:cursor-not-allowed",
                  "disabled:opacity-50",
                ].join(" ")}
                onClick={onFechar}
              >
                Fechar
              </button>

              <button
                type="submit"
                disabled={salvando}
                className={[
                  "rounded-lg bg-oliva-medio px-4 py-2",
                  "text-sm font-bold text-white transition",
                  "hover:bg-oliva-escuro",
                  "disabled:cursor-not-allowed",
                  "disabled:opacity-50",
                ].join(" ")}
              >
                {salvando ? "Salvando..." : "Salvar"}
              </button>

              <button
                type="button"
                disabled={salvando || status === "cancelado"}
                className={[
                  "rounded-lg bg-lima-vibrante px-4 py-2",
                  "text-sm font-extrabold text-oliva-escuro",
                  "transition hover:bg-oliva-claro",
                  "disabled:cursor-not-allowed",
                  "disabled:opacity-50",
                ].join(" ")}
                onClick={tratarConcluir}
              >
                Concluir Atendimento
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}