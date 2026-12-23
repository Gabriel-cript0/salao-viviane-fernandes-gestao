import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  time,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import type {
  AgendamentoStatus,
  ExpenseStatus,
  UserRole,
} from "../../src/types";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    nome: varchar("nome", {
      length: 150,
    }).notNull(),

    email: varchar("email", {
      length: 255,
    }).notNull(),

    senha_hash: text("senha_hash").notNull(),

    role: varchar("role", {
      length: 20,
    })
      .$type<UserRole>()
      .notNull()
      .default("profissional"),

    profissional_id: uuid("profissional_id").references(
      () => profissionais.id,
      {
        onUpdate: "cascade",
        onDelete: "set null",
      },
    ),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    emailUnico: unique("users_email_unico").on(table.email),
    profissionalUnico: unique("users_profissional_id_unico").on(
      table.profissional_id,
    ),
  }),
);

export const auth_sessions = pgTable(
  "auth_sessions",
  {
    token_hash: varchar("token_hash", {
      length: 64,
    })
      .primaryKey()
      .notNull(),

    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, {
        onUpdate: "cascade",
        onDelete: "cascade",
      }),

    expires_at: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userIndex: index("auth_sessions_user_index").on(table.user_id),
    expiresIndex: index("auth_sessions_expires_index").on(table.expires_at),
  }),
);

export const profissionais = pgTable(
  "profissionais",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    nome: varchar("nome", {
      length: 150,
    }).notNull(),

    cor_agenda: varchar("cor_agenda", {
      length: 20,
    })
      .notNull()
      .default("#C084FC"),

    porcentagem_comissao: numeric("porcentagem_comissao", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0.00"),

    horario_inicio: time("horario_inicio").notNull().default("08:00:00"),

    horario_fim: time("horario_fim").notNull().default("18:00:00"),

    ativo: boolean("ativo").notNull().default(true),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    nomeUnico: unique("profissionais_nome_unico").on(table.nome),
    ativoIndex: index("profissionais_ativo_index").on(table.ativo),
  }),
);

export const clientes = pgTable(
  "clientes",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    nome: varchar("nome", {
      length: 150,
    }).notNull(),

    telefone: varchar("telefone", {
      length: 30,
    }).notNull(),

    email: varchar("email", { length: 255 }),

    data_nascimento: date("data_nascimento"),

    observacoes: text("observacoes"),

    ativo: boolean("ativo").notNull().default(true),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    nomeIndex: index("clientes_nome_index").on(table.nome),
    telefoneIndex: index("clientes_telefone_index").on(table.telefone),
  }),
);

export const servicos = pgTable(
  "servicos",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    nome: varchar("nome", {
      length: 150,
    }).notNull(),

    categoria: varchar("categoria", { length: 100 }),

    duracao_minutos: integer("duracao_minutos").notNull(),

    preco: numeric("preco", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0.00"),

    comissao_padrao: numeric("comissao_padrao", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0.00"),

    ativo: boolean("ativo").notNull().default(true),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    nomeUnico: unique("servicos_nome_unico").on(table.nome),
    ativoIndex: index("servicos_ativo_index").on(table.ativo),
  }),
);

export const produtos = pgTable(
  "produtos",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    nome: varchar("nome", {
      length: 150,
    }).notNull(),

    marca: varchar("marca", { length: 100 }),

    categoria: varchar("categoria", { length: 100 }),

    preco_venda: numeric("preco_venda", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0.00"),

    preco_custo: numeric("preco_custo", {
      precision: 10,
      scale: 2,
    }),

    quantidade_estoque: integer("quantidade_estoque")
      .notNull()
      .default(0),

    estoque_controlado: boolean("estoque_controlado")
      .notNull()
      .default(false),

    comissao_venda: numeric("comissao_venda", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0.00"),

    ativo: boolean("ativo").notNull().default(true),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    nomeUnico: unique("produtos_nome_unico").on(table.nome),
    ativoIndex: index("produtos_ativo_index").on(table.ativo),
  }),
);

export const agendamentos = pgTable(
  "agendamentos",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    cliente_id: uuid("cliente_id")
      .notNull()
      .references(() => clientes.id, {
        onUpdate: "cascade",
        onDelete: "restrict",
      }),

    profissional_id: uuid("profissional_id")
      .notNull()
      .references(() => profissionais.id, {
        onUpdate: "cascade",
        onDelete: "restrict",
      }),

    data: date("data").notNull(),

    hora_inicio: time("hora_inicio").notNull(),

    hora_fim: time("hora_fim").notNull(),

    status: varchar("status", {
      length: 20,
    })
      .$type<AgendamentoStatus>()
      .notNull()
      .default("agendado"),

    observacoes: text("observacoes"),

    valor_total: numeric("valor_total", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0.00"),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),

    atualizado_em: timestamp("atualizado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    dataIndex: index("agendamentos_data_index").on(table.data),
    profissionalDataIndex: index(
      "agendamentos_profissional_data_index",
    ).on(table.profissional_id, table.data),
    clienteIndex: index("agendamentos_cliente_index").on(
      table.cliente_id,
    ),
    statusIndex: index("agendamentos_status_index").on(table.status),
  }),
);

export const agendamento_servicos = pgTable(
  "agendamento_servicos",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    agendamento_id: uuid("agendamento_id")
      .notNull()
      .references(() => agendamentos.id, {
        onUpdate: "cascade",
        onDelete: "cascade",
      }),

    servico_id: uuid("servico_id")
      .notNull()
      .references(() => servicos.id, {
        onUpdate: "cascade",
        onDelete: "restrict",
      }),

    preco_cobrado: numeric("preco_cobrado", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0.00"),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    agendamentoServicoUnico: unique(
      "agendamento_servicos_agendamento_servico_unico",
    ).on(table.agendamento_id, table.servico_id),

    agendamentoIndex: index(
      "agendamento_servicos_agendamento_index",
    ).on(table.agendamento_id),

    servicoIndex: index(
      "agendamento_servicos_servico_index",
    ).on(table.servico_id),
  }),
);

