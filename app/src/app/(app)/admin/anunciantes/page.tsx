"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { usePeriodo, PeriodoSelector } from "../periodo-selector";

type AnuncianteAdmin = {
  id: string;
  nome: string;
  categoria: string;
  email: string | null;
  telefone: string | null;
  nota_media: number;
  plano: string;
  de_teste: boolean;
  ativo: boolean;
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

export default function AdminAnunciantesPage() {
  const p = usePeriodo();
  const [anunciantes, setAnunciantes] = useState<AnuncianteAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("nome");
  const [sortAsc, setSortAsc] = useState(true);
  const [toggling, setToggling] = useState<string | null>(null);
  const supabase = createClient();

  const carregar = useCallback(() => {
    setLoading(true);
    supabase
      .rpc("admin_anunciantes", { p_mes_inicio: p.mesInicio, p_mes_fim: p.mesFim, p_excluir_teste: p.excluirTeste })
      .then(({ data }) => {
        if (data) setAnunciantes(data);
        setLoading(false);
      });
  }, [p.mesInicio, p.mesFim, p.excluirTeste]);

  useEffect(() => { carregar(); }, [carregar]);

  async function toggleAtivo(id: string, ativoAtual: boolean) {
    setToggling(id);
    const { error } = await supabase.rpc("admin_toggle_anunciante", {
      p_anunciante_id: id,
      p_ativo: !ativoAtual,
    });
    if (!error) {
      setAnunciantes((prev) =>
        prev.map((a) => (a.id === id ? { ...a, ativo: !ativoAtual } : a))
      );
    }
    setToggling(null);
  }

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
      lista = lista.filter((a) =>
        a.nome.toLowerCase().includes(termo) ||
        (a.email && a.email.toLowerCase().includes(termo))
      );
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
          <Link href="/admin/destaques" className="text-green-600 hover:underline font-medium">
            Destaques
          </Link>
        </div>
      </div>

      <PeriodoSelector {...p} />

      <input
        type="text"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por nome ou email..."
        className="w-full border rounded-lg px-3 py-2 text-sm text-gray-900"
      />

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
                <th className="py-2 pr-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Contato</th>
                <th className="py-2 pr-3 text-left"><SortHeader label="Categoria" field="categoria" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Resg." field="resgates" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Receita" field="receita" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Nota" field="nota_media" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Teste" field="dias_restantes_teste" /></th>
                <th className="py-2 text-center text-xs font-medium uppercase tracking-wide text-gray-500">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((a) => (
                <tr
                  key={a.id}
                  className={`border-b last:border-0 ${a.zero_resgates ? "bg-red-50" : ""} ${!a.ativo ? "opacity-50" : ""}`}
                >
                  <td className="py-2.5 pr-3 font-medium text-gray-900">
                    <div className="whitespace-nowrap">
                      {a.nome}
                      {a.de_teste && <span className="ml-1 text-xs text-gray-400">(teste)</span>}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-gray-600 text-xs">
                    {a.telefone && <div>{a.telefone}</div>}
                    {a.email && <div className="text-gray-400">{a.email}</div>}
                  </td>
                  <td className="py-2.5 pr-3 text-gray-600 whitespace-nowrap">{a.categoria}</td>
                  <td className="py-2.5 pr-3 text-right text-gray-900">{a.resgates}</td>
                  <td className="py-2.5 pr-3 text-right text-gray-900 whitespace-nowrap">
                    R$ {formatarValor(a.receita)}
                  </td>
                  <td className="py-2.5 pr-3 text-right text-gray-900">
                    {a.nota_media > 0 ? a.nota_media.toFixed(1) : "—"}
                  </td>
                  <td className="py-2.5 pr-3 text-right text-gray-600 whitespace-nowrap">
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
                  <td className="py-2.5 text-center">
                    <button
                      onClick={() => toggleAtivo(a.id, a.ativo)}
                      disabled={toggling === a.id}
                      className={`text-xs px-2 py-1 rounded-full font-medium transition-colors ${
                        a.ativo
                          ? "bg-green-100 text-green-700 hover:bg-red-100 hover:text-red-700"
                          : "bg-gray-100 text-gray-500 hover:bg-green-100 hover:text-green-700"
                      }`}
                    >
                      {toggling === a.id ? "..." : a.ativo ? "Ativo" : "Inativo"}
                    </button>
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
        Linhas em vermelho: zero resgates no período. Clique no status para ativar/desativar.
      </p>
    </div>
  );
}
