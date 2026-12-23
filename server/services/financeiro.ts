import {
  and,
  eq,
  gte,
  gt,
  lt,
  lte,
  ne,
  sql,
} from "drizzle-orm";

import { db } from "../database";
import {
  agendamento_produtos,
  agendamento_servicos,
  agendamentos,
  bloqueios_agenda,
  profissionais,
  produtos,
  servicos,
} from "../database/schema";

export interface ConcluirAgendamentoResultado {
  agendamento_id: string;
  status: "concluido";
  quantidade_produtos_baixados: number;
  valor_total: number;
}

export interface RelatorioComissaoProfissional {
  profissional_id: string;
  profissional_nome: string;
  porcentagem_comissao: number;
  quantidade_atendimentos_concluidos: number;
  quantidade_atendimentos_cancelados: number;
  total_faturado_servicos: number;
  total_faturado_produtos: number;
  total_faturado: number;
  total_comissao_servicos: number;
  total_comissao_produtos: number;
  total_comissao: number;
}

export interface RelatorioComissoes {
  data_inicio: string;
  data_fim: string;
  profissionais: RelatorioComissaoProfissional[];
  totais: {
    quantidade_atendimentos_concluidos: number;
    quantidade_atendimentos_cancelados: number;
    total_faturado_servicos: number;
    total_faturado_produtos: number;
    total_faturado: number;
    total_comissao_servicos: number;
    total_comissao_produtos: number;
    total_comissao: number;
  };
}

interface LinhaRelatorioComissao {
  profissional_id: string;
  profissional_nome: string;
  porcentagem_comissao: string;
  atendimento_id: string;
  servico_id: string;
  preco_cobrado: string;
  comissao_padrao: string;
}

interface LinhaRelatorioProduto {
  profissional_id: string;
  profissional_nome: string;
  atendimento_id: string;
  produto_id: string;
  quantidade: number;
  preco_unitario: string;
  comissao_venda: string;
}

interface LinhaAtendimento {
  profissional_id: string;
  profissional_nome: string;
  quantidade: number;
}

function converterNumero(valor: string | number | null | undefined): number {
  if (valor === null || valor === undefined) {
    return 0;
  }

  const numero = typeof valor === "number" ? valor : Number(valor);

  if (!Number.isFinite(numero)) {
    return 0;
  }

  return numero;
}

function arredondarMoeda(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

function validarData(data: string, nomeCampo: string): void {
  const dataConvertida = new Date(`${data}T00:00:00.000Z`);

  if (
    !data ||
    Number.isNaN(dataConvertida.getTime()) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data)
  ) {
    throw new Error(
      `O campo ${nomeCampo} deve estar no formato YYYY-MM-DD.`,
    );
  }
}

function validarHorario(horario: string, nomeCampo: string): void {
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(horario)) {
    throw new Error(
      `O campo ${nomeCampo} deve estar no formato HH:MM ou HH:MM:SS.`,
    );
  }
}

function horarioParaSegundos(horario: string): number {
  const partes = horario.split(":").map(Number);

  const horas = partes[0] ?? 0;
  const minutos = partes[1] ?? 0;
  const segundos = partes[2] ?? 0;

  return horas * 3600 + minutos * 60 + segundos;
}

function validarIntervaloHorario(
  horaInicio: string,
  horaFim: string,
): void {
  validarHorario(horaInicio, "horaInicio");
  validarHorario(horaFim, "horaFim");

  const inicioEmSegundos = horarioParaSegundos(horaInicio);
  const fimEmSegundos = horarioParaSegundos(horaFim);

  if (fimEmSegundos <= inicioEmSegundos) {
    throw new Error(
      "A horaFim deve ser posterior à horaInicio.",
    );
  }
}

