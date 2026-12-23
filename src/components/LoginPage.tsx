import {
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import logoSalão from "./vivianesalao.png";
import {
  useState,
  type FormEvent,
  type SyntheticEvent,
} from "react";

interface LoginPageProps {
  setupRequired: boolean;
  onLogin: (
    dados: {
      nome?: string;
      email: string;
      senha: string;
    },
  ) => Promise<void>;
}

export default function LoginPage({
  setupRequired,
  onLogin,
}: LoginPageProps) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [logoComErro, setLogoComErro] = useState(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setErro("");
    setEnviando(true);

    try {
      await onLogin({
        ...(setupRequired ? { nome } : {}),
        email,
        senha,
      });
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível entrar. Tente novamente.",
      );
    } finally {
      setEnviando(false);
    }
  }

  function handleLogoError(
    event: SyntheticEvent<HTMLImageElement>,
  ): void {
    event.currentTarget.style.display = "none";
    setLogoComErro(true);
  }

  return (
    <main className="min-h-screen bg-fundo-app">
      <div className="grid min-h-screen lg:grid-cols-2">
        <section className="relative hidden min-h-screen overflow-hidden bg-superficie lg:flex lg:items-center lg:justify-center">
          <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full border-[36px] border-oliva-claro/20" />

          <div className="pointer-events-none absolute -bottom-40 -right-32 h-96 w-96 rounded-full border-[42px] border-lima-vibrante/20" />

          <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-oliva-claro/10 blur-3xl" />

          <div className="relative z-10 flex w-full max-w-md flex-col items-center px-8 text-center">
            {!logoComErro ? (
              <img
                src={logoSalão}
                alt="Logo Viviane Fernandes"
                onError={handleLogoError}
                className="mb-8 max-h-40 max-w-[280px] object-contain"
              />
            ) : (
              <div className="mb-8 flex flex-col items-center">
                <div className="flex h-32 w-32 items-center justify-center rounded-[2rem] border-2 border-musgo-suave bg-oliva-escuro text-5xl font-extrabold tracking-[-0.08em] text-lima-vibrante shadow-xl">
                  VF
                </div>

                <p className="mt-5 text-2xl font-extrabold tracking-tight text-oliva-escuro">
                  Viviane Fernandes
                </p>
              </div>
            )}

            <div className="h-px w-20 bg-lima-vibrante" />

            <p className="mt-6 text-sm font-bold uppercase tracking-[0.24em] text-musgo-suave">
              Gestão exclusiva
            </p>
            <ul className="mt-4 space-y-3 text-left text-2xl font-extrabold leading-tight text-oliva-escuro sm:text-3xl">
              <li className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-2.5 h-2.5 w-2.5 shrink-0 rounded-full bg-oliva-medio sm:mt-3 sm:h-3 sm:w-3"
                />
                <span>Criadora da técnica exclusiva One-by-One.</span>
              </li>

              <li className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-2.5 h-2.5 w-2.5 shrink-0 rounded-full bg-oliva-medio sm:mt-3 sm:h-3 sm:w-3"
                />
                <span>Especialistas em Loiros.</span>
              </li>

              <li className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-2.5 h-2.5 w-2.5 shrink-0 rounded-full bg-oliva-medio sm:mt-3 sm:h-3 sm:w-3"
                />
                <span>Megahista com mais de 5 técnicas personalizadas.</span>
              </li>
            </ul>

            <p className="mt-5 max-w-sm text-sm leading-6 text-musgo-suave">
              Acompanhe a agenda, cuide dos clientes e tenha
              clareza sobre os resultados do salão Viviane
              Fernandes.
            </p>

            <div className="mt-9 flex items-center gap-2 rounded-full border border-oliva-claro/60 bg-oliva-claro/15 px-4 py-2.5 text-xs font-bold text-oliva-medio">
              <ShieldCheck
                className="h-4 w-4 text-oliva-medio"
                aria-hidden="true"
              />
              Ambiente seguro e exclusivo
            </div>
          </div>
        </section>

        <section className="flex min-h-screen items-center justify-center bg-[#F2F2E8] px-5 py-8 sm:px-8 lg:px-14">
          <div className="w-full max-w-lg">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              {!logoComErro ? (
                <img
                  src={logoSalão}
                  alt="Logo Viviane Fernandes"
                  onError={handleLogoError}
                  className="h-14 w-14 rounded-full object-contain"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-musgo-suave bg-oliva-escuro text-sm font-extrabold tracking-[-0.08em] text-lima-vibrante shadow-sm">
                  VF
                </div>
              )}

              <div>
                <p className="text-base font-extrabold text-oliva-escuro">
                  Viviane Fernandes
                </p>

                <p className="mt-0.5 text-xs text-musgo-suave">
                  Gestão do salão
                </p>
              </div>
            </div>

            <div className="mb-8">
              <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-musgo-suave">
                Gestão do salão
              </p>

              <h2 className="mt-4 font-serif text-4xl font-bold leading-tight tracking-[-0.03em] text-oliva-escuro sm:text-5xl">
                Viviane Fernandes.
              </h2>

              <p className="mt-5 max-w-md text-sm leading-6 text-musgo-suave">
                {setupRequired
                  ? "Crie a primeira conta administradora. Ela poderá cadastrar os demais usuários."
                  : "Entre com seu e-mail e senha para acessar o painel do salão."}
              </p>
            </div>

            {erro ? (
              <div
                className="mb-5 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700"
                role="alert"
              >
                {erro}
              </div>
            ) : (
              <div className="mb-5 rounded-2xl border border-oliva-claro/70 bg-oliva-claro/15 px-4 py-3 text-sm leading-6 text-oliva-medio">
                Acesse sua conta e tenha controle da agenda e
                das finanças do salão.
              </div>
            )}

            <form
              className="space-y-5"
              onSubmit={handleSubmit}
              noValidate
            >
              {setupRequired ? (
                <div>
                  <label
                    className="mb-2 block text-sm font-bold text-oliva-escuro"
                    htmlFor="login-nome"
                  >
                    Nome da administradora
                  </label>

                  <input
                    autoComplete="name"
                    className={[
                      "w-full rounded-2xl border",
                      "border-musgo-suave/45 bg-white px-4 py-3.5",
                      "text-sm text-oliva-escuro",
                      "placeholder:text-musgo-suave/70",
                      "transition focus:border-oliva-medio",
                      "focus:outline-none focus:ring-4",
                      "focus:ring-lima-vibrante/30",
                    ].join(" ")}
                    id="login-nome"
                    maxLength={150}
                    minLength={2}
                    onChange={(event) =>
                      setNome(event.target.value)
                    }
                    placeholder="Nome completo"
                    required
                    value={nome}
                  />
                </div>
              ) : null}

              <div>
                <label
                  className="mb-2 block text-sm font-bold text-oliva-escuro"
                  htmlFor="login-email"
                >
                  E-mail
                </label>

                <input
                  autoComplete="email"
                  className={[
                    "w-full rounded-2xl border",
                    "border-musgo-suave/45 bg-white px-4 py-3.5",
                    "text-sm text-oliva-escuro",
                    "placeholder:text-musgo-suave/70",
                    "transition focus:border-oliva-medio",
                    "focus:outline-none focus:ring-4",
                    "focus:ring-lima-vibrante/30",
                  ].join(" ")}
                  id="login-email"
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="seu@email.com"
                  required
                  type="email"
                  value={email}
                />
              </div>

              <div>
                <label
                  className="mb-2 block text-sm font-bold text-oliva-escuro"
                  htmlFor="login-senha"
                >
                  Senha
                </label>

                <div className="relative">
                  <input
                    autoComplete={
                      setupRequired
                        ? "new-password"
                        : "current-password"
                    }
                    className={[
                      "w-full rounded-2xl border",
                      "border-musgo-suave/45 bg-white px-4 py-3.5 pr-12",
                      "text-sm text-oliva-escuro",
                      "placeholder:text-musgo-suave/70",
                      "transition focus:border-oliva-medio",
                      "focus:outline-none focus:ring-4",
                      "focus:ring-lima-vibrante/30",
                    ].join(" ")}
                    id="login-senha"
                    minLength={12}
                    onChange={(event) =>
                      setSenha(event.target.value)
                    }
                    placeholder="Mínimo de 12 caracteres"
                    required
                    type={mostrarSenha ? "text" : "password"}
                    value={senha}
                  />

                  <button
                    type="button"
                    className={[
                      "absolute inset-y-0 right-3 flex items-center",
                      "rounded-lg px-2 text-musgo-suave",
                      "transition hover:text-oliva-medio",
                      "focus:outline-none focus:ring-2",
                      "focus:ring-lima-vibrante",
                    ].join(" ")}
                    onClick={() =>
                      setMostrarSenha((valorAtual) => !valorAtual)
                    }
                    aria-label={
                      mostrarSenha
                        ? "Ocultar senha"
                        : "Mostrar senha"
                    }
                    aria-pressed={mostrarSenha}
                  >
                    {mostrarSenha ? (
                      <EyeOff
                        className="h-5 w-5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Eye
                        className="h-5 w-5"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </div>

                {setupRequired ? (
                  <p className="mt-2 text-xs text-musgo-suave">
                    Use pelo menos 12 caracteres.
                  </p>
                ) : null}
              </div>

              <button
                className={[
                  "group flex w-full items-center justify-between",
                  "rounded-2xl bg-oliva-medio px-5 py-4",
                  "text-left text-sm font-extrabold text-white",
                  "shadow-md transition hover:bg-oliva-escuro",
                  "focus:outline-none focus:ring-4",
                  "focus:ring-lima-vibrante/40",
                  "disabled:cursor-not-allowed",
                  "disabled:opacity-60",
                ].join(" ")}
                disabled={enviando}
                type="submit"
              >
                <span>
                  {enviando
                    ? "Aguarde..."
                    : setupRequired
                      ? "Criar conta administradora"
                      : "Entrar no painel"}
                </span>

                {enviando ? (
                  <span
                    className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white"
                    aria-label="Processando"
                  />
                ) : (
                  <ArrowRight
                    className="h-5 w-5 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                )}
              </button>
            </form>

            <p className="mt-8 text-center text-xs leading-5 text-musgo-suave sm:text-left">
              Acesso restrito à equipe do salão Viviane
              Fernandes.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}