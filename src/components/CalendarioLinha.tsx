import {
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";

import type {
  Agendamento,
  BloqueioAgenda,
  Profissional,
} from "../types";
import type {
  AgendaAppointment,
  AppointmentClient,
} from "../services/api";

type CalendarioAgendamento = Agendamento & {
  cliente?: AppointmentClient | null;
  profissional?: Profissional | null;
  servicos?: AgendaAppointment["servicos"];
  produtos?: AgendaAppointment["produtos"];
};

interface CalendarioLinhaProps {
  profissionais: Profissional[];
  agendamentos: CalendarioAgendamento[];
  bloqueios: BloqueioAgenda[];
  dataInicial?: string;
  onSlotClick: (profissionalId: string, hora: string) => void;
  onAgendamentoClick: (
    agendamento: CalendarioAgendamento,
  ) => void;
}

interface ItemHorario {
  hora: string;
  minutosDoDia: number;
}

const HORA_INICIAL = 0;
const HORA_FINAL = 24 * 60;
const INTERVALO_MINUTOS = 15;
const ALTURA_INTERVALO_PX = 60;

const itensHorario: ItemHorario[] = Array.from(
  {
    length: (HORA_FINAL - HORA_INICIAL) / INTERVALO_MINUTOS,
  },
  (_, indice) => {
    const minutosDoDia =
      HORA_INICIAL + indice * INTERVALO_MINUTOS;

    return {
      hora: formatarHora(minutosDoDia),
      minutosDoDia,
    };
  },
);

function obterDataHoje(): string {
  const hoje = new Date();

  return [
    hoje.getFullYear(),
    String(hoje.getMonth() + 1).padStart(2, "0"),
    String(hoje.getDate()).padStart(2, "0"),
  ].join("-");
}

function converterDataParaDate(data: string): Date {
  const [ano, mes, dia] = data.split("-").map(Number);

  return new Date(ano, (mes ?? 1) - 1, dia ?? 1);
}

function formatarDataCompleta(data: string): string {
  return converterDataParaDate(data).toLocaleDateString(
    "pt-BR",
    {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    },
  );
}

function formatarDataCurta(data: string): string {
  return converterDataParaDate(data).toLocaleDateString(
    "pt-BR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    },
  );
}

function formatarHora(minutosDoDia: number): string {
  const horas = Math.floor(minutosDoDia / 60);
  const minutos = minutosDoDia % 60;

  return `${String(horas).padStart(2, "0")}:${String(
    minutos,
  ).padStart(2, "0")}`;
}

function converterHoraParaMinutos(hora: string): number {
  const [horas, minutos] = hora.split(":").map(Number);

  return (horas ?? 0) * 60 + (minutos ?? 0);
}

function alterarData(data: string, quantidadeDias: number): string {
  const dataConvertida = converterDataParaDate(data);

  dataConvertida.setDate(
    dataConvertida.getDate() + quantidadeDias,
  );

  return [
    dataConvertida.getFullYear(),
    String(dataConvertida.getMonth() + 1).padStart(2, "0"),
    String(dataConvertida.getDate()).padStart(2, "0"),
  ].join("-");
}

function limitarNumero(
  valor: number,
  minimo: number,
  maximo: number,
): number {
  return Math.min(Math.max(valor, minimo), maximo);
}

function obterNomeAgendamento(
  agendamento: CalendarioAgendamento,
): string {
  if (agendamento.cliente?.nome) {
    return agendamento.cliente.nome;
  }

  return "Agendamento";
}

function obterCorProfissional(
  profissional: Profissional,
): string {
  if (profissional.cor_agenda) {
    return profissional.cor_agenda;
  }

  return "#575925";
}

function obterTextoStatus(
  status: Agendamento["status"],
): string {
  if (status === "concluido") {
    return "Concluído";
  }

  if (status === "cancelado") {
    return "Cancelado";
  }

  return "Agendado";
}

function obterHoraAtualEmMinutos(): number {
  const agora = new Date();

  return agora.getHours() * 60 + agora.getMinutes();
}

function normalizarHoraParaExibicao(hora: string): string {
  const minutosDoDia = converterHoraParaMinutos(hora);

  return formatarHora(minutosDoDia);
}

export default function CalendarioLinha({
  profissionais,
  agendamentos,
  bloqueios,
  dataInicial,
  onSlotClick,
  onAgendamentoClick,
}: CalendarioLinhaProps) {
  const [dataSelecionada, setDataSelecionada] = useState(
    dataInicial ?? obterDataHoje(),
  );

  const hoje = obterDataHoje();
  const eHoje = dataSelecionada === hoje;

  const agendamentosDoDia = useMemo(
    () =>
      agendamentos.filter(
        (agendamento) =>
          agendamento.data === dataSelecionada,
      ),
    [agendamentos, dataSelecionada],
  );

  const bloqueiosDoDia = useMemo(
    () =>
      bloqueios.filter(
        (bloqueio) => bloqueio.data === dataSelecionada,
      ),
    [bloqueios, dataSelecionada],
  );

  const minutosAtuais = obterHoraAtualEmMinutos();

  const linhaAtualTop = limitarNumero(
    ((minutosAtuais - HORA_INICIAL) /
      (HORA_FINAL - HORA_INICIAL)) *
      100,
    0,
    100,
  );

  function selecionarDataAnterior(): void {
    setDataSelecionada(alterarData(dataSelecionada, -1));
  }

  function selecionarDataHoje(): void {
    setDataSelecionada(hoje);
  }

  function selecionarProximaData(): void {
    setDataSelecionada(alterarData(dataSelecionada, 1));
  }

  function tratarCliqueNoSlot(
    evento: MouseEvent<HTMLDivElement>,
    profissionalId: string,
    itemHorario: ItemHorario,
  ): void {
    const elemento = evento.currentTarget;
    const retangulo = elemento.getBoundingClientRect();
    const distanciaVertical =
      evento.clientY - retangulo.top;

    const minutosAdicionais = Math.floor(
      (distanciaVertical / ALTURA_INTERVALO_PX) *
        INTERVALO_MINUTOS,
    );

    const minutosArredondados =
      Math.floor(minutosAdicionais / 5) * 5;

    const minutosDoDia = limitarNumero(
      itemHorario.minutosDoDia + minutosArredondados,
      HORA_INICIAL,
      HORA_FINAL - 5,
    );

    onSlotClick(
      profissionalId,
      formatarHora(minutosDoDia),
    );
  }

  function renderBlocoAgendamento(
    profissional: Profissional,
  ) {
    const agendamentosDoProfissional =
      agendamentosDoDia.filter(
        (agendamento) =>
          agendamento.profissional_id === profissional.id,
      );

    return agendamentosDoProfissional.map((agendamento) => {
      const inicio = converterHoraParaMinutos(
        agendamento.hora_inicio,
      );

      const fim = converterHoraParaMinutos(
        agendamento.hora_fim,
      );

      const inicioLimitado = limitarNumero(
        inicio,
        HORA_INICIAL,
        HORA_FINAL,
      );

      const fimLimitado = limitarNumero(
        fim,
        HORA_INICIAL,
        HORA_FINAL,
      );

      const duracao = Math.max(
        fimLimitado - inicioLimitado,
        5,
      );

      const top =
        ((inicioLimitado - HORA_INICIAL) /
          (HORA_FINAL - HORA_INICIAL)) *
        100;

      const altura =
        (duracao / (HORA_FINAL - HORA_INICIAL)) * 100;

      const cor = obterCorProfissional(profissional);

      const estiloBloco: CSSProperties = {
        top: `${top}%`,
        height: `${altura}%`,
        backgroundColor: cor,
        borderColor: cor,
      };

      const nomeAgendamento =
        obterNomeAgendamento(agendamento);

      return (
        <button
          key={agendamento.id}
          type="button"
          className={[
            "absolute left-1 right-1 z-20 overflow-hidden",
            "rounded-lg border-l-4 px-2 py-1 text-left text-xs",
            "text-white shadow-md transition",
            "hover:z-30 hover:brightness-95",
            "focus:outline-none focus:ring-2",
            "focus:ring-lima-vibrante focus:ring-offset-1",
            agendamento.status === "cancelado"
              ? "opacity-50 line-through"
              : "",
          ].join(" ")}
          style={estiloBloco}
          onClick={(evento) => {
            evento.stopPropagation();
            onAgendamentoClick(agendamento);
          }}
          title={[
            nomeAgendamento,
            `${normalizarHoraParaExibicao(
              agendamento.hora_inicio,
            )} - ${normalizarHoraParaExibicao(
              agendamento.hora_fim,
            )}`,
            obterTextoStatus(agendamento.status),
          ].join(" • ")}
        >
          <span className="block truncate font-bold">
            {nomeAgendamento}
          </span>

          <span className="block truncate text-[10px] font-medium text-white/90">
            {normalizarHoraParaExibicao(
              agendamento.hora_inicio,
            )}{" "}
            -{" "}
            {normalizarHoraParaExibicao(
              agendamento.hora_fim,
            )}
          </span>

          {duracao >= 45 ? (
            <span className="mt-0.5 block truncate text-[10px] text-white/80">
              {obterTextoStatus(agendamento.status)}
            </span>
          ) : null}
        </button>
      );
    });
  }

  function renderBlocoBloqueio(
    profissional: Profissional,
  ) {
    const bloqueiosDoProfissional =
      bloqueiosDoDia.filter(
        (bloqueio) =>
          bloqueio.profissional_id === profissional.id,
      );

    return bloqueiosDoProfissional.map((bloqueio) => {
      const inicio = converterHoraParaMinutos(
        bloqueio.hora_inicio,
      );

      const fim = converterHoraParaMinutos(
        bloqueio.hora_fim,
      );

      const inicioLimitado = limitarNumero(
        inicio,
        HORA_INICIAL,
        HORA_FINAL,
      );

      const fimLimitado = limitarNumero(
        fim,
        HORA_INICIAL,
        HORA_FINAL,
      );

      const duracao = Math.max(
        fimLimitado - inicioLimitado,
        5,
      );

      const top =
        ((inicioLimitado - HORA_INICIAL) /
          (HORA_FINAL - HORA_INICIAL)) *
        100;

      const altura =
        (duracao / (HORA_FINAL - HORA_INICIAL)) * 100;

      const estiloBloqueio: CSSProperties = {
        top: `${top}%`,
        height: `${altura}%`,
      };

      return (
        <div
          key={bloqueio.id}
          className={[
            "hachura-bloqueio absolute left-1 right-1 z-10",
            "overflow-hidden rounded-lg px-2 py-1",
            "pointer-events-none text-[11px] font-semibold",
          ].join(" ")}
          style={estiloBloqueio}
          title={[
            bloqueio.motivo ?? "Horário bloqueado",
            `${normalizarHoraParaExibicao(
              bloqueio.hora_inicio,
            )} - ${normalizarHoraParaExibicao(
              bloqueio.hora_fim,
            )}`,
          ].join(" • ")}
        >
          <span className="block truncate">
            {bloqueio.motivo ?? "Horário bloqueado"}
          </span>

          {duracao >= 30 ? (
            <span className="block truncate text-[10px] font-normal">
              {normalizarHoraParaExibicao(
                bloqueio.hora_inicio,
              )}{" "}
              -{" "}
              {normalizarHoraParaExibicao(
                bloqueio.hora_fim,
              )}
            </span>
          ) : null}
        </div>
      );
    });
  }

  return (
    <section className="w-full min-w-0 rounded-2xl bg-superficie">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-musgo-suave">
            Agenda do salão
          </p>

          <h2 className="mt-1 text-lg font-bold capitalize text-oliva-escuro sm:text-xl">
            {formatarDataCompleta(dataSelecionada)}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={[
              "rounded-lg border border-musgo-suave/40",
              "bg-superficie px-3 py-2 text-sm font-semibold",
              "text-oliva-medio transition hover:bg-oliva-claro/30",
              "focus:outline-none focus:ring-2",
              "focus:ring-lima-vibrante",
            ].join(" ")}
            onClick={selecionarDataAnterior}
          >
            Anterior
          </button>

          <button
            type="button"
            className={[
              "rounded-lg bg-oliva-medio px-3 py-2",
              "text-sm font-semibold text-white transition",
              "hover:bg-oliva-escuro focus:outline-none",
              "focus:ring-2 focus:ring-lima-vibrante",
            ].join(" ")}
            onClick={selecionarDataHoje}
          >
            Hoje
          </button>

          <button
            type="button"
            className={[
              "rounded-lg border border-musgo-suave/40",
              "bg-superficie px-3 py-2 text-sm font-semibold",
              "text-oliva-medio transition hover:bg-oliva-claro/30",
              "focus:outline-none focus:ring-2",
              "focus:ring-lima-vibrante",
            ].join(" ")}
            onClick={selecionarProximaData}
          >
            Próximo
          </button>

          <label className="sr-only" htmlFor="data-calendario">
            Selecionar data
          </label>

          <input
            id="data-calendario"
            type="date"
            value={dataSelecionada}
            onChange={(evento) =>
              setDataSelecionada(evento.target.value)
            }
            className={[
              "rounded-lg border border-musgo-suave/50",
              "bg-superficie px-3 py-2 text-sm font-medium",
              "text-oliva-escuro focus:border-oliva-medio",
              "focus:outline-none focus:ring-2",
              "focus:ring-lima-vibrante",
            ].join(" ")}
          />
        </div>
      </div>

      {profissionais.length === 0 ? (
        <div className="rounded-xl border border-dashed border-musgo-suave/50 bg-oliva-claro/10 p-8 text-center">
          <p className="font-semibold text-oliva-escuro">
            Nenhum profissional cadastrado.
          </p>

          <p className="mt-1 text-sm text-musgo-suave">
            Cadastre um profissional para visualizar a agenda.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-musgo-suave/25 bg-fundo-app">
          <div className="flex min-w-0 items-start">
            <div className="w-[88px] shrink-0 bg-superficie">
              <div className="flex h-16 items-center justify-center border-b border-r border-musgo-suave/25 px-2 text-center text-[10px] font-bold uppercase tracking-wide text-musgo-suave">
                Horário
              </div>
              {itensHorario.map((itemHorario) => (
                <div
                  key={itemHorario.hora}
                  className={[
                    "relative flex items-start justify-center",
                    "border-b border-r border-musgo-suave/20",
                    "bg-superficie pt-1 text-[10px] font-semibold",
                    "text-musgo-suave",
                  ].join(" ")}
                  style={{ height: `${ALTURA_INTERVALO_PX}px` }}
                >
                  {itemHorario.hora}
                </div>
              ))}
            </div>

            <div className="min-w-0 flex-1 overflow-x-auto scroll-smooth overscroll-x-contain">
              <div
                className="min-w-max"
                style={{ width: `calc(${profissionais.length} * 220px)` }}
              >
                <div
                  className="grid border-b border-musgo-suave/30 bg-superficie"
                  style={{
                    gridTemplateColumns: `repeat(${profissionais.length}, minmax(220px, 1fr))`,
                  }}
                >
                  {profissionais.map((profissional) => (
                    <div
                      key={profissional.id}
                      className="flex h-16 min-w-0 items-center gap-2 border-r border-musgo-suave/25 px-3"
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white"
                        style={{
                          backgroundColor: obterCorProfissional(profissional),
                        }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-oliva-escuro">
                          {profissional.nome}
                        </p>
                        <p className="truncate text-[11px] text-musgo-suave">
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  className="grid"
                  style={{
                    gridTemplateColumns: `repeat(${profissionais.length}, minmax(220px, 1fr))`,
                  }}
                >
                  {profissionais.map((profissional) => (
                    <div
                      key={profissional.id}
                      className="relative border-r border-musgo-suave/20"
                    >
                      {itensHorario.map((itemHorario) => (
                        <div
                          key={`${profissional.id}-${itemHorario.hora}`}
                          role="button"
                          tabIndex={0}
                          className={[
                            "relative border-b border-musgo-suave/20",
                            "bg-superficie transition-colors",
                            "hover:bg-lima-vibrante/10",
                            "focus:bg-lima-vibrante/10",
                            "focus:outline-none",
                          ].join(" ")}
                          style={{ height: `${ALTURA_INTERVALO_PX}px` }}
                          onClick={(evento) =>
                            tratarCliqueNoSlot(
                              evento,
                              profissional.id,
                              itemHorario,
                            )
                          }
                          onKeyDown={(evento) => {
                            if (
                              evento.key === "Enter" ||
                              evento.key === " "
                            ) {
                              evento.preventDefault();
                              onSlotClick(profissional.id, itemHorario.hora);
                            }
                          }}
                          aria-label={`Criar agendamento para ${profissional.nome} às ${itemHorario.hora}`}
                        />
                      ))}

                      {eHoje ? (
                        <div
                          className="pointer-events-none absolute left-0 right-0 z-30 h-0.5 bg-lima-vibrante shadow-[0_0_5px_rgba(212,217,89,0.9)]"
                          style={{ top: `${linhaAtualTop}%` }}
                        >
                          <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-lima-vibrante" />
                        </div>
                      ) : null}

                      {renderBlocoBloqueio(profissional)}
                      {renderBlocoAgendamento(profissional)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-musgo-suave">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-lima-vibrante" />
          <span>
            Hoje: {formatarDataCurta(dataSelecionada)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-3 w-5 rounded border border-musgo-suave/50 bg-[repeating-linear-gradient(-45deg,rgba(87,89,37,0.2)_0,rgba(87,89,37,0.2)_1px,transparent_1px,transparent_5px)]" />
          <span>Bloqueio de agenda</span>
        </div>

        <span>
          Clique em um horário vazio para criar um agendamento.
        </span>
      </div>
    </section>
  );
}