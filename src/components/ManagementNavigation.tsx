import {
  BadgeDollarSign,
  CalendarDays,
  ChartColumnIncreasing,
  CircleUserRound,
  LogOut,
  Package,
  Scissors,
  Users,
  UsersRound,
  Wallet,
} from "lucide-react";
import type { UserRole } from "../types";
import CatalogIcon from "./CatalogIcon";

export type ManagementSection =
  | "agenda"
  | "clients"
  | "services"
  | "products"
  | "commissions"
  | "payables"
  | "reports"
  | "staff";

interface NavigationItem {
  id: ManagementSection;
  label: string;
  Icon: typeof CalendarDays;
}

const items: NavigationItem[] = [
  { id: "agenda", label: "Agenda", Icon: CalendarDays },
  { id: "clients", label: "Clientes", Icon: Users },
  { id: "services", label: "Serviços", Icon: Scissors },
  { id: "products", label: "Produtos", Icon: Package },
  { id: "commissions", label: "Comissões", Icon: BadgeDollarSign },
  { id: "payables", label: "Contas a Pagar", Icon: Wallet },
  { id: "reports", label: "Relatório", Icon: ChartColumnIncreasing },
  { id: "staff", label: "Funcionárias", Icon: UsersRound },
];

interface NavigationListProps {
  activeSection: ManagementSection;
  collapsed?: boolean;
  onNavigate: (section: ManagementSection) => void;
  onMyAccount: () => void;
  onLogout: () => void;
  role: UserRole;
}

function NavigationList({
  activeSection,
  collapsed = false,
  onNavigate,
  onMyAccount,
  onLogout,
  role,
}: NavigationListProps) {
  const visibleItems =
    role === "admin"
      ? items
      : items.filter(
          ({ id }) => id === "agenda" || id === "commissions",
        );

  return (
    <div className="flex h-full flex-col">
      <nav
        aria-label="Navegação principal"
        className="flex-1 space-y-1 px-3 py-4"
      >
        {visibleItems.map(({ id, label, Icon }) => {
          const active = activeSection === id;
          const itemLabel =
            role !== "admin" && id === "commissions"
              ? "Comissão de ganhos"
              : label;
          return (
            <button
              aria-current={active ? "page" : undefined}
              aria-label={collapsed ? itemLabel : undefined}
              className={[
                "flex w-full items-center gap-3 rounded-xl border-l-4 px-3 py-3 text-left text-sm font-bold transition",
                collapsed ? "justify-center" : "",
                active
                  ? "border-oliva-medio bg-lima-vibrante/25 text-oliva-escuro"
                  : "border-transparent text-musgo-suave hover:bg-oliva-claro/15 hover:text-oliva-escuro",
              ].join(" ")}
              key={id}
              onClick={() => onNavigate(id)}
              title={collapsed ? itemLabel : undefined}
              type="button"
            >
              {id === "clients" || id === "services" || id === "products" ? (
                <CatalogIcon
                  name={
                    id === "clients"
                      ? "clientes"
                      : id === "services"
                        ? "servicos"
                        : "produtos"
                  }
                  fallback={
                    id === "clients"
                      ? Users
                      : id === "services"
                        ? Scissors
                        : Package
                  }
                  className={[
                    "h-5 w-5 shrink-0 object-contain",
                    active ? "text-oliva-medio" : "",
                  ].join(" ")}
                />
              ) : (
                <Icon
                  className={[
                    "h-5 w-5 shrink-0",
                    active ? "text-oliva-medio" : "",
                  ].join(" ")}
                  aria-hidden="true"
                />
              )}
              {!collapsed ? <span>{itemLabel}</span> : null}
            </button>
          );
        })}
      </nav>

      <div className="sticky bottom-0 mx-4 mt-auto shrink-0 border-t border-musgo-suave/20 bg-superficie pt-3 pb-4">
        <button
          aria-label={collapsed ? "Minha conta" : undefined}
          className={[
            "mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold text-musgo-suave transition hover:bg-oliva-claro/15 hover:text-oliva-escuro",
            collapsed ? "justify-center" : "",
          ].join(" ")}
          onClick={onMyAccount}
          title={collapsed ? "Minha conta" : undefined}
          type="button"
        >
          <CircleUserRound className="h-5 w-5 shrink-0" aria-hidden="true" />
          {!collapsed ? <span>Minha conta</span> : null}
        </button>
        <button
          aria-label={collapsed ? "Sair" : undefined}
          className={[
            "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold text-red-700 transition hover:bg-red-50",
            collapsed ? "justify-center" : "",
          ].join(" ")}
          onClick={onLogout}
          title={collapsed ? "Sair" : undefined}
          type="button"
        >
          <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
          {!collapsed ? <span>Sair</span> : null}
        </button>
      </div>
    </div>
  );
}

interface ManagementNavigationProps {
  activeSection: ManagementSection;
  collapsed: boolean;
  mobileOpen: boolean;
  onNavigate: (section: ManagementSection) => void;
  onMyAccount: () => void;
  onLogout: () => void;
  onCloseMobile: () => void;
  role: UserRole;
}

export default function ManagementNavigation({
  activeSection,
  collapsed,
  mobileOpen,
  onNavigate,
  onMyAccount,
  onLogout,
  onCloseMobile,
  role,
}: ManagementNavigationProps) {
  return (
    <>
      <aside
        aria-label="Menu do salão"
        className={[
          "hidden shrink-0 border-r border-musgo-suave/20 bg-superficie transition-[width] duration-200 lg:block",
          collapsed ? "w-[76px]" : "w-64",
        ].join(" ")}
      >
        <NavigationList
          activeSection={activeSection}
          collapsed={collapsed}
          onMyAccount={onMyAccount}
          onLogout={onLogout}
          onNavigate={onNavigate}
          role={role}
        />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            aria-label="Fechar menu"
            className="absolute inset-0 bg-oliva-escuro/45"
            onClick={onCloseMobile}
            type="button"
          />
          <aside className="relative z-10 flex h-full w-[min(84vw,320px)] flex-col bg-superficie shadow-modal">
            <div className="border-b border-musgo-suave/20 px-5 py-5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-musgo-suave">
                Viviane Fernandes
              </p>
              <p className="mt-1 text-lg font-extrabold text-oliva-escuro">
                Gestão do salão
              </p>
            </div>
            <NavigationList
              activeSection={activeSection}
              onMyAccount={onMyAccount}
              onLogout={onLogout}
              onNavigate={onNavigate}
              role={role}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
