"use client";

import { useState } from "react";

type Periodo = "1m" | "3m" | "6m" | "1a";

function mesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function calcularMesInicio(mesFim: string, periodo: Periodo): string {
  const [ano, mes] = mesFim.split("-").map(Number);
  const offsets: Record<Periodo, number> = { "1m": 0, "3m": 2, "6m": 5, "1a": 11 };
  const d = new Date(ano, mes - 1 - offsets[periodo], 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function usePeriodo() {
  const [mesFim, setMesFim] = useState(mesAtual());
  const [periodo, setPeriodo] = useState<Periodo>("1m");
  const [excluirTeste, setExcluirTeste] = useState(true);

  const mesInicio = calcularMesInicio(mesFim, periodo);

  return { mesInicio, mesFim, setMesFim, periodo, setPeriodo, excluirTeste, setExcluirTeste };
}

export function PeriodoSelector({
  mesFim,
  setMesFim,
  periodo,
  setPeriodo,
  excluirTeste,
  setExcluirTeste,
  mostrarTeste = true,
}: {
  mesFim: string;
  setMesFim: (v: string) => void;
  periodo: Periodo;
  setPeriodo: (v: Periodo) => void;
  excluirTeste: boolean;
  setExcluirTeste: (v: boolean) => void;
  mostrarTeste?: boolean;
}) {
  const opcoes: { valor: Periodo; label: string }[] = [
    { valor: "1m", label: "1 mês" },
    { valor: "3m", label: "3 meses" },
    { valor: "6m", label: "6 meses" },
    { valor: "1a", label: "1 ano" },
  ];

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <div className="flex rounded-lg border overflow-hidden">
        {opcoes.map((o) => (
          <button
            key={o.valor}
            onClick={() => setPeriodo(o.valor)}
            className={`px-3 py-1.5 text-sm font-medium transition-colors ${
              periodo === o.valor
                ? "bg-green-600 text-white"
                : "bg-white text-gray-600 hover:bg-gray-50"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <input
        type="month"
        value={mesFim}
        onChange={(e) => setMesFim(e.target.value)}
        className="border rounded-lg px-3 py-1.5 text-sm text-gray-900"
      />
      {mostrarTeste && (
        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={excluirTeste}
            onChange={(e) => setExcluirTeste(e.target.checked)}
            className="rounded text-green-600"
          />
          Excluir teste
        </label>
      )}
    </div>
  );
}
