import { useEffect, useMemo, useState } from "react";
import { Menu } from "lucide-react";
import CalendarioLinha from "./CalendarioLinha";
import CommissionsPage from "./CommissionsPage";
import ClientsPage from "./ClientsPage";
import ManagementNavigation, {
  type ManagementSection,
} from "./ManagementNavigation";
import MyAccountModal from "./MyAccountModal";
import ModalAgendamento, {
  type DadosModalAgendamento,
  type ModalAgendamentoInicial,
} from "./ModalAgendamento";
import PayablesPage from "./PayablesPage";
import ProductsPage from "./ProductsPage";
import ReportsPage from "./ReportsPage";
import ServicesPage from "./ServicesPage";
import {
  authApi,
  catalogApi,
  type AgendaAppointment,
  type AppointmentClient,
  type AppointmentProduct,
  type AppointmentService,
} from "../services/api";
import type {
  Agendamento,
  BloqueioAgenda,
  Profissional,
  AuthenticatedUser,
} from "../types";

function obterDataHoje(): string {
  const hoje = new Date();
  return [
    hoje.getFullYear(),
    String(hoje.getMonth() + 1).padStart(2, "0"),
    String(hoje.getDate()).padStart(2, "0"),
  ].join("-");
}

type AgendamentoTela = Agendamento & {
  cliente?: AppointmentClient | null;
  profissional?: Profissional | null;
  servicos?: AgendaAppointment["servicos"];
  produtos?: AgendaAppointment["produtos"];
};

interface SalonDashboardProps {
  user: AuthenticatedUser;
  onLogout: () => void;
  onManageUsers: () => void;
  onAccountUpdated: (user: AuthenticatedUser) => void;
  professionalsRefreshKey: number;
}

