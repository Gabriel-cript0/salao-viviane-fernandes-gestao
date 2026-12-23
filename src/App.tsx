import { useCallback, useEffect, useState } from "react";

import LoginPage from "./components/LoginPage";
import SalonDashboard from "./components/SalonDashboard";
import UsersPanel from "./components/UsersPanel";
import { authApi } from "./services/api";
import type { AuthenticatedUser } from "./types";

export default function App() {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [globalError, setGlobalError] = useState("");
  const [usersPanelOpen, setUsersPanelOpen] = useState(false);
  const [professionalsRefreshKey, setProfessionalsRefreshKey] = useState(0);

  const refreshAuthStatus = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const status = await authApi.status();
      setSetupRequired(status.setupRequired);
      setUser(status.user);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Não foi possível conectar ao servidor.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  async function handleLogin(dados: {
    nome?: string;
    email: string;
    senha: string;
  }) {
    const result = setupRequired
      ? await authApi.setup({
          nome: dados.nome ?? "",
          email: dados.email,
          senha: dados.senha,
        })
      : await authApi.login({
          email: dados.email,
          senha: dados.senha,
        });

    setUser(result.user);
    setSetupRequired(false);
    setGlobalError("");
  }

  async function handleLogout() {
    try {
      await authApi.logout();
      setUser(null);
      setUsersPanelOpen(false);
      setGlobalError("");
    } catch (error) {
      setGlobalError(
        error instanceof Error
          ? error.message
          : "Não foi possível encerrar a sessão.",
      );
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-fundo-app px-4">
        <p className="text-sm font-medium text-musgo-suave">
          Verificando acesso...
        </p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-fundo-app px-4 py-8">
        <section
          className="surface-card w-full max-w-lg p-6"
          role="alert"
        >
          <h1 className="text-xl font-bold text-oliva-escuro">
            Não foi possível conectar
          </h1>
          <p className="mt-2 text-sm leading-6 text-musgo-suave">
            {loadError}
          </p>
          <p className="mt-2 text-sm leading-6 text-musgo-suave">
            Verifique o arquivo <code>.env</code>, a variável{" "}
            <code>DATABASE_URL</code> e se o banco PostgreSQL está acessível.
          </p>
          <button
            className="botao-primario mt-5"
            onClick={() => void refreshAuthStatus()}
            type="button"
          >
            Tentar novamente
          </button>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <LoginPage
        setupRequired={setupRequired}
        onLogin={handleLogin}
      />
    );
  }

  return (
    <>
      {globalError ? (
        <div
          className="fixed left-1/2 top-3 z-[60] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-card"
          role="alert"
        >
          {globalError}
        </div>
      ) : null}
      <SalonDashboard
        onLogout={() => void handleLogout()}
        onAccountUpdated={setUser}
        onManageUsers={() => {
          if (user.role === "admin") {
            setUsersPanelOpen(true);
          } else {
            setGlobalError(
              "O gerenciamento de funcionárias é restrito à administradora.",
            );
          }
        }}
        professionalsRefreshKey={professionalsRefreshKey}
        user={user}
      />
      {usersPanelOpen && user.role === "admin" ? (
        <UsersPanel
          onClose={() => setUsersPanelOpen(false)}
          onUsersChanged={() =>
            setProfessionalsRefreshKey((current) => current + 1)
          }
        />
      ) : null}
    </>
  );
}
