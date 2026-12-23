import type { Cliente, Profissional, Produto, Servico } from "../types";

export const profissionaisDemo: Profissional[] = [
  {
    id: "prof-1",
    nome: "Viviane",
    cor_agenda: "#575925",
    porcentagem_comissao: 40,
    horario_inicio: "08:00:00",
    horario_fim: "18:00:00",
    ativo: true,
    criado_em: new Date(),
  },
];

export const clientesDemo: Cliente[] = [
  {
    id: "cli-1",
    nome: "Ana Silva",
    telefone: "(11) 99999-0001",
    email: null,
    data_nascimento: null,
    observacoes: null,
    ativo: true,
    criado_em: new Date(),
  },
];

export const servicosDemo: Servico[] = [
  {
    id: "serv-1",
    nome: "Corte feminino",
    categoria: "Cabelo",
    duracao_minutos: 60,
    preco: 120,
    comissao_padrao: 40,
    ativo: true,
    criado_em: new Date(),
  },
  {
    id: "serv-2",
    nome: "Escova",
    categoria: "Cabelo",
    duracao_minutos: 45,
    preco: 80,
    comissao_padrao: 40,
    ativo: true,
    criado_em: new Date(),
  },
];

export const produtosDemo: Produto[] = [
  {
    id: "prod-1",
    nome: "Máscara de hidratação",
    marca: null,
    categoria: "Cabelo",
    preco_venda: 65,
    preco_custo: null,
    quantidade_estoque: 20,
    estoque_controlado: true,
    comissao_venda: 10,
    ativo: true,
    criado_em: new Date(),
  },
];
