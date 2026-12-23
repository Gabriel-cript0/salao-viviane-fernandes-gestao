CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    senha_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'profissional',
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT users_role_check
        CHECK (role IN ('admin', 'profissional'))
);

CREATE TABLE IF NOT EXISTS public.auth_sessions (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT auth_sessions_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.users (id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.profissionais (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(150) NOT NULL UNIQUE,
    cor_agenda VARCHAR(20) NOT NULL DEFAULT '#C084FC',
    porcentagem_comissao NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    horario_inicio TIME NOT NULL DEFAULT '08:00:00',
    horario_fim TIME NOT NULL DEFAULT '18:00:00',
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT profissionais_porcentagem_comissao_check
        CHECK (
            porcentagem_comissao >= 0.00
            AND porcentagem_comissao <= 100.00
        ),

    CONSTRAINT profissionais_horario_check
        CHECK (horario_fim > horario_inicio)
);

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS profissional_id UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'users_profissional_id_fkey'
          AND conrelid = 'public.users'::regclass
    ) THEN
        ALTER TABLE public.users
            ADD CONSTRAINT users_profissional_id_fkey
            FOREIGN KEY (profissional_id)
            REFERENCES public.profissionais (id)
            ON UPDATE CASCADE
            ON DELETE SET NULL;
    END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS users_profissional_id_unico
    ON public.users (profissional_id);

UPDATE public.users AS u
SET profissional_id = (
    SELECT p.id
    FROM public.profissionais AS p
    WHERE lower(btrim(p.nome)) = lower(btrim(u.nome))
      AND p.ativo = TRUE
    ORDER BY p.id
    LIMIT 1
)
WHERE u.role = 'profissional'
  AND u.profissional_id IS NULL
  AND (
      SELECT count(*)
      FROM public.profissionais AS p
      WHERE lower(btrim(p.nome)) = lower(btrim(u.nome))
        AND p.ativo = TRUE
  ) = 1;

CREATE TABLE IF NOT EXISTS public.clientes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(150) NOT NULL,
    telefone VARCHAR(30) NOT NULL,
    email VARCHAR(255),
    data_nascimento DATE,
    observacoes TEXT,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.clientes
    ADD COLUMN IF NOT EXISTS email VARCHAR(255),
    ADD COLUMN IF NOT EXISTS data_nascimento DATE,
    ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS public.servicos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(150) NOT NULL UNIQUE,
    categoria VARCHAR(100),
    duracao_minutos INTEGER NOT NULL,
    preco NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    comissao_padrao NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT servicos_duracao_minutos_check
        CHECK (duracao_minutos > 0),

    CONSTRAINT servicos_preco_check
        CHECK (preco >= 0.00),

    CONSTRAINT servicos_comissao_padrao_check
        CHECK (
            comissao_padrao >= 0.00
            AND comissao_padrao <= 100.00
        )
);

ALTER TABLE public.servicos
        ADD COLUMN IF NOT EXISTS categoria VARCHAR(100);

CREATE TABLE IF NOT EXISTS public.produtos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(150) NOT NULL UNIQUE,
        marca VARCHAR(100),
        categoria VARCHAR(100),
    preco_venda NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
        preco_custo NUMERIC(10, 2),
    quantidade_estoque INTEGER NOT NULL DEFAULT 0,
        estoque_controlado BOOLEAN NOT NULL DEFAULT FALSE,
    comissao_venda NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT produtos_preco_venda_check
        CHECK (preco_venda >= 0.00),

    CONSTRAINT produtos_quantidade_estoque_check
        CHECK (quantidade_estoque >= 0),

    CONSTRAINT produtos_comissao_venda_check
        CHECK (
            comissao_venda >= 0.00
            AND comissao_venda <= 100.00
        )
);

