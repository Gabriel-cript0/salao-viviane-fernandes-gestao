import type {
  Agendamento,
  BloqueioAgenda,
  Cliente,
  AuthenticatedUser,
  Produto,
  Profissional,
  Servico,
  UserRole,
} from "../types";

export interface AuthStatus {
  setupRequired: boolean;
  user: AuthenticatedUser | null;
}

export interface ManagedUser extends AuthenticatedUser {
  criado_em: string;
}

export interface CalendarProfessional extends Omit<Profissional, "criado_em"> {
  criado_em: string;
}

export type ClientRecord = Omit<Cliente, "criado_em"> & {
  criado_em: string;
};

export type AppointmentClient = Pick<
  Cliente,
  "id" | "nome" | "telefone"
>;

export type ServiceRecord = Omit<Servico, "criado_em"> & {
  criado_em: string;
};

export type ProductRecord = Omit<Produto, "criado_em"> & {
  criado_em: string;
};

export type AppointmentService = Pick<
  Servico,
  | "id"
  | "nome"
  | "categoria"
  | "duracao_minutos"
  | "preco"
  | "ativo"
>;

export type AppointmentProduct = Pick<
  Produto,
  | "id"
  | "nome"
  | "marca"
  | "categoria"
  | "preco_venda"
  | "quantidade_estoque"
  | "estoque_controlado"
  | "ativo"
>;

export interface AppointmentServiceLine {
  servico_id: string;
  preco_cobrado: number;
  servico: AppointmentService;
}

export interface AppointmentProductLine {
  produto_id: string;
  quantidade: number;
  preco_unitario: number;
  produto: AppointmentProduct;
}

export interface AgendaAppointment
  extends Omit<Agendamento, "criado_em" | "atualizado_em"> {
  criado_em: string;
  atualizado_em: string;
  cliente: AppointmentClient;
  profissional: CalendarProfessional;
  servicos: AppointmentServiceLine[];
  produtos: AppointmentProductLine[];
}

export interface AgendaBlock
  extends Omit<BloqueioAgenda, "criado_em"> {
  criado_em: string;
}

export interface PersonalCommissionReport {
  data_inicio: string;
  data_fim: string;
  comissao_gerada: number;
  comissao_paga: number;
  comissao_pendente: number;
  atendimentos_concluidos: number;
}

export interface CommissionProfessional {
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
  status_pagamento: "pago" | "pendente" | "sem_comissao";
  pagamento_id: string | null;
  pago_em: string | null;
  [field: string]: unknown;
}

export interface CommissionReport {
  data_inicio: string;
  data_fim: string;
  profissionais: CommissionProfessional[];
  totais: {
    quantidade_atendimentos_concluidos: number;
    quantidade_atendimentos_cancelados: number;
    total_faturado_servicos: number;
    total_faturado_produtos: number;
    total_faturado: number;
    total_comissao_servicos: number;
    total_comissao_produtos: number;
    total_comissao: number;
    [field: string]: unknown;
  };
  total_pago: number;
}

export interface ExpenseRecord {
  id: string;
  descricao: string;
  categoria: string;
  valor: number;
  data_vencimento: string;
  status: "pendente" | "pago";
  data_pagamento: string | null;
  criado_por: string | null;
  criado_em: string;
  [field: string]: unknown;
}

export interface ManagementReport {
  data_inicio: string;
  data_fim: string;
  faturamento_bruto: number;
  total_comissoes: number;
  total_despesas: number;
  saldo_liquido: number;
  atendimentos_concluidos: number;
  profissionais: CommissionProfessional[];
  [field: string]: unknown;
}

export interface ClientHistory {
  visitas: number;
  ultima_visita: string | null;
  total_gasto: number;
  atendimentos: Array<{
    id: string;
    data: string;
    hora_inicio: string;
    hora_fim: string;
    valor_total: number;
  }>;
}

export interface AppointmentPayload {
  cliente_id?: string;
  cliente_novo?: {
    nome: string;
    telefone: string;
    observacoes?: string | null;
  };
  profissional_id: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status: Agendamento["status"];
  observacoes: string;
  servicos: Array<{ servico_id: string; preco_cobrado: number }>;
  produtos: Array<{
    produto_id: string;
    quantidade: number;
    preco_unitario: number;
  }>;
}

