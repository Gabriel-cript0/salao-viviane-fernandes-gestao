export type UserRole = "admin" | "profissional";

export interface AuthenticatedUser {
  id: string;
  nome: string;
  email: string;
  role: UserRole;
  profissional_id: string | null;
}

export type AgendamentoStatus =
  | "agendado"
  | "concluido"
  | "cancelado";

export type ExpenseStatus = "pendente" | "pago";

export interface User {
  id: string;
  nome: string;
  email: string;
  senha_hash: string;
  role: UserRole;
  criado_em: Date;
}

export interface CreateUserInput {
  nome: string;
  email: string;
  senha_hash: string;
  role?: UserRole;
}

export interface UpdateUserInput {
  nome?: string;
  email?: string;
  senha_hash?: string;
  role?: UserRole;
}

export interface Profissional {
  id: string;
  nome: string;
  cor_agenda: string;
  porcentagem_comissao: number;
  horario_inicio: string;
  horario_fim: string;
  ativo: boolean;
  criado_em: Date;
}

export interface CreateProfissionalInput {
  nome: string;
  cor_agenda?: string;
  porcentagem_comissao?: number;
  horario_inicio?: string;
  horario_fim?: string;
  ativo?: boolean;
}

export interface UpdateProfissionalInput {
  nome?: string;
  cor_agenda?: string;
  porcentagem_comissao?: number;
  horario_inicio?: string;
  horario_fim?: string;
  ativo?: boolean;
}

export interface Cliente {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
  data_nascimento: string | null;
  observacoes: string | null;
  ativo: boolean;
  criado_em: Date;
}

export interface CreateClienteInput {
  nome: string;
  telefone: string;
  email?: string | null;
  data_nascimento?: string | null;
  observacoes?: string | null;
  ativo?: boolean;
}

export interface UpdateClienteInput {
  nome?: string;
  telefone?: string;
  email?: string | null;
  data_nascimento?: string | null;
  observacoes?: string | null;
  ativo?: boolean;
}

export interface Servico {
  id: string;
  nome: string;
  categoria: string | null;
  duracao_minutos: number;
  preco: number;
  comissao_padrao: number;
  ativo: boolean;
  criado_em: Date;
}

export interface CreateServicoInput {
  nome: string;
  categoria?: string | null;
  duracao_minutos: number;
  preco: number;
  comissao_padrao?: number;
  ativo?: boolean;
}

export interface UpdateServicoInput {
  nome?: string;
  categoria?: string | null;
  duracao_minutos?: number;
  preco?: number;
  comissao_padrao?: number;
  ativo?: boolean;
}

export interface Produto {
  id: string;
  nome: string;
  marca: string | null;
  categoria: string | null;
  preco_venda: number;
  preco_custo: number | null;
  quantidade_estoque: number;
  estoque_controlado: boolean;
  comissao_venda: number;
  ativo: boolean;
  criado_em: Date;
}

export interface CreateProdutoInput {
  nome: string;
  marca?: string | null;
  categoria?: string | null;
  preco_venda: number;
  preco_custo?: number | null;
  quantidade_estoque?: number;
  estoque_controlado?: boolean;
  comissao_venda?: number;
  ativo?: boolean;
}

export interface UpdateProdutoInput {
  nome?: string;
  marca?: string | null;
  categoria?: string | null;
  preco_venda?: number;
  preco_custo?: number | null;
  quantidade_estoque?: number;
  estoque_controlado?: boolean;
  comissao_venda?: number;
  ativo?: boolean;
}

export interface Agendamento {
  id: string;
  cliente_id: string;
  profissional_id: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status: AgendamentoStatus;
  observacoes: string | null;
  valor_total: number;
  criado_em: Date;
  atualizado_em: Date;
}

export interface CreateAgendamentoInput {
  cliente_id: string;
  profissional_id: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status?: AgendamentoStatus;
  observacoes?: string | null;
  valor_total?: number;
}

export interface UpdateAgendamentoInput {
  cliente_id?: string;
  profissional_id?: string;
  data?: string;
  hora_inicio?: string;
  hora_fim?: string;
  status?: AgendamentoStatus;
  observacoes?: string | null;
  valor_total?: number;
}

export interface AgendamentoServico {
  id: string;
  agendamento_id: string;
  servico_id: string;
  preco_cobrado: number;
  criado_em: Date;
}

export interface CreateAgendamentoServicoInput {
  agendamento_id: string;
  servico_id: string;
  preco_cobrado: number;
}

export interface UpdateAgendamentoServicoInput {
  preco_cobrado?: number;
}

export interface AgendamentoProduto {
  id: string;
  agendamento_id: string;
  produto_id: string;
  quantidade: number;
  preco_unitario: number;
  criado_em: Date;
}

export interface CreateAgendamentoProdutoInput {
  agendamento_id: string;
  produto_id: string;
  quantidade: number;
  preco_unitario: number;
}

export interface UpdateAgendamentoProdutoInput {
  quantidade?: number;
  preco_unitario?: number;
}

export interface BloqueioAgenda {
  id: string;
  profissional_id: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  motivo: string | null;
  criado_em: Date;
}

export interface CreateBloqueioAgendaInput {
  profissional_id: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  motivo?: string | null;
}

export interface UpdateBloqueioAgendaInput {
  profissional_id?: string;
  data?: string;
  hora_inicio?: string;
  hora_fim?: string;
  motivo?: string | null;
}

export interface AgendamentoCompleto extends Agendamento {
  cliente: Cliente;
  profissional: Profissional;
  servicos: AgendamentoServicoComDetalhes[];
  produtos: AgendamentoProdutoComDetalhes[];
}

export interface AgendamentoServicoComDetalhes extends AgendamentoServico {
  servico: Servico;
}

export interface AgendamentoProdutoComDetalhes extends AgendamentoProduto {
  produto: Produto;
}

export interface DashboardResumo {
  total_agendamentos: number;
  agendamentos_agendados: number;
  agendamentos_concluidos: number;
  agendamentos_cancelados: number;
  faturamento_total: number;
  total_clientes: number;
  total_profissionais_ativos: number;
}