export async function concluirAgendamento(
  agendamentoId: string,
): Promise<ConcluirAgendamentoResultado> {
  if (!agendamentoId) {
    throw new Error("O agendamentoId é obrigatório.");
  }

  return db.transaction(async (tx) => {
    const agendamentosEncontrados = await tx
      .select({
        id: agendamentos.id,
        status: agendamentos.status,
        valor_total: agendamentos.valor_total,
      })
      .from(agendamentos)
      .where(eq(agendamentos.id, agendamentoId))
      .limit(1);

    const agendamento = agendamentosEncontrados[0];

    if (!agendamento) {
      throw new Error("Agendamento não encontrado.");
    }

    if (agendamento.status === "cancelado") {
      throw new Error(
        "Não é possível concluir um agendamento cancelado.",
      );
    }

    if (agendamento.status === "concluido") {
      return {
        agendamento_id: agendamento.id,
        status: "concluido",
        quantidade_produtos_baixados: 0,
        valor_total: converterNumero(agendamento.valor_total),
      };
    }

    const produtosDoAgendamento = await tx
      .select({
        id: agendamento_produtos.id,
        produto_id: agendamento_produtos.produto_id,
        quantidade: agendamento_produtos.quantidade,
        estoque_controlado: produtos.estoque_controlado,
      })
      .from(agendamento_produtos)
      .innerJoin(
        produtos,
        eq(agendamento_produtos.produto_id, produtos.id),
      )
      .where(
        eq(agendamento_produtos.agendamento_id, agendamentoId),
      );

    let quantidadeProdutosBaixados = 0;

    for (const item of produtosDoAgendamento) {
      if (!item.estoque_controlado) {
        continue;
      }
      if (item.quantidade <= 0) {
        throw new Error(
          `A quantidade do produto ${item.produto_id} deve ser maior que zero.`,
        );
      }

      const produtoAtualizado = await tx
        .update(produtos)
        .set({
          quantidade_estoque: sql`${produtos.quantidade_estoque} - ${item.quantidade}`,
        })
        .where(
          and(
            eq(produtos.id, item.produto_id),
            gte(
              produtos.quantidade_estoque,
              item.quantidade,
            ),
          ),
        )
        .returning({
          id: produtos.id,
        });

      if (produtoAtualizado.length === 0) {
        const produtoExistente = await tx
          .select({
            id: produtos.id,
            nome: produtos.nome,
            quantidade_estoque: produtos.quantidade_estoque,
          })
          .from(produtos)
          .where(eq(produtos.id, item.produto_id))
          .limit(1);

        if (produtoExistente.length === 0) {
          throw new Error(
            `O produto ${item.produto_id} não foi encontrado.`,
          );
        }

        throw new Error(
          `Estoque insuficiente para o produto "${produtoExistente[0].nome}". ` +
            `Estoque disponível: ${produtoExistente[0].quantidade_estoque}. ` +
            `Quantidade necessária: ${item.quantidade}.`,
        );
      }

      quantidadeProdutosBaixados += item.quantidade;
    }

    const agendamentoAtualizado = await tx
      .update(agendamentos)
      .set({
        status: "concluido",
        atualizado_em: new Date(),
      })
      .where(
        and(
          eq(agendamentos.id, agendamentoId),
          ne(agendamentos.status, "cancelado"),
          ne(agendamentos.status, "concluido"),
        ),
      )
      .returning({
        id: agendamentos.id,
        status: agendamentos.status,
        valor_total: agendamentos.valor_total,
      });

    if (agendamentoAtualizado.length === 0) {
      throw new Error(
        "O agendamento não pôde ser concluído porque foi alterado por outra operação.",
      );
    }

    return {
      agendamento_id: agendamentoAtualizado[0].id,
      status: "concluido",
      quantidade_produtos_baixados: quantidadeProdutosBaixados,
      valor_total: converterNumero(
        agendamentoAtualizado[0].valor_total,
      ),
    };
  });
}

