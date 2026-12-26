"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";

type ClienteAdmin = {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
  criado_em: string;
  comunidade: string | null;
  cupons_emitidos: number;
  cupons_resgatados: number;
  ultima_atividade: string;
  ativo: boolean;
};

type SortKey = "nome" | "criado_em" | "cupons_emitidos" | "cupons_resgatados" | "ultima_atividade";

export default function AdminClientesPage() {
  const [clientes, setClientes] = useState<ClienteAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("criado_em");
  const [sortAsc, setSortAsc] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);
  const supabase = createClient();

  const carregar = useCallback(() => {
    setLoading(true);
    supabase.rpc("admin_clientes", { p_excluir_teste: false }).then(({ data }) => {
      if (data) setClientes(data);
      setLoading(false);
    });
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  async function toggleAtivo(id: string, ativoAtual: boolean) {
    setToggling(id);
    const { error } = await supabase.rpc("admin_toggle_cliente", {
      p_cliente_id: id,
      p_ativo: !ativoAtual,
    });
    if (!error) {
      setClientes((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ativo: !ativoAtual } : c))
      );
    }
    setToggling(null);
  }

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === "nome");
    }
  }

  const filtrados = useMemo(() => {
    let lista = clientes;
    if (busca.trim()) {
      const termo = busca.trim().toLowerCase();
      lista = lista.filter(
        (c) =>
          c.nome.toLowerCase().includes(termo) ||
          (c.email && c.email.toLowerCase().includes(termo)) ||
          c.telefone.includes(termo)
      );
    }
    return [...lista].sort((a, b) => {
      const va = a[sortKey] ?? "";
      const vb = b[sortKey] ?? "";
      if (typeof va === "string" && typeof vb === "string") {
        return sortAsc ? va.localeCompare(vb, "pt-BR") : vb.localeCompare(va, "pt-BR");
      }
      return sortAsc ? (va as number) - (vb as number) : (vb as number) - (va as number);
    });
  }, [clientes, busca, sortKey, sortAsc]);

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

  function formatarData(iso: string) {
    return new Date(iso).toLocaleDateString("pt-BR");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-lg font-bold text-gray-900">
          Clientes {!loading && <span className="text-gray-400 font-normal">({clientes.length})</span>}
        </h1>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/admin" className="text-green-600 hover:underline font-medium">
            ← Painel
          </Link>
          <Link href="/admin/anunciantes" className="text-green-600 hover:underline font-medium">
            Anunciantes
          </Link>
          <Link href="/admin/financeiro" className="text-green-600 hover:underline font-medium">
            Financeiro
          </Link>
          <Link href="/admin/destaques" className="text-green-600 hover:underline font-medium">
            Destaques
          </Link>
        </div>
      </div>

      <input
        type="text"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por nome, email ou telefone..."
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
                <th className="py-2 pr-3 text-right"><SortHeader label="Cupons" field="cupons_emitidos" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Resgates" field="cupons_resgatados" /></th>
                <th className="py-2 pr-3 text-right"><SortHeader label="Cadastro" field="criado_em" /></th>
                <th className="py-2 text-center text-xs font-medium uppercase tracking-wide text-gray-500">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((c) => (
                <tr key={c.id} className={`border-b last:border-0 ${!c.ativo ? "opacity-50" : ""}`}>
                  <td className="py-2.5 pr-3 font-medium text-gray-900 whitespace-nowrap">{c.nome}</td>
                  <td className="py-2.5 pr-3 text-gray-600 text-xs">
                    <div>{c.telefone}</div>
                    {c.email && <div className="text-gray-400">{c.email}</div>}
                  </td>
                  <td className="py-2.5 pr-3 text-right text-gray-900">{c.cupons_emitidos}</td>
                  <td className="py-2.5 pr-3 text-right text-green-600">{c.cupons_resgatados}</td>
                  <td className="py-2.5 pr-3 text-right text-gray-600 whitespace-nowrap">{formatarData(c.criado_em)}</td>
                  <td className="py-2.5 text-center">
                    <button
                      onClick={() => toggleAtivo(c.id, c.ativo)}
                      disabled={toggling === c.id}
                      className={`text-xs px-2 py-1 rounded-full font-medium transition-colors ${
                        c.ativo
                          ? "bg-green-100 text-green-700 hover:bg-red-100 hover:text-red-700"
                          : "bg-gray-100 text-gray-500 hover:bg-green-100 hover:text-green-700"
                      }`}
                    >
                      {toggling === c.id ? "..." : c.ativo ? "Ativo" : "Inativo"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtrados.length === 0 && (
            <p className="text-center text-gray-500 text-sm py-8">Nenhum cliente encontrado</p>
          )}
        </div>
      )}
    </div>
  );
}
