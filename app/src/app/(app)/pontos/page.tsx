"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";

type Movimento = {
  id: string;
  tipo: string;
  quantidade: number;
  origem: string;
  motivo: string | null;
  criado_em: string;
};

type PontosInfo = {
  ok: boolean;
  erro?: string;
  saldo: number;
  valor_em_reais: number;
  nome_moeda: string;
  movimentos: Movimento[];
  total_movimentos: number;
};

function formatarPreco(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function formatarData(d: string) {
  return new Date(d).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function labelOrigem(o: string) {
  if (o === "resgate") return "Resgate de cupom";
  if (o === "mensalidade") return "Pagamento mensalidade";
  if (o === "expiracao") return "Expiração por inatividade";
  if (o === "admin") return "Ajuste administrativo";
  return o;
}

function corTipo(tipo: string) {
  if (tipo === "credito") return "text-green-600";
  if (tipo === "debito") return "text-red-600";
  if (tipo === "expiracao") return "text-amber-600";
  return "text-blue-600";
}

function sinalTipo(tipo: string, qtd: number) {
  if (tipo === "credito" || qtd > 0) return "+";
  return "";
}

export default function PontosPage() {
  const [info, setInfo] = useState<PontosInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [pagina, setPagina] = useState(0);
  const limite = 20;
  const supabase = createClient();

  async function carregar(offset: number) {
    setLoading(true);
    const { data } = await supabase.rpc("meus_pontos", { p_limite: limite, p_offset: offset });
    if (data) setInfo(data as unknown as PontosInfo);
    setLoading(false);
  }

  useEffect(() => { carregar(pagina * limite); }, [pagina]);

  if (loading && !info) {
    return (
      <div className="flex justify-center py-10">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!info?.ok) {
    return <div className="text-center py-10 text-gray-500">{info?.erro || "Erro ao carregar"}</div>;
  }

  const totalPaginas = Math.ceil(info.total_movimentos / limite);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-gray-900">Meus pontos</h1>
        <Link href="/premium" className="text-sm text-green-600 font-medium hover:underline">
          ← Premium
        </Link>
      </div>

      <div className="bg-white rounded-xl border p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">Saldo</p>
            <p className="text-3xl font-bold text-green-700">{info.saldo} {info.nome_moeda}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-500">Valor</p>
            <p className="text-lg font-bold text-gray-900">R$ {formatarPreco(info.valor_em_reais)}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border divide-y">
        <div className="p-4">
          <h2 className="font-semibold text-gray-900 text-sm">Extrato</h2>
        </div>

        {info.movimentos.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-500">
            Nenhum movimento ainda. Resgate cupons para ganhar pontos.
          </div>
        ) : (
          info.movimentos.map((m) => (
            <div key={m.id} className="p-4 flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {labelOrigem(m.origem)}
                </p>
                {m.motivo && (
                  <p className="text-xs text-gray-500 truncate">{m.motivo}</p>
                )}
                <p className="text-xs text-gray-400">{formatarData(m.criado_em)}</p>
              </div>
              <span className={`text-sm font-bold ${corTipo(m.tipo)} ml-4 whitespace-nowrap`}>
                {sinalTipo(m.tipo, m.quantidade)}{m.quantidade}
              </span>
            </div>
          ))
        )}
      </div>

      {totalPaginas > 1 && (
        <div className="flex justify-center gap-2">
          <button
            onClick={() => setPagina((p) => Math.max(0, p - 1))}
            disabled={pagina === 0}
            className="px-3 py-1 text-sm border rounded-lg disabled:opacity-30"
          >
            Anterior
          </button>
          <span className="px-3 py-1 text-sm text-gray-500">
            {pagina + 1} de {totalPaginas}
          </span>
          <button
            onClick={() => setPagina((p) => Math.min(totalPaginas - 1, p + 1))}
            disabled={pagina >= totalPaginas - 1}
            className="px-3 py-1 text-sm border rounded-lg disabled:opacity-30"
          >
            Próxima
          </button>
        </div>
      )}
    </div>
  );
}