export const agendamento_produtos = pgTable(
  "agendamento_produtos",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    agendamento_id: uuid("agendamento_id")
      .notNull()
      .references(() => agendamentos.id, {
        onUpdate: "cascade",
        onDelete: "cascade",
      }),

    produto_id: uuid("produto_id")
      .notNull()
      .references(() => produtos.id, {
        onUpdate: "cascade",
        onDelete: "restrict",
      }),

    quantidade: integer("quantidade").notNull().default(1),

    preco_unitario: numeric("preco_unitario", {
      precision: 10,
      scale: 2,
    })
      .notNull()
      .default("0.00"),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    agendamentoProdutoUnico: unique(
      "agendamento_produtos_agendamento_produto_unico",
    ).on(table.agendamento_id, table.produto_id),

    agendamentoIndex: index(
      "agendamento_produtos_agendamento_index",
    ).on(table.agendamento_id),

    produtoIndex: index(
      "agendamento_produtos_produto_index",
    ).on(table.produto_id),
  }),
);

export const bloqueios_agenda = pgTable(
  "bloqueios_agenda",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    profissional_id: uuid("profissional_id")
      .notNull()
      .references(() => profissionais.id, {
        onUpdate: "cascade",
        onDelete: "cascade",
      }),

    data: date("data").notNull(),

    hora_inicio: time("hora_inicio").notNull(),

    hora_fim: time("hora_fim").notNull(),

    motivo: varchar("motivo", {
      length: 255,
    }),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    profissionalDataIndex: index(
      "bloqueios_agenda_profissional_data_index",
    ).on(table.profissional_id, table.data),

    dataIndex: index("bloqueios_agenda_data_index").on(table.data),
  }),
);

export const commission_payments = pgTable(
  "commission_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    profissional_id: uuid("profissional_id")
      .notNull()
      .references(() => profissionais.id, {
        onUpdate: "cascade",
        onDelete: "restrict",
      }),

    data_inicio: date("data_inicio").notNull(),
    data_fim: date("data_fim").notNull(),

    valor: numeric("valor", {
      precision: 10,
      scale: 2,
    }).notNull(),

    pago_em: timestamp("pago_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),

    pago_por: uuid("pago_por").references(() => users.id, {
      onUpdate: "cascade",
      onDelete: "set null",
    }),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    periodoUnico: unique("commission_payments_periodo_unico").on(
      table.profissional_id,
      table.data_inicio,
      table.data_fim,
    ),
    periodoIndex: index("commission_payments_periodo_index").on(
      table.data_inicio,
      table.data_fim,
    ),
    valorCheck: check(
      "commission_payments_valor_check",
      sql`${table.valor} >= 0`,
    ),
    periodoCheck: check(
      "commission_payments_periodo_check",
      sql`${table.data_fim} >= ${table.data_inicio}`,
    ),
  }),
);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    descricao: varchar("descricao", { length: 255 }).notNull(),
    categoria: varchar("categoria", { length: 100 }).notNull(),

    valor: numeric("valor", {
      precision: 10,
      scale: 2,
    }).notNull(),

    data_vencimento: date("data_vencimento").notNull(),

    status: varchar("status", { length: 20 })
      .$type<ExpenseStatus>()
      .notNull()
      .default("pendente"),

    data_pagamento: date("data_pagamento"),

    criado_por: uuid("criado_por").references(() => users.id, {
      onUpdate: "cascade",
      onDelete: "set null",
    }),

    criado_em: timestamp("criado_em", {
      withTimezone: true,
      mode: "date",
    })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    vencimentoIndex: index("expenses_vencimento_index").on(
      table.data_vencimento,
    ),
    statusIndex: index("expenses_status_index").on(table.status),
    valorCheck: check("expenses_valor_check", sql`${table.valor} > 0`),
    statusCheck: check(
      "expenses_status_check",
      sql`${table.status} in ('pendente', 'pago')`,
    ),
    paymentDateCheck: check(
      "expenses_payment_date_check",
      sql`(${table.status} = 'pago' and ${table.data_pagamento} is not null) or (${table.status} = 'pendente' and ${table.data_pagamento} is null)`,
    ),
  }),
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Profissional = typeof profissionais.$inferSelect;
export type NewProfissional = typeof profissionais.$inferInsert;

export type Cliente = typeof clientes.$inferSelect;
export type NewCliente = typeof clientes.$inferInsert;

export type Servico = typeof servicos.$inferSelect;
export type NewServico = typeof servicos.$inferInsert;

export type Produto = typeof produtos.$inferSelect;
export type NewProduto = typeof produtos.$inferInsert;

export type Agendamento = typeof agendamentos.$inferSelect;
export type NewAgendamento = typeof agendamentos.$inferInsert;

export type AgendamentoServico =
  typeof agendamento_servicos.$inferSelect;

export type NewAgendamentoServico =
  typeof agendamento_servicos.$inferInsert;

export type AgendamentoProduto =
  typeof agendamento_produtos.$inferSelect;

export type NewAgendamentoProduto =
  typeof agendamento_produtos.$inferInsert;

export type BloqueioAgenda =
  typeof bloqueios_agenda.$inferSelect;

export type NewBloqueioAgenda =
  typeof bloqueios_agenda.$inferInsert;