interface UserCredentials {
  email: string;
  senha: string;
}

interface AccountDetails extends UserCredentials {
  nome: string;
}

export interface MyAccountUpdate {
  senhaAtual: string;
  email?: string;
  novaSenha?: string;
  confirmarNovaSenha?: string;
}

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    throw new Error(
      "A API não respondeu corretamente. Verifique o servidor e a configuração do PostgreSQL.",
    );
  }

  const result = (await response.json()) as {
    message?: string;
  } & T;

  if (!response.ok) {
    throw new Error(result.message ?? "Não foi possível concluir a operação.");
  }

  return result;
}

function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function periodPath(path: string, start: string, end: string): string {
  const query = new URLSearchParams({ start, end });
  return `${path}?${query.toString()}`;
}

export const authApi = {
  status: () => request<AuthStatus>("/api/auth/status"),
  login: (credentials: UserCredentials) =>
    post<{ user: AuthenticatedUser }>("/api/auth/login", credentials),
  setup: (details: AccountDetails) =>
    post<{ user: AuthenticatedUser }>("/api/auth/setup", details),
  logout: () => post<{ ok: boolean }>("/api/auth/logout"),
  updateMyAccount: (details: MyAccountUpdate) =>
    request<{ user: AuthenticatedUser }>("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify(details),
    }),
  listUsers: () =>
    request<{ users: ManagedUser[] }>("/api/auth/users"),
  listProfessionals: () =>
    request<{
      professionals: CalendarProfessional[];
      professionalLinked: boolean;
    }>(
      "/api/auth/professionals",
    ),
  listAgenda: () =>
    request<{
      appointments: AgendaAppointment[];
      blocks: AgendaBlock[];
    }>("/api/agenda"),
  createAppointment: (appointment: AppointmentPayload) =>
    post<{ appointment: AgendaAppointment }>(
      "/api/agenda",
      appointment,
    ),
  updateAppointment: (appointmentId: string, appointment: AppointmentPayload) =>
    request<{ appointment: AgendaAppointment }>(
      `/api/agenda/${encodeURIComponent(appointmentId)}`,
      { method: "PATCH", body: JSON.stringify(appointment) },
    ),
  cancelAppointment: (appointmentId: string) =>
    request<{ appointment: AgendaAppointment }>(
      `/api/agenda/${encodeURIComponent(appointmentId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status: "cancelado" }),
      },
    ),
  deleteAppointment: (appointmentId: string) =>
    request<{ ok: boolean }>(
      `/api/agenda/${encodeURIComponent(appointmentId)}`,
      { method: "DELETE" },
    ),
  createUser: (details: AccountDetails) =>
    post<{ user: ManagedUser }>("/api/auth/users", details),
  linkProfessional: (userId: string, professionalId: string) =>
    request<{ user: Pick<ManagedUser, "id" | "profissional_id"> }>(
      `/api/auth/users/${encodeURIComponent(userId)}/professional`,
      {
        method: "PATCH",
        body: JSON.stringify({ profissional_id: professionalId }),
      },
    ),
  deleteUser: (userId: string) =>
    request<{ ok: boolean }>(
      `/api/auth/users/${encodeURIComponent(userId)}`,
      { method: "DELETE" },
    ),
  deleteProfessional: (professionalId: string) =>
    request<{ ok: boolean }>(
      `/api/auth/professionals/${encodeURIComponent(professionalId)}`,
      { method: "DELETE" },
    ),
  listCommissions: (start: string, end: string) =>
    request<CommissionReport>(
      periodPath("/api/management/commissions", start, end),
    ),
  listPersonalCommissions: (start: string, end: string) =>
    request<PersonalCommissionReport>(
      periodPath("/api/management/commissions", start, end),
    ),
  payCommission: (
    professionalId: string,
    start: string,
    end: string,
  ) =>
    post<{ payment: { id: string } }>(
      periodPath(
        `/api/management/commissions/${encodeURIComponent(professionalId)}/payments`,
        start,
        end,
      ),
    ),
  listExpenses: () =>
    request<{ expenses: ExpenseRecord[] }>("/api/management/expenses"),
  createExpense: (
    expense: Pick<
      ExpenseRecord,
      "descricao" | "categoria" | "valor" | "data_vencimento" | "status"
    >,
  ) =>
    post<{ expense: ExpenseRecord }>(
      "/api/management/expenses",
      expense,
    ),
  payExpense: (expenseId: string) =>
    request<{ expense: ExpenseRecord }>(
      `/api/management/expenses/${encodeURIComponent(expenseId)}/pay`,
      { method: "PATCH" },
    ),
  getManagementReport: (start: string, end: string) =>
    request<ManagementReport>(
      periodPath("/api/management/reports", start, end),
    ),
};

function catalogQuery(search: string, status: string): string {
    const query = new URLSearchParams();
    if (search.trim()) query.set("search", search.trim());
    if (status) query.set("status", status);
    const serialized = query.toString();
    return serialized ? `?${serialized}` : "";
}

export const catalogApi = {
    listClients: (search = "", status = "all") =>
      request<{ clients: ClientRecord[] }>(
        `/api/catalog/clients${catalogQuery(search, status)}`,
      ),
    listAppointmentClients: () =>
      request<{ clients: AppointmentClient[] }>(
        "/api/catalog/clients?status=active",
      ),
    getClientHistory: (clientId: string) =>
      request<{ history: ClientHistory }>(
        `/api/catalog/clients/${encodeURIComponent(clientId)}/history`,
      ),
    createClient: (
      client: Omit<ClientRecord, "id" | "criado_em">,
    ) => post<{ client: ClientRecord }>("/api/catalog/clients", client),
    updateClient: (
      clientId: string,
      client: Partial<Omit<ClientRecord, "id" | "criado_em">>,
    ) =>
      request<{ client: ClientRecord }>(
        `/api/catalog/clients/${encodeURIComponent(clientId)}`,
        { method: "PATCH", body: JSON.stringify(client) },
      ),
    deactivateClient: (clientId: string) =>
      request<{ ok: boolean }>(
        `/api/catalog/clients/${encodeURIComponent(clientId)}`,
        { method: "DELETE" },
      ),
    listServices: (search = "", status = "all") =>
      request<{ services: ServiceRecord[] }>(
        `/api/catalog/services${catalogQuery(search, status)}`,
      ),
    listAppointmentServices: () =>
      request<{ services: AppointmentService[] }>(
        "/api/catalog/services?status=active",
      ),
    createService: (service: Omit<ServiceRecord, "id" | "criado_em">) =>
      post<{ service: ServiceRecord }>("/api/catalog/services", service),
    updateService: (
      serviceId: string,
      service: Partial<Omit<ServiceRecord, "id" | "criado_em">>,
    ) =>
      request<{ service: ServiceRecord }>(
        `/api/catalog/services/${encodeURIComponent(serviceId)}`,
        { method: "PATCH", body: JSON.stringify(service) },
      ),
    deactivateService: (serviceId: string) =>
      request<{ ok: boolean }>(
        `/api/catalog/services/${encodeURIComponent(serviceId)}`,
        { method: "DELETE" },
      ),
    listProducts: (search = "", status = "all") =>
      request<{ products: ProductRecord[] }>(
        `/api/catalog/products${catalogQuery(search, status)}`,
      ),
    listAppointmentProducts: () =>
      request<{ products: AppointmentProduct[] }>(
        "/api/catalog/products?status=active",
      ),
    createProduct: (product: Omit<ProductRecord, "id" | "criado_em">) =>
      post<{ product: ProductRecord }>("/api/catalog/products", product),
    updateProduct: (
      productId: string,
      product: Partial<Omit<ProductRecord, "id" | "criado_em">>,
    ) =>
      request<{ product: ProductRecord }>(
        `/api/catalog/products/${encodeURIComponent(productId)}`,
        { method: "PATCH", body: JSON.stringify(product) },
      ),
    deactivateProduct: (productId: string) =>
      request<{ ok: boolean }>(
        `/api/catalog/products/${encodeURIComponent(productId)}`,
        { method: "DELETE" },
      ),
};

export type { AccountDetails, UserCredentials, UserRole };
