"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";

type Estabelecimento = { id: string; nome: string };

type Dashboard = {
  ok: boolean;
  erro?: string;
  total_cupons_emitidos: number;
  cupons_ativos: number;
  total_resgates: number;
  valor_total_vendas: number;
  valor_total_descontos: number;
  nota_media: number;
  total_avaliacoes: number;
  clientes_novos: number;
  resgates_por_mes: { mes: string; total: number; valor: number }[];
};

function formatarPreco(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function formatarMes(mes: string) {
  const [ano, m] = mes.split("-");
  const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${meses[parseInt(m) - 1]}/${ano}`;
}

export default function PainelPage() {
  const [estabelecimentos, setEstabelecimentos] = useState<Estabelecimento[]>([]);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      supabase
        .from("anunciante")
        .select("id, nome")
        .eq("auth_user_id", data.user.id)
        .eq("ativo", true)
        .order("nome")
        .then(({ data: lista }) => {
          if (lista && lista.length > 0) {
            setEstabelecimentos(lista);
            setSelecionado(lista[0].id);
          } else {
            setLoading(false);
          }
        });
    });
  }, []);

  useEffect(() => {
    if (!selecionado) return;
    setLoading(true);
    supabase.rpc("dashboard_anunciante", { p_anunciante_id: selecionado }).then(({ data }) => {
      if (data) setDados(data as unknown as Dashboard);
      setLoading(false);
    });
  }, [selecionado]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (estabelecimentos.length === 0) {
    return (
      <div className="space-y-4 text-center py-10">
        <p className="text-gray-500">Você ainda não tem um estabelecimento cadastrado.</p>
        <Link
          href="/anunciar/cadastro"
          className="inline-block px-6 py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition"
        >
          Cadastrar meu negócio
        </Link>
      </div>
    );
  }

  const cards = dados ? [
    { label: "Cupons emitidos", valor: dados.total_cupons_emitidos.toString(), icon: "📱" },
    { label: "Cupons ativos", valor: dados.cupons_ativos.toString(), icon: "⏳" },
    { label: "Resgates", valor: dados.total_resgates.toString(), icon: "✅" },
    { label: "Clientes novos", valor: dados.clientes_novos.toString(), icon: "👤" },
  ] : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-gray-900">Painel do anunciante</h1>
        <Link
          href={`/painel/produtos${selecionado ? `?id=${selecionado}` : ""}`}
          className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition"
        >
          Meus produtos
        </Link>
      </div>

      {/* Seletor de estabelecimento */}
      {estabelecimentos.length > 1 && (
        <select
          value={selecionado || ""}
          onChange={(e) => setSelecionado(e.target.value)}
          className="w-full border rounded-xl p-3 text-sm text-gray-900 bg-white font-medium focus:ring-2 focus:ring-green-500 focus:border-transparent"
        >
          {estabelecimentos.map((e) => (
            <option key={e.id} value={e.id}>{e.nome}</option>
          ))}
        </select>
      )}

      {dados && (
        <>
          {/* Cards de métricas */}
          <div className="grid grid-cols-2 gap-3">
            {cards.map((c) => (
              <div key={c.label} className="bg-white rounded-xl border p-4 space-y-1">
                <div className="flex items-center gap-2">
                  <span>{c.icon}</span>
                  <span className="text-xs text-gray-500">{c.label}</span>
                </div>
                <p className="text-2xl font-bold text-gray-900">{c.valor}</p>
              </div>
            ))}
          </div>

          {/* Financeiro */}
          <div className="bg-white rounded-xl border p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Resumo financeiro</h2>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Vendas com cupom</span>
                <span className="font-medium text-gray-900">R$ {formatarPreco(dados.valor_total_vendas)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Descontos concedidos</span>
                <span className="text-red-500 font-medium">- R$ {formatarPreco(dados.valor_total_descontos)}</span>
              </div>
              <div className="border-t pt-3 flex justify-between">
                <span className="font-semibold text-gray-900">Receita líquida</span>
                <span className="text-lg font-bold text-green-700">
                  R$ {formatarPreco(dados.valor_total_vendas - dados.valor_total_descontos)}
                </span>
              </div>
            </div>
          </div>

          {/* Avaliação */}
          <div className="bg-white rounded-xl border p-5 space-y-2">
            <h2 className="font-semibold text-gray-900">Avaliação</h2>
            <div className="flex items-center gap-3">
              <span className="text-3xl font-bold text-gray-900">{dados.nota_media || "—"}</span>
              <div>
                <span className="text-lg">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i} className={i <= Math.round(dados.nota_media) ? "text-yellow-500" : "text-gray-300"}>★</span>
                  ))}
                </span>
                <p className="text-sm text-gray-500">{dados.total_avaliacoes} avaliações</p>
              </div>
            </div>
          </div>

          {/* Histórico por mês */}
          {dados.resgates_por_mes.length > 0 && (
            <div className="bg-white rounded-xl border p-5 space-y-3">
              <h2 className="font-semibold text-gray-900">Resgates por mês</h2>
              <div className="space-y-2">
                {dados.resgates_por_mes.map((m) => (
                  <div key={m.mes} className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">{formatarMes(m.mes)}</span>
                    <div className="flex items-center gap-4">
                      <span className="text-gray-500">{m.total} resgates</span>
                      <span className="font-medium text-gray-900">R$ {formatarPreco(m.valor)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
