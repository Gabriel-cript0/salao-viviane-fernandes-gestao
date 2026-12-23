import { useEffect, useState, type FormEvent } from "react";

import {
  authApi,
  type CalendarProfessional,
  type ManagedUser,
} from "../services/api";

interface UsersPanelProps {
  onClose: () => void;
  onUsersChanged: () => void;
}

export default function UsersPanel({
  onClose,
  onUsersChanged,
}: UsersPanelProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [professionals, setProfessionals] = useState<
    CalendarProfessional[]
  >([]);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [removendoId, setRemovendoId] = useState<string | null>(null);
  const [vinculoSelecionado, setVinculoSelecionado] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    let active = true;

    Promise.all([authApi.listUsers(), authApi.listProfessionals()])
      .then(([{ users: lista }, { professionals: profissionaisAtivas }]) => {
        if (active) {
          setUsers(lista);
          setProfessionals(profissionaisAtivas);
          setErro("");
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErro(
            error instanceof Error
              ? error.message
              : "Não foi possível carregar os usuários.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setCarregando(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    setSalvando(true);

    try {
      const { user } = await authApi.createUser({ nome, email, senha });
      setUsers((current) => [...current, user].sort((a, b) => a.nome.localeCompare(b.nome)));
      onUsersChanged();
      setNome("");
      setEmail("");
      setSenha("");
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível cadastrar o usuário.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function handleDeleteUser(user: ManagedUser) {
    const confirmed = window.confirm(
      `Excluir o acesso de ${user.nome}? O perfil da agenda será desativado e os históricos serão preservados.`,
    );
    if (!confirmed) {
      return;
    }

    setErro("");
    setRemovendoId(user.id);
    try {
      await authApi.deleteUser(user.id);
      setUsers((current) => current.filter((item) => item.id !== user.id));
      setProfessionals((current) =>
        current.filter(
          (professional) => professional.id !== user.profissional_id,
        ),
      );
      onUsersChanged();
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível excluir o usuário.",
      );
    } finally {
      setRemovendoId(null);
    }
  }

  async function handleLinkProfessional(user: ManagedUser) {
    const professionalId = vinculoSelecionado[user.id];
    if (!professionalId) {
      setErro("Selecione o perfil profissional que deseja vincular.");
      return;
    }

    setErro("");
    setRemovendoId(user.id);
    try {
      const { user: updated } = await authApi.linkProfessional(
        user.id,
        professionalId,
      );
      setUsers((current) =>
        current.map((item) =>
          item.id === updated.id
            ? { ...item, profissional_id: updated.profissional_id }
            : item,
        ),
      );
      onUsersChanged();
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível vincular o perfil profissional.",
      );
    } finally {
      setRemovendoId(null);
    }
  }

  async function handleDeleteProfessional(
    professional: CalendarProfessional,
  ) {
    const confirmed = window.confirm(
      `Excluir ${professional.nome} da agenda? Os agendamentos e históricos serão preservados.`,
    );
    if (!confirmed) {
      return;
    }

    setErro("");
    setRemovendoId(professional.id);
    try {
      await authApi.deleteProfessional(professional.id);
      setProfessionals((current) =>
        current.filter((item) => item.id !== professional.id),
      );
      setUsers((current) =>
        current.filter(
          (user) =>
            user.profissional_id !== professional.id,
        ),
      );
      onUsersChanged();
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível excluir a profissional.",
      );
    } finally {
      setRemovendoId(null);
    }
  }

  const orphanProfessionals = professionals.filter(
    (professional) =>
      !users.some(
        (user) => user.profissional_id === professional.id,
      ),
  );
  const unassignedProfessionals = professionals.filter(
    (professional) =>
      !users.some((user) => user.profissional_id === professional.id),
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-oliva-escuro/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <section
        aria-labelledby="usuarios-titulo"
        aria-modal="true"
        className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-fundo-app p-5 shadow-modal sm:rounded-2xl sm:p-6"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-musgo-suave">
              Administração
            </p>
            <h2
              className="mt-1 text-xl font-bold text-oliva-escuro"
              id="usuarios-titulo"
            >
              Usuários
            </h2>
          </div>
          <button
            aria-label="Fechar usuários"
            className="rounded-lg p-2 text-xl leading-none text-musgo-suave hover:bg-oliva-claro/30"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        {erro ? (
          <p
            className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700"
            role="alert"
          >
            {erro}
          </p>
        ) : null}

        <form
          className="mt-5 grid gap-3 rounded-xl border border-musgo-suave/20 bg-superficie p-4 sm:grid-cols-2"
          onSubmit={handleSubmit}
        >
          <h3 className="text-sm font-bold text-oliva-escuro sm:col-span-2">
            Cadastrar profissional
          </h3>
          <input
            aria-label="Nome do profissional"
            autoComplete="name"
            className="rounded-lg border px-3 py-2"
            maxLength={150}
            minLength={2}
            onChange={(event) => setNome(event.target.value)}
            placeholder="Nome"
            required
            value={nome}
          />
          <input
            aria-label="E-mail do profissional"
            autoComplete="email"
            className="rounded-lg border px-3 py-2"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="E-mail"
            required
            type="email"
            value={email}
          />
          <input
            aria-label="Senha temporária"
            autoComplete="new-password"
            className="rounded-lg border px-3 py-2 sm:col-span-2"
            minLength={12}
            onChange={(event) => setSenha(event.target.value)}
            placeholder="Senha inicial (mínimo 12 caracteres)"
            required
            type="password"
            value={senha}
          />
          <button
            className="botao-primario sm:col-span-2 disabled:opacity-60"
            disabled={salvando}
            type="submit"
          >
            {salvando ? "Salvando..." : "Criar usuário"}
          </button>
        </form>

        <div className="mt-5 overflow-hidden rounded-xl border border-musgo-suave/20 bg-superficie">
          <h3 className="border-b border-musgo-suave/20 px-4 py-3 text-sm font-bold text-oliva-escuro">
            Contas cadastradas
          </h3>
          {carregando ? (
            <p className="px-4 py-4 text-sm text-musgo-suave">
              Carregando usuários...
            </p>
          ) : users.length === 0 ? (
            <p className="px-4 py-4 text-sm text-musgo-suave">
              Ainda não há usuários cadastrados.
            </p>
          ) : (
            <ul className="divide-y divide-musgo-suave/15">
              {users.map((user) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  key={user.id}
                >
                  <span>
                    <strong className="block text-sm text-oliva-escuro">
                      {user.nome}
                    </strong>
                    <span className="text-xs text-musgo-suave">
                      {user.email}
                    </span>
                  </span>
                  <span className="rounded-full bg-oliva-claro/20 px-2.5 py-1 text-xs font-semibold text-oliva-escuro">
                    {user.role === "admin" ? "Administradora" : "Profissional"}
                  </span>
                  {user.role === "profissional" && !user.profissional_id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="sr-only" htmlFor={`vinculo-${user.id}`}>
                        Perfil profissional de {user.nome}
                      </label>
                      <select
                        className="rounded-lg border border-musgo-suave/40 bg-superficie px-2 py-1.5 text-xs text-oliva-escuro"
                        id={`vinculo-${user.id}`}
                        onChange={(event) =>
                          setVinculoSelecionado((current) => ({
                            ...current,
                            [user.id]: event.target.value,
                          }))
                        }
                        value={vinculoSelecionado[user.id] ?? ""}
                      >
                        <option value="">Vincular perfil...</option>
                        {unassignedProfessionals.map((professional) => (
                          <option key={professional.id} value={professional.id}>
                            {professional.nome}
                          </option>
                        ))}
                      </select>
                      <button
                        className="rounded-lg bg-oliva-medio px-3 py-1.5 text-xs font-semibold text-white hover:bg-oliva-escuro disabled:opacity-60"
                        disabled={
                          !vinculoSelecionado[user.id] ||
                          removendoId === user.id
                        }
                        onClick={() => void handleLinkProfessional(user)}
                        type="button"
                      >
                        Vincular
                      </button>
                    </div>
                  ) : null}
                  {user.role === "profissional" ? (
                    <button
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                      disabled={removendoId === user.id}
                      onClick={() => void handleDeleteUser(user)}
                      type="button"
                    >
                      {removendoId === user.id ? "Excluindo..." : "Excluir"}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
        {orphanProfessionals.length > 0 ? (
          <div className="mt-5 overflow-hidden rounded-xl border border-musgo-suave/20 bg-superficie">
            <h3 className="border-b border-musgo-suave/20 px-4 py-3 text-sm font-bold text-oliva-escuro">
              Profissionais sem conta de acesso
            </h3>
            <ul className="divide-y divide-musgo-suave/15">
              {orphanProfessionals.map((professional) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  key={professional.id}
                >
                  <strong className="text-sm text-oliva-escuro">
                    {professional.nome}
                  </strong>
                  <button
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                    disabled={removendoId === professional.id}
                    onClick={() =>
                      void handleDeleteProfessional(professional)
                    }
                    type="button"
                  >
                    {removendoId === professional.id
                      ? "Excluindo..."
                      : "Excluir"}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