ALTER TABLE public.produtos
        ADD COLUMN IF NOT EXISTS marca VARCHAR(100),
        ADD COLUMN IF NOT EXISTS categoria VARCHAR(100),
        ADD COLUMN IF NOT EXISTS preco_custo NUMERIC(10, 2),
        ADD COLUMN IF NOT EXISTS estoque_controlado BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.agendamentos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cliente_id UUID NOT NULL,
    profissional_id UUID NOT NULL,
    "data" DATE NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fim TIME NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'agendado',
    observacoes TEXT,
    valor_total NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT agendamentos_cliente_id_fkey
        FOREIGN KEY (cliente_id)
        REFERENCES public.clientes (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT agendamentos_profissional_id_fkey
        FOREIGN KEY (profissional_id)
        REFERENCES public.profissionais (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT agendamentos_horario_check
        CHECK (hora_fim > hora_inicio),

    CONSTRAINT agendamentos_status_check
        CHECK (status IN ('agendado', 'concluido', 'cancelado')),

    CONSTRAINT agendamentos_valor_total_check
        CHECK (valor_total >= 0.00)
);

CREATE TABLE IF NOT EXISTS public.agendamento_servicos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agendamento_id UUID NOT NULL,
    servico_id UUID NOT NULL,
    preco_cobrado NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT agendamento_servicos_agendamento_id_fkey
        FOREIGN KEY (agendamento_id)
        REFERENCES public.agendamentos (id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT agendamento_servicos_servico_id_fkey
        FOREIGN KEY (servico_id)
        REFERENCES public.servicos (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT agendamento_servicos_preco_cobrado_check
        CHECK (preco_cobrado >= 0.00),

    CONSTRAINT agendamento_servicos_unico
        UNIQUE (agendamento_id, servico_id)
);

CREATE TABLE IF NOT EXISTS public.agendamento_produtos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agendamento_id UUID NOT NULL,
    produto_id UUID NOT NULL,
    quantidade INTEGER NOT NULL DEFAULT 1,
    preco_unitario NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT agendamento_produtos_agendamento_id_fkey
        FOREIGN KEY (agendamento_id)
        REFERENCES public.agendamentos (id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT agendamento_produtos_produto_id_fkey
        FOREIGN KEY (produto_id)
        REFERENCES public.produtos (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT agendamento_produtos_quantidade_check
        CHECK (quantidade > 0),

    CONSTRAINT agendamento_produtos_preco_unitario_check
        CHECK (preco_unitario >= 0.00),

    CONSTRAINT agendamento_produtos_unico
        UNIQUE (agendamento_id, produto_id)
);

CREATE TABLE IF NOT EXISTS public.bloqueios_agenda (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profissional_id UUID NOT NULL,
    "data" DATE NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fim TIME NOT NULL,
    motivo VARCHAR(255),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT bloqueios_agenda_profissional_id_fkey
        FOREIGN KEY (profissional_id)
        REFERENCES public.profissionais (id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT bloqueios_agenda_horario_check
        CHECK (hora_fim > hora_inicio)
);

CREATE INDEX IF NOT EXISTS idx_clientes_nome
    ON public.clientes (nome);

CREATE INDEX IF NOT EXISTS auth_sessions_user_index
    ON public.auth_sessions (user_id);

CREATE INDEX IF NOT EXISTS auth_sessions_expires_index
    ON public.auth_sessions (expires_at);

CREATE INDEX IF NOT EXISTS idx_clientes_telefone
    ON public.clientes (telefone);

CREATE INDEX IF NOT EXISTS idx_agendamentos_data
    ON public.agendamentos ("data");

CREATE INDEX IF NOT EXISTS idx_agendamentos_profissional_data
    ON public.agendamentos (profissional_id, "data");

CREATE INDEX IF NOT EXISTS idx_agendamentos_cliente
    ON public.agendamentos (cliente_id);

CREATE INDEX IF NOT EXISTS idx_agendamentos_status
    ON public.agendamentos (status);

CREATE INDEX IF NOT EXISTS idx_agendamento_servicos_agendamento
    ON public.agendamento_servicos (agendamento_id);

CREATE INDEX IF NOT EXISTS idx_agendamento_produtos_agendamento
    ON public.agendamento_produtos (agendamento_id);

CREATE INDEX IF NOT EXISTS idx_bloqueios_agenda_profissional_data
    ON public.bloqueios_agenda (profissional_id, "data");

CREATE OR REPLACE FUNCTION public.atualizar_atualizado_em()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.atualizado_em = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_agendamentos_atualizado_em
ON public.agendamentos;

CREATE TRIGGER trigger_agendamentos_atualizado_em
BEFORE UPDATE ON public.agendamentos
FOR EACH ROW
EXECUTE FUNCTION public.atualizar_atualizado_em();

INSERT INTO public.profissionais (
    nome,
    cor_agenda,
    porcentagem_comissao,
    horario_inicio,
    horario_fim,
    ativo
)
VALUES
    (
        'Viviane Fernandes',
        '#A855F7',
        50.00,
        '08:00:00',
        '18:00:00',
        TRUE
    ),
    (
        'Ana Beatriz',
        '#EC4899',
        45.00,
        '09:00:00',
        '19:00:00',
        TRUE
    )
ON CONFLICT (nome) DO UPDATE
SET
    cor_agenda = EXCLUDED.cor_agenda,
    porcentagem_comissao = EXCLUDED.porcentagem_comissao,
    horario_inicio = EXCLUDED.horario_inicio,
    horario_fim = EXCLUDED.horario_fim,
    ativo = EXCLUDED.ativo;

INSERT INTO public.servicos (
    nome,
    duracao_minutos,
    preco,
    comissao_padrao,
    ativo
)
VALUES
    (
        'Corte feminino',
        60,
        80.00,
        50.00,
        TRUE
    ),
    (
        'Escova',
        45,
        60.00,
        45.00,
        TRUE
    ),
    (
        'Coloração',
        150,
        220.00,
        50.00,
        TRUE
    )
ON CONFLICT (nome) DO UPDATE
SET
    duracao_minutos = EXCLUDED.duracao_minutos,
    preco = EXCLUDED.preco,
    comissao_padrao = EXCLUDED.comissao_padrao,
    ativo = EXCLUDED.ativo;

INSERT INTO public.produtos (
    nome,
    preco_venda,
    quantidade_estoque,
    comissao_venda,
    ativo
)
VALUES
    (
        'Shampoo hidratante',
        45.90,
        20,
        10.00,
        TRUE
    ),
    (
        'Máscara de hidratação',
        69.90,
        15,
        10.00,
        TRUE
    )
ON CONFLICT (nome) DO UPDATE
SET
    preco_venda = EXCLUDED.preco_venda,
    quantidade_estoque = EXCLUDED.quantidade_estoque,
    comissao_venda = EXCLUDED.comissao_venda,
    ativo = EXCLUDED.ativo;

CREATE TABLE IF NOT EXISTS public.commission_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profissional_id UUID NOT NULL
        REFERENCES public.profissionais (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    data_inicio DATE NOT NULL,
    data_fim DATE NOT NULL,
    valor NUMERIC(10, 2) NOT NULL CHECK (valor >= 0.00),
    pago_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    pago_por UUID
        REFERENCES public.users (id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT commission_payments_periodo_check
        CHECK (data_fim >= data_inicio),
    CONSTRAINT commission_payments_periodo_unico
        UNIQUE (profissional_id, data_inicio, data_fim)
);

CREATE INDEX IF NOT EXISTS commission_payments_periodo_index
    ON public.commission_payments (data_inicio, data_fim);

CREATE TABLE IF NOT EXISTS public.expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    descricao VARCHAR(255) NOT NULL,
    categoria VARCHAR(100) NOT NULL,
    valor NUMERIC(10, 2) NOT NULL CHECK (valor > 0.00),
    data_vencimento DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente', 'pago')),
    data_pagamento DATE,
    criado_por UUID
        REFERENCES public.users (id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT expenses_payment_date_check
        CHECK (
            (status = 'pago' AND data_pagamento IS NOT NULL)
            OR (status = 'pendente' AND data_pagamento IS NULL)
        )
);

CREATE INDEX IF NOT EXISTS expenses_vencimento_index
    ON public.expenses (data_vencimento);

CREATE INDEX IF NOT EXISTS expenses_status_index
    ON public.expenses (status);