export default function SalonDashboard({
  user,
  onLogout,
  onManageUsers,
  onAccountUpdated,
  professionalsRefreshKey,
}: SalonDashboardProps) {
  const [profissionais, setProfissionais] = useState<Profissional[]>([]);
  const [profissionalVinculado, setProfissionalVinculado] = useState(
    user.role === "admin" || Boolean(user.profissional_id),
  );
  const [erroProfissionais, setErroProfissionais] = useState("");
  const [erroComissaoDiaria, setErroComissaoDiaria] = useState("");
  const [comissaoDiaria, setComissaoDiaria] = useState<number | null>(null);
  const [clientes, setClientes] = useState<AppointmentClient[]>([]);
  const [servicos, setServicos] = useState<AppointmentService[]>([]);
  const [produtos, setProdutos] = useState<AppointmentProduct[]>([]);
  const [agendamentos, setAgendamentos] = useState<AgendamentoTela[]>([]);
  const [bloqueios, setBloqueios] = useState<BloqueioAgenda[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [agendamentoEditando, setAgendamentoEditando] =
    useState<ModalAgendamentoInicial | null>(null);
  const [activeSection, setActiveSection] =
    useState<ManagementSection>("agenda");
  const [desktopMenuCollapsed, setDesktopMenuCollapsed] =
    useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [myAccountOpen, setMyAccountOpen] = useState(false);

  useEffect(() => {
    if (
      user.role !== "admin" &&
      !["agenda", "commissions"].includes(activeSection)
    ) {
      setActiveSection("agenda");
    }
  }, [activeSection, user.role]);

  useEffect(() => {
    let active = true;

    async function carregarDadosAgenda() {
      try {
        const result = await authApi.listProfessionals();
        if (!active) {
          return;
        }

        const ownProfessionals =
          user.role === "admin"
            ? result.professionals
            : result.professionals.filter(
                (professional) =>
                  professional.id === user.profissional_id,
              );
        setProfissionais(
          ownProfessionals.map((professional) => ({
            ...professional,
            criado_em: new Date(professional.criado_em),
          })),
        );

        if (user.role === "admin") {
          setProfissionalVinculado(true);
          setErroProfissionais("");
        } else if (
          !result.professionalLinked ||
          ownProfessionals.length !== 1
        ) {
          setProfissionalVinculado(false);
          setAgendamentos([]);
          setBloqueios([]);
          setErroProfissionais("");
          return;
        } else {
          setProfissionalVinculado(true);
        }

        const [agenda, clientResult, serviceResult, productResult] =
          await Promise.all([
            authApi.listAgenda(),
            catalogApi.listAppointmentClients(),
            catalogApi.listAppointmentServices(),
            catalogApi.listAppointmentProducts(),
          ]);
        if (!active) {
          return;
        }
        setClientes(clientResult.clients);
        setServicos(serviceResult.services);
        setProdutos(productResult.products);
        setAgendamentos(
          agenda.appointments
            .filter(
              (appointment) =>
                user.role === "admin" ||
                appointment.profissional_id === user.profissional_id,
            )
            .map(paraAgendamentoTela),
        );
        setBloqueios(
          agenda.blocks
            .filter(
              (block) =>
                user.role === "admin" ||
                block.profissional_id === user.profissional_id,
            )
            .map((block) => ({
              ...block,
              criado_em: new Date(block.criado_em),
            })),
        );
        setErroProfissionais("");
      } catch (error: unknown) {
        if (active) {
          setErroProfissionais(
            error instanceof Error
              ? error.message
              : "Não foi possível carregar a agenda.",
          );
        }
      }
    }

    void carregarDadosAgenda();

    return () => {
      active = false;
    };
  }, [professionalsRefreshKey, user.profissional_id, user.role]);

  useEffect(() => {
    if (
      user.role === "admin" ||
      !profissionalVinculado ||
      !user.profissional_id
    ) {
      setComissaoDiaria(null);
      setErroComissaoDiaria("");
      return;
    }

    let active = true;
    setComissaoDiaria(null);
    setErroComissaoDiaria("");
    const hoje = obterDataHoje();
    authApi
      .listPersonalCommissions(hoje, hoje)
      .then((report) => {
        if (active) setComissaoDiaria(report.comissao_pendente);
      })
      .catch((error: unknown) => {
        if (active) {
          setErroComissaoDiaria(
            error instanceof Error
              ? error.message
              : "Não foi possível carregar a comissão de hoje.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [agendamentos, profissionalVinculado, user.profissional_id, user.role]);

  const resumo = useMemo(() => {
    const hoje = obterDataHoje();
    const deHoje = agendamentos.filter(
      (item) =>
        item.data === hoje &&
        (user.role === "admin" ||
          item.profissional_id === user.profissional_id),
    );
    return {
      atendimentos: deHoje.length,
      faturamento: deHoje
        .filter((item) => item.status === "concluido")
        .reduce((total, item) => total + Number(item.valor_total), 0),
    };
  }, [agendamentos, user.profissional_id, user.role]);

  function abrirNovo(profissionalId?: string, hora?: string) {
    if (user.role !== "admin" && !profissionalVinculado) {
      return;
    }
    setAgendamentoEditando({
      profissional_id:
        user.role === "admin"
          ? profissionalId ?? profissionais[0]?.id
          : user.profissional_id ?? undefined,
      data: obterDataHoje(),
      hora_inicio: hora ?? "08:00",
      status: "agendado",
      observacoes: "",
      servicos: [],
      produtos: [],
      valor_total: 0,
    });
    setModalAberto(true);
  }

  function abrirEdicao(
    agendamento: AgendamentoTela,
  ) {
    if (
      user.role !== "admin" &&
      agendamento.profissional_id !== user.profissional_id
    ) {
      return;
    }

    if (
      agendamento.cliente &&
      !clientes.some((client) => client.id === agendamento.cliente?.id)
    ) {
      setClientes((current) => [...current, agendamento.cliente!]);
    }
    for (const line of agendamento.servicos ?? []) {
      if (!servicos.some((service) => service.id === line.servico_id)) {
        setServicos((current) => [...current, line.servico]);
      }
    }
    for (const line of agendamento.produtos ?? []) {
      if (!produtos.some((product) => product.id === line.produto_id)) {
        setProdutos((current) => [...current, line.produto]);
      }
    }
    setAgendamentoEditando({
      id: agendamento.id,
      cliente_id: agendamento.cliente_id,
      profissional_id: agendamento.profissional_id,
      data: agendamento.data,
      hora_inicio: agendamento.hora_inicio,
      hora_fim: agendamento.hora_fim,
      status: agendamento.status,
      observacoes: agendamento.observacoes,
      valor_total: Number(agendamento.valor_total),
      servicos: agendamento.servicos ?? [],
      produtos: agendamento.produtos ?? [],
    });
    setModalAberto(true);
  }

  async function salvar(dados: DadosModalAgendamento) {
    if (
      user.role !== "admin" &&
      dados.profissional_id !== user.profissional_id
    ) {
      throw new Error("Você só pode agendar para o seu próprio perfil.");
    }

    const result = dados.id
      ? await authApi.updateAppointment(dados.id, dados)
      : await authApi.createAppointment(dados);
    const registro = paraAgendamentoTela(result.appointment);
    if (registro.cliente && !clientes.some((client) => client.id === registro.cliente?.id)) {
      setClientes((items) => [...items, registro.cliente!]);
    }

    setAgendamentos((itens) =>
      dados.id
        ? itens.map((item) => (item.id === dados.id ? registro : item))
        : [...itens, registro],
    );
    setModalAberto(false);
  }

  async function concluir(dados: DadosModalAgendamento) {
    await salvar({ ...dados, status: "concluido" });
  }

  async function cancelar(id: string) {
    if (
      user.role !== "admin" &&
      !agendamentos.some(
        (item) =>
          item.id === id &&
          item.profissional_id === user.profissional_id,
      )
    ) {
      return;
    }

    const result = await authApi.cancelAppointment(id);
    const updated = paraAgendamentoTela(result.appointment);
    setAgendamentos((items) =>
      items.map((item) => (item.id === id ? updated : item)),
    );
    setModalAberto(false);
  }

  async function excluir(id: string) {
    if (
      user.role !== "admin" &&
      !agendamentos.some(
        (item) =>
          item.id === id &&
          item.profissional_id === user.profissional_id,
      )
    ) {
      return;
    }

    await authApi.deleteAppointment(id);
    setAgendamentos((itens) => itens.filter((item) => item.id !== id));
    setModalAberto(false);
  }

  function navigateToSection(section: ManagementSection): void {
    if (
      user.role !== "admin" &&
      section !== "agenda" &&
      section !== "commissions"
    ) {
      setActiveSection("agenda");
      setMobileMenuOpen(false);
      return;
    }
    setActiveSection(section);
    setMobileMenuOpen(false);

    if (section === "staff") {
      onManageUsers();
    }
  }

  const sectionTitles: Record<ManagementSection, string> = {
    agenda: "Agenda",
    clients: "Clientes",
    services: "Serviços",
    products: "Produtos",
    commissions: "Comissões",
    payables: "Contas a Pagar",
    reports: "Relatório",
    staff: "Funcionárias",
  };

  return (
    <main className="flex min-h-screen bg-fundo-app text-oliva-escuro">
      <ManagementNavigation
        activeSection={activeSection}
        collapsed={desktopMenuCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onMyAccount={() => {
          setMyAccountOpen(true);
          setMobileMenuOpen(false);
        }}
        onLogout={onLogout}
        onNavigate={navigateToSection}
        role={user.role}
      />

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-musgo-suave/20 bg-superficie/95 backdrop-blur">
          <div className="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-6">
            <button
              aria-expanded={mobileMenuOpen}
              aria-label="Abrir menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-musgo-suave/30 text-oliva-medio hover:bg-oliva-claro/15 lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              type="button"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              aria-expanded={!desktopMenuCollapsed}
              aria-label={
                desktopMenuCollapsed
                  ? "Expandir menu lateral"
                  : "Recolher menu lateral"
              }
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-musgo-suave/30 text-oliva-medio hover:bg-oliva-claro/15 lg:inline-flex"
              onClick={() =>
                setDesktopMenuCollapsed((current) => !current)
              }
              type="button"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex-1">
              <p className="hidden text-xs font-bold uppercase tracking-[0.16em] text-musgo-suave sm:block">
                Viviane Fernandes
              </p>
              <h1 className="truncate text-lg font-extrabold text-oliva-escuro sm:text-xl">
                {sectionTitles[activeSection]}
              </h1>
            </div>

            <span className="hidden max-w-48 truncate text-sm text-musgo-suave md:block">
              Olá, {user.nome}
            </span>
            {activeSection === "agenda" ? (
              <button
                className="botao-novo-agendamento px-3 py-2 text-sm sm:px-4"
                onClick={() => abrirNovo()}
                disabled={
                  user.role !== "admin" && !profissionalVinculado
                }
                type="button"
              >
                <span className="sm:hidden">+ Agendar</span>
                <span className="hidden sm:inline">
                  + Novo agendamento
                </span>
              </button>
            ) : null}
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] space-y-6 px-4 py-5 sm:px-6 sm:py-7">
          {activeSection === "agenda" ? (
            <>
              <section
                className={[
                  "grid gap-3",
                  user.role === "admin"
                    ? "sm:grid-cols-3"
                    : "sm:grid-cols-2",
                ].join(" ")}
              >
                <div className="surface-card p-5">
                  <p className="text-sm text-musgo-suave">Atendimentos hoje</p>
                  <strong className="mt-1 block text-3xl text-oliva-escuro">
                    {resumo.atendimentos}
                  </strong>
                </div>
                <div className="surface-card p-5">
                  <p className="text-sm text-musgo-suave">
                    {user.role === "admin"
                      ? "Faturamento concluído"
                      : "Valor diário (comissão a receber)"}
                  </p>
                  <strong className="mt-1 block text-3xl text-oliva-escuro">
                    {user.role === "admin"
                      ? resumo.faturamento.toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })
                      : comissaoDiaria === null
                        ? "—"
                        : comissaoDiaria.toLocaleString("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                          })}
                  </strong>
                  {user.role !== "admin" && erroComissaoDiaria ? (
                    <p className="mt-2 text-xs text-red-700" role="alert">
                      {erroComissaoDiaria}
                    </p>
                  ) : null}
                </div>
                {user.role === "admin" ? (
                  <div className="surface-card p-5">
                    <p className="text-sm text-musgo-suave">
                      Profissionais ativos
                    </p>
                    <strong className="mt-1 block text-3xl text-oliva-escuro">
                      {profissionais.filter((item) => item.ativo).length}
                    </strong>
                  </div>
                ) : null}
              </section>

              {erroProfissionais ? (
                <div
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
                  role="alert"
                >
                  {erroProfissionais}
                </div>
              ) : null}

              {user.role !== "admin" && !profissionalVinculado ? (
                <div
                  className="surface-card border border-oliva-claro/60 p-6 text-sm leading-6 text-musgo-suave"
                  role="status"
                >
                  Seu acesso ainda não está vinculado a um perfil profissional.
                  Peça à administradora para vincular seu perfil antes de
                  consultar a agenda.
                </div>
              ) : (
                <CalendarioLinha
                  profissionais={profissionais}
                  agendamentos={agendamentos}
                  bloqueios={bloqueios}
                  onSlotClick={abrirNovo}
                  onAgendamentoClick={abrirEdicao}
                />
              )}
            </>
          ) : null}

          {activeSection === "commissions" ? (
            <CommissionsPage user={user} />
          ) : null}
          {activeSection === "clients" && user.role === "admin" ? (
            <ClientsPage />
          ) : null}
          {activeSection === "services" && user.role === "admin" ? (
            <ServicesPage />
          ) : null}
          {activeSection === "products" && user.role === "admin" ? (
            <ProductsPage />
          ) : null}
          {activeSection === "payables" && user.role === "admin" ? (
            <PayablesPage role={user.role} />
          ) : null}
          {activeSection === "reports" && user.role === "admin" ? (
            <ReportsPage />
          ) : null}
          {activeSection === "staff" && user.role === "admin" ? (
            <section className="surface-card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-oliva-escuro">
                  Equipe do salão
                </h2>
                <p className="mt-1 text-sm text-musgo-suave">
                  {profissionais.length} profissional(is) ativa(s) na agenda.
                </p>
              </div>
              {user.role === "admin" ? (
                <button
                  className="rounded-lg bg-oliva-medio px-4 py-2.5 text-sm font-bold text-white transition hover:bg-oliva-escuro"
                  onClick={onManageUsers}
                  type="button"
                >
                  Gerenciar funcionárias
                </button>
              ) : (
                <p className="text-sm text-musgo-suave">
                  O gerenciamento de contas é restrito à administradora.
                </p>
              )}
            </section>
          ) : null}
        </div>
      </div>

      <ModalAgendamento
        aberto={modalAberto}
        profissionalBloqueado={user.role !== "admin"}
        agendamento={agendamentoEditando}
        clientes={clientes}
        profissionais={profissionais}
        servicos={servicos}
        produtos={produtos}
        onFechar={() => setModalAberto(false)}
        onSalvar={salvar}
        onConcluir={concluir}
        onCancelarAgendamento={cancelar}
        onExcluir={excluir}
      />
      {myAccountOpen ? (
        <MyAccountModal
          user={user}
          onClose={() => setMyAccountOpen(false)}
          onAccountUpdated={onAccountUpdated}
        />
      ) : null}
    </main>
  );
}

function paraAgendamentoTela(
  appointment: AgendaAppointment,
): AgendamentoTela {
  return {
    ...appointment,
    criado_em: new Date(appointment.criado_em),
    atualizado_em: new Date(appointment.atualizado_em),
    profissional: {
      ...appointment.profissional,
      criado_em: new Date(appointment.profissional.criado_em),
    },
  };
}