export async function verificarConflitoHorario(
  profissionalId: string,
  data: string,
  horaInicio: string,
  horaFim: string,
  ignorarAgendamentoId?: string,
): Promise<boolean> {
  if (!profissionalId) {
    throw new Error("O profissionalId é obrigatório.");
  }

  validarData(data, "data");
  validarIntervaloHorario(horaInicio, horaFim);

  const filtrosAgendamento = [
    eq(agendamentos.profissional_id, profissionalId),
    eq(agendamentos.data, data),
    ne(agendamentos.status, "cancelado"),
    lt(agendamentos.hora_inicio, horaFim),
    gt(agendamentos.hora_fim, horaInicio),
  ];

  if (ignorarAgendamentoId) {
    filtrosAgendamento.push(
      ne(agendamentos.id, ignorarAgendamentoId),
    );
  }

  const agendamentoEmConflito = await db
    .select({
      id: agendamentos.id,
    })
    .from(agendamentos)
    .where(and(...filtrosAgendamento))
    .limit(1);

  if (agendamentoEmConflito.length > 0) {
    return true;
  }

  const bloqueioEmConflito = await db
    .select({
      id: bloqueios_agenda.id,
    })
    .from(bloqueios_agenda)
    .where(
      and(
        eq(bloqueios_agenda.profissional_id, profissionalId),
        eq(bloqueios_agenda.data, data),
        lt(bloqueios_agenda.hora_inicio, horaFim),
        gt(bloqueios_agenda.hora_fim, horaInicio),
      ),
    )
    .limit(1);

  return bloqueioEmConflito.length > 0;
}

