import { useState, type FormEvent } from "react";
import { Eye, EyeOff, X } from "lucide-react";
import { authApi } from "../services/api";
import type { AuthenticatedUser } from "../types";

interface MyAccountModalProps {
  user: AuthenticatedUser;
  onClose: () => void;
  onAccountUpdated: (user: AuthenticatedUser) => void;
}

export default function MyAccountModal({
  user,
  onClose,
  onAccountUpdated,
}: MyAccountModalProps) {
  const [email, setEmail] = useState("");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState("");
  const [mostrarSenhas, setMostrarSenhas] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro("");
    setSucesso("");

    const novoEmail = email.trim();
    const desejaTrocarSenha = novaSenha.length > 0;
    if (!novoEmail && !desejaTrocarSenha) {
      setErro("Informe um novo e-mail ou uma nova senha.");
      return;
    }

    if (confirmarNovaSenha && !desejaTrocarSenha) {
      setErro("Informe a nova senha antes de confirmá-la.");
      return;
    }

    if (desejaTrocarSenha && novaSenha !== confirmarNovaSenha) {
      setErro("A confirmação da nova senha não corresponde.");
      return;
    }

    setSalvando(true);
    try {
      const { user: updatedUser } = await authApi.updateMyAccount({
        senhaAtual,
        ...(novoEmail ? { email: novoEmail } : {}),
        ...(desejaTrocarSenha
          ? { novaSenha, confirmarNovaSenha }
          : {}),
      });
      onAccountUpdated(updatedUser);
      setEmail("");
      setSenhaAtual("");
      setNovaSenha("");
      setConfirmarNovaSenha("");
      setSucesso("Sua conta foi atualizada com sucesso.");
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível atualizar sua conta.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-oliva-escuro/45 px-4 py-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !salvando) {
          onClose();
        }
      }}
    >
      <section
        aria-labelledby="my-account-title"
        aria-modal="true"
        className="surface-card max-h-full w-full max-w-lg overflow-y-auto p-5 shadow-modal sm:p-7"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              className="text-xl font-extrabold text-oliva-escuro"
              id="my-account-title"
            >
              Minha conta
            </h2>
            <p className="mt-1 text-sm text-musgo-suave">
              Atualize seu e-mail ou sua senha de acesso.
            </p>
          </div>
          <button
            aria-label="Fechar"
            className="rounded-lg p-2 text-musgo-suave hover:bg-oliva-claro/15 hover:text-oliva-escuro"
            disabled={salvando}
            onClick={onClose}
            type="button"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form className="mt-6 space-y-5" onSubmit={(event) => void salvar(event)}>
          <div>
            <h3 className="text-sm font-bold text-oliva-escuro">
              Alterar e-mail
            </h3>
            <p className="mt-1 text-xs text-musgo-suave">
              E-mail atual: <span className="font-semibold">{user.email}</span>
            </p>
            <label
              className="mt-3 block text-sm font-semibold text-oliva-escuro"
              htmlFor="my-account-email"
            >
              Novo e-mail
            </label>
            <input
              autoComplete="email"
              className="mt-1 w-full rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm text-oliva-escuro"
              id="my-account-email"
              maxLength={255}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Digite o novo e-mail"
              type="email"
              value={email}
            />
          </div>

          <div className="border-t border-musgo-suave/20 pt-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-oliva-escuro">
                Alterar senha
              </h3>
              <button
                aria-pressed={mostrarSenhas}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-oliva-medio hover:text-oliva-escuro"
                onClick={() => setMostrarSenhas((current) => !current)}
                type="button"
              >
                {mostrarSenhas ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
                {mostrarSenhas ? "Ocultar senhas" : "Mostrar senhas"}
              </button>
            </div>

            <div className="mt-3 space-y-3">
              <label className="block text-sm font-semibold text-oliva-escuro">
                Senha atual
                <input
                  autoComplete="current-password"
                  className="mt-1 w-full rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm text-oliva-escuro"
                  maxLength={128}
                  onChange={(event) => setSenhaAtual(event.target.value)}
                  required
                  type={mostrarSenhas ? "text" : "password"}
                  value={senhaAtual}
                />
              </label>
              <label className="block text-sm font-semibold text-oliva-escuro">
                Nova senha
                <input
                  autoComplete="new-password"
                  className="mt-1 w-full rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm text-oliva-escuro"
                  maxLength={128}
                  minLength={12}
                  onChange={(event) => setNovaSenha(event.target.value)}
                  type={mostrarSenhas ? "text" : "password"}
                  value={novaSenha}
                />
                <span className="mt-1 block text-xs font-normal text-musgo-suave">
                  Use entre 12 e 128 caracteres.
                </span>
              </label>
              <label className="block text-sm font-semibold text-oliva-escuro">
                Confirmar nova senha
                <input
                  autoComplete="new-password"
                  className="mt-1 w-full rounded-lg border border-musgo-suave/40 bg-white px-3 py-2 text-sm text-oliva-escuro"
                  maxLength={128}
                  onChange={(event) =>
                    setConfirmarNovaSenha(event.target.value)
                  }
                  type={mostrarSenhas ? "text" : "password"}
                  value={confirmarNovaSenha}
                />
              </label>
            </div>
          </div>

          {erro ? (
            <p
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {erro}
            </p>
          ) : null}
          {sucesso ? (
            <p
              className="rounded-lg border border-lima-vibrante/50 bg-lima-vibrante/15 px-3 py-2 text-sm text-oliva-escuro"
              role="status"
            >
              {sucesso}
            </p>
          ) : null}

          <div className="flex justify-end gap-3 border-t border-musgo-suave/20 pt-4">
            <button
              className="rounded-lg border border-musgo-suave/30 px-4 py-2.5 text-sm font-bold text-musgo-suave transition hover:bg-oliva-claro/15"
              disabled={salvando}
              onClick={onClose}
              type="button"
            >
              Fechar
            </button>
            <button
              className="botao-primario"
              disabled={salvando}
              type="submit"
            >
              {salvando ? "Salvando..." : "Salvar alterações"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
