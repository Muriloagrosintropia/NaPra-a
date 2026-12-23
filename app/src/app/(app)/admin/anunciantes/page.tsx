"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";

type AnuncianteAdmin = {
  id: string;
  nome: string;
  categoria: string;
  nota_media: number;
  plano: string;
  de_teste: boolean;
  dias_restantes_teste: number | null;
  resgates: number;
  leads: number;
  recorrentes: number;
  receita: number;
  zero_resgates: boolean;
};

type SortKey = "nome" | "categoria" | "resgates" | "leads" | "recorrentes" | "receita" | "nota_media" | "dias_restantes_teste";

function formatarValor(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function mesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function AdminAnunciantesPage() {
  const [mes, setMes] = useState(mesAtual());
  const [excluirTeste, setExcluirTeste] = useState(true);
  const [anunciantes, setAnunciantes] = useState<AnuncianteAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("nome");
  const [sortAsc, setSortAsc] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    setLoading(true);
    supabase
      .rpc("admin_anunciantes", { p_mes: mes, p_excluir_teste: excluirTeste })
      .then(({ data }) => {
        if (data) setAnunciantes(data);
        setLoading(false);
      });
  }, [mes, excluirTeste]);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === "nome" || key === "categoria");
    }
  }

  const filtrados = useMemo(() => {
    let lista = anunciantes;
    if (busca.trim()) {
      const termo = busca.trim().toLowerCase();
      lista = lista.filter((a) => a.nome.toLowerCase().includes(termo));
    }
    lista = [...lista].sort((a, b) => {
      const va = a[sortKey] ?? -1;
      const vb = b[sortKey] ?? -1;
      if (typeof va === "string" && typeof vb === "string") {
        return sortAsc ? va.localeCompare(vb, "pt-BR") : vb.localeCompare(va, "pt-BR");
      }
      return sortAsc ? (va as number) - (vb as number) : (vb as number) - (va as number);
    });
    return lista;
  }, [anunciantes, busca, sortKey, sortAsc]);

  function SortHeader({ label, field }: { label: string; field: SortKey }) {
    return (
      <button
        onClick={() => handleSort(field)}
        className={`text-left text-xs font-medium uppercase tracking-wide whitespace-nowrap ${
          sortKey === field ? "text-green-700" : "text-gray-500"
        }`}
      >
        {label} {sortKey === field ? (sortAsc ? "↑" : "↓") : ""}
      </button>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-lg font-bold text-gray-900">Anunciantes</h1>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/admin" className="text-green-600 hover:underline font-medium">
            ← Painel
          </Link>
          <Link href="/admin/clientes" className="text-green-600 hover:underline font-medium">
            Clientes
          </Link>
          <Link href="/admin/financeiro" className="text-green-600 hover:underline font-medium">
            Financeiro
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <input
          type="month"
          value={mes}
          onChange={(e) => setMes(e.target.value)}
          className="border rounded-lg px-3 py-2 text-sm text-gray-900"
        />
        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={excluirTeste}
            onChange={(e) => setExcluirTeste(e.target.checked)}
            className="rounded text-green-600"
          />
          Excluir teste
        </label>
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome..."
          className="border rounded-lg px-3 py-2 text-sm text-gray-900 flex-1 min-w-[150px]"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-2 pr-3 text-left"><SortHeader label="Nome" field="nome" /></th>
                <th className="py-2 pr-3 text-left"><SortHeader label="Categoria" field="categoria" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Resg." field="resgates" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Leads" field="leads" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Recorr." field="recorrentes" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Receita" field="receita" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Nota" field="nota_media" /></th>
                <th className="py-2 text-right"><SortHeader label="Teste" field="dias_restantes_teste" /></th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((a) => (
                <tr
                  key={a.id}
                  className={`border-b last:border-0 ${a.zero_resgates ? "bg-red-50" : ""}`}
                >
                  <td className="py-2.5 pr-3 font-medium text-gray-900 whitespace-nowrap">
                    {a.nome}
                    {a.de_teste && <span className="ml-1 text-xs text-gray-400">(teste)</span>}
                  </td>
                  <td className="py-2.5 pr-3 text-gray-600 whitespace-nowrap">{a.categoria}</td>
                  <td className="py-2.5 pr-3 text-right text-gray-900">{a.resgates}</td>
                  <td className="py-2.5 pr-3 text-right text-purple-600">{a.leads}</td>
                  <td className="py-2.5 pr-3 text-right text-indigo-600">{a.recorrentes}</td>
                  <td className="py-2.5 pr-3 text-right text-gray-900 whitespace-nowrap">
                    R$ {formatarValor(a.receita)}
                  </td>
                  <td className="py-2.5 pr-3 text-right text-gray-900">
                    {a.nota_media > 0 ? a.nota_media.toFixed(1) : "—"}
                  </td>
                  <td className="py-2.5 text-right text-gray-600 whitespace-nowrap">
                    {a.dias_restantes_teste !== null ? (
                      <span className={a.dias_restantes_teste <= 15 ? "text-red-600 font-medium" : ""}>
                        {a.dias_restantes_teste}d
                      </span>
                    ) : (
                      a.plano === "ativo" ? (
                        <span className="text-green-600">Ativo</span>
                      ) : "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtrados.length === 0 && (
            <p className="text-center text-gray-500 text-sm py-8">Nenhum anunciante encontrado</p>
          )}
        </div>
      )}

      <p className="text-xs text-gray-400">
        Linhas em vermelho: zero resgates no mês (risco de saída)
      </p>
    </div>
  );
}