export async function gerarRelatorioComissoes(
  dataInicio: string,
  dataFim: string,
  profissionalId?: string,
): Promise<RelatorioComissoes> {
  validarData(dataInicio, "dataInicio");
  validarData(dataFim, "dataFim");

  if (dataInicio > dataFim) {
    throw new Error(
      "A dataInicio deve ser anterior ou igual à dataFim.",
    );
  }

  if (profissionalId !== undefined && !profissionalId) {
    throw new Error(
      "Quando informado, o profissionalId não pode ser vazio.",
    );
  }

  const filtrosProfissionais = profissionalId
    ? eq(profissionais.id, profissionalId)
    : undefined;

  const profissionaisEncontrados = await db
    .select({
      profissional_id: profissionais.id,
      profissional_nome: profissionais.nome,
      porcentagem_comissao: profissionais.porcentagem_comissao,
    })
    .from(profissionais)
    .where(filtrosProfissionais);

  if (
    profissionalId &&
    profissionaisEncontrados.length === 0
  ) {
    throw new Error("Profissional não encontrado.");
  }

  const filtrosServicos = [
    eq(agendamentos.status, "concluido"),
    gte(agendamentos.data, dataInicio),
    lte(agendamentos.data, dataFim),
  ];

  if (profissionalId) {
    filtrosServicos.push(
      eq(agendamentos.profissional_id, profissionalId),
    );
  }

  const linhasServicos = await db
    .select({
      profissional_id: profissionais.id,
      profissional_nome: profissionais.nome,
      porcentagem_comissao: profissionais.porcentagem_comissao,
      atendimento_id: agendamentos.id,
      servico_id: servicos.id,
      preco_cobrado: agendamento_servicos.preco_cobrado,
      comissao_padrao: servicos.comissao_padrao,
    })
    .from(agendamento_servicos)
    .innerJoin(
      agendamentos,
      eq(
        agendamento_servicos.agendamento_id,
        agendamentos.id,
      ),
    )
    .innerJoin(
      profissionais,
      eq(agendamentos.profissional_id, profissionais.id),
    )
    .innerJoin(
      servicos,
      eq(agendamento_servicos.servico_id, servicos.id),
    )
    .where(and(...filtrosServicos));

  const filtrosProdutos = [
    eq(agendamentos.status, "concluido"),
    gte(agendamentos.data, dataInicio),
    lte(agendamentos.data, dataFim),
  ];

  if (profissionalId) {
    filtrosProdutos.push(
      eq(agendamentos.profissional_id, profissionalId),
    );
  }

  const linhasProdutos = await db
    .select({
      profissional_id: profissionais.id,
      profissional_nome: profissionais.nome,
      atendimento_id: agendamentos.id,
      produto_id: produtos.id,
      quantidade: agendamento_produtos.quantidade,
      preco_unitario: agendamento_produtos.preco_unitario,
      comissao_venda: produtos.comissao_venda,
    })
    .from(agendamento_produtos)
    .innerJoin(
      agendamentos,
      eq(
        agendamento_produtos.agendamento_id,
        agendamentos.id,
      ),
    )
    .innerJoin(
      profissionais,
      eq(agendamentos.profissional_id, profissionais.id),
    )
    .innerJoin(
      produtos,
      eq(agendamento_produtos.produto_id, produtos.id),
    )
    .where(and(...filtrosProdutos));

  const filtrosAtendimentosConcluidos = [
    eq(agendamentos.status, "concluido"),
    gte(agendamentos.data, dataInicio),
    lte(agendamentos.data, dataFim),
  ];

  if (profissionalId) {
    filtrosAtendimentosConcluidos.push(
      eq(agendamentos.profissional_id, profissionalId),
    );
  }

  const atendimentosConcluidos = await db
    .select({
      profissional_id: profissionais.id,
      profissional_nome: profissionais.nome,
      quantidade: sql<number>`COUNT(DISTINCT ${agendamentos.id})`,
    })
    .from(agendamentos)
    .innerJoin(
      profissionais,
      eq(agendamentos.profissional_id, profissionais.id),
    )
    .where(and(...filtrosAtendimentosConcluidos))
    .groupBy(profissionais.id, profissionais.nome);

  const filtrosAtendimentosCancelados = [
    eq(agendamentos.status, "cancelado"),
    gte(agendamentos.data, dataInicio),
    lte(agendamentos.data, dataFim),
  ];

  if (profissionalId) {
    filtrosAtendimentosCancelados.push(
      eq(agendamentos.profissional_id, profissionalId),
    );
  }

  const atendimentosCancelados = await db
    .select({
      profissional_id: profissionais.id,
      profissional_nome: profissionais.nome,
      quantidade: sql<number>`COUNT(DISTINCT ${agendamentos.id})`,
    })
    .from(agendamentos)
    .innerJoin(
      profissionais,
      eq(agendamentos.profissional_id, profissionais.id),
    )
    .where(and(...filtrosAtendimentosCancelados))
    .groupBy(profissionais.id, profissionais.nome);

  const relatorioPorProfissional = new Map<
    string,
    RelatorioComissaoProfissional
  >();

  for (const profissional of profissionaisEncontrados) {
    relatorioPorProfissional.set(profissional.profissional_id, {
      profissional_id: profissional.profissional_id,
      profissional_nome: profissional.profissional_nome,
      porcentagem_comissao: converterNumero(
        profissional.porcentagem_comissao,
      ),
      quantidade_atendimentos_concluidos: 0,
      quantidade_atendimentos_cancelados: 0,
      total_faturado_servicos: 0,
      total_faturado_produtos: 0,
      total_faturado: 0,
      total_comissao_servicos: 0,
      total_comissao_produtos: 0,
      total_comissao: 0,
    });
  }

  for (const atendimento of atendimentosConcluidos) {
    const relatorio = relatorioPorProfissional.get(
      atendimento.profissional_id,
    );

    if (!relatorio) {
      continue;
    }

    relatorio.quantidade_atendimentos_concluidos =
      Number(atendimento.quantidade);
  }

  for (const atendimento of atendimentosCancelados) {
    const relatorio = relatorioPorProfissional.get(
      atendimento.profissional_id,
    );

    if (!relatorio) {
      continue;
    }

    relatorio.quantidade_atendimentos_cancelados =
      Number(atendimento.quantidade);
  }

  for (const linha of linhasServicos as LinhaRelatorioComissao[]) {
    const relatorio = relatorioPorProfissional.get(
      linha.profissional_id,
    );

    if (!relatorio) {
      continue;
    }

    const precoCobrado = converterNumero(linha.preco_cobrado);
    const comissaoPadrao = converterNumero(
      linha.comissao_padrao,
    );

    const porcentagemComissaoServico =
      comissaoPadrao > 0
        ? comissaoPadrao
        : relatorio.porcentagem_comissao;

    const valorComissaoServico =
      precoCobrado * (porcentagemComissaoServico / 100);

    relatorio.total_faturado_servicos += precoCobrado;
    relatorio.total_comissao_servicos += valorComissaoServico;
  }

  for (const linha of linhasProdutos as LinhaRelatorioProduto[]) {
    const relatorio = relatorioPorProfissional.get(
      linha.profissional_id,
    );

    if (!relatorio) {
      continue;
    }

    const quantidade = Number(linha.quantidade);
    const precoUnitario = converterNumero(linha.preco_unitario);
    const comissaoVenda = converterNumero(linha.comissao_venda);

    const valorFaturadoProduto =
      quantidade * precoUnitario;

    const valorComissaoProduto =
      valorFaturadoProduto * (comissaoVenda / 100);

    relatorio.total_faturado_produtos += valorFaturadoProduto;
    relatorio.total_comissao_produtos += valorComissaoProduto;
  }

  const profissionaisRelatorio = Array.from(
    relatorioPorProfissional.values(),
  ).map((relatorio) => {
    const totalFaturado =
      relatorio.total_faturado_servicos +
      relatorio.total_faturado_produtos;

    const totalComissao =
      relatorio.total_comissao_servicos +
      relatorio.total_comissao_produtos;

    return {
      ...relatorio,
      total_faturado_servicos: arredondarMoeda(
        relatorio.total_faturado_servicos,
      ),
      total_faturado_produtos: arredondarMoeda(
        relatorio.total_faturado_produtos,
      ),
      total_faturado: arredondarMoeda(totalFaturado),
      total_comissao_servicos: arredondarMoeda(
        relatorio.total_comissao_servicos,
      ),
      total_comissao_produtos: arredondarMoeda(
        relatorio.total_comissao_produtos,
      ),
      total_comissao: arredondarMoeda(totalComissao),
    };
  });

  const totais = profissionaisRelatorio.reduce(
    (acumulador, relatorio) => {
      acumulador.quantidade_atendimentos_concluidos +=
        relatorio.quantidade_atendimentos_concluidos;

      acumulador.quantidade_atendimentos_cancelados +=
        relatorio.quantidade_atendimentos_cancelados;

      acumulador.total_faturado_servicos +=
        relatorio.total_faturado_servicos;

      acumulador.total_faturado_produtos +=
        relatorio.total_faturado_produtos;

      acumulador.total_faturado += relatorio.total_faturado;

      acumulador.total_comissao_servicos +=
        relatorio.total_comissao_servicos;

      acumulador.total_comissao_produtos +=
        relatorio.total_comissao_produtos;

      acumulador.total_comissao += relatorio.total_comissao;

      return acumulador;
    },
    {
      quantidade_atendimentos_concluidos: 0,
      quantidade_atendimentos_cancelados: 0,
      total_faturado_servicos: 0,
      total_faturado_produtos: 0,
      total_faturado: 0,
      total_comissao_servicos: 0,
      total_comissao_produtos: 0,
      total_comissao: 0,
    },
  );

  return {
    data_inicio: dataInicio,
    data_fim: dataFim,
    profissionais: profissionaisRelatorio,
    totais: {
      quantidade_atendimentos_concluidos:
        totais.quantidade_atendimentos_concluidos,
      quantidade_atendimentos_cancelados:
        totais.quantidade_atendimentos_cancelados,
      total_faturado_servicos: arredondarMoeda(
        totais.total_faturado_servicos,
      ),
      total_faturado_produtos: arredondarMoeda(
        totais.total_faturado_produtos,
      ),
      total_faturado: arredondarMoeda(totais.total_faturado),
      total_comissao_servicos: arredondarMoeda(
        totais.total_comissao_servicos,
      ),
      total_comissao_produtos: arredondarMoeda(
        totais.total_comissao_produtos,
      ),
      total_comissao: arredondarMoeda(totais.total_comissao),
    },
  };
}