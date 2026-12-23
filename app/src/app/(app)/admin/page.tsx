"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { usePeriodo, PeriodoSelector } from "./periodo-selector";

type Resumo = {
  receita_simulada: number;
  receita_real: number;
  cupons_emitidos: number;
  cupons_resgatados: number;
  cupons_expirados: number;
  taxa_resgate: number;
  anunciantes_ativos: number;
  clientes_total: number;
  clientes_resgataram: number;
  leads: number;
  recorrentes: number;
  valor_movimentado: number;
};

type ReceitaMensal = {
  mes: string;
  receita_simulada: number;
  receita_real: number;
  leads: number;
  recorrentes: number;
};

function formatarValor(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function labelMes(mes: string) {
  const [ano, m] = mes.split("-");
  const nomes = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${nomes[parseInt(m) - 1]}/${ano.slice(2)}`;
}

export default function AdminPage() {
  const p = usePeriodo();
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [historico, setHistorico] = useState<ReceitaMensal[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    setLoading(true);
    Promise.all([
      supabase.rpc("admin_resumo", { p_mes_inicio: p.mesInicio, p_mes_fim: p.mesFim, p_excluir_teste: p.excluirTeste }),
      supabase.rpc("admin_receita_mensal", { p_excluir_teste: p.excluirTeste }),
    ]).then(([resumoRes, histRes]) => {
      if (resumoRes.data) setResumo(resumoRes.data);
      if (histRes.data) setHistorico(histRes.data);
      setLoading(false);
    });
  }, [p.mesInicio, p.mesFim, p.excluirTeste]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-lg font-bold text-gray-900">Painel administrativo</h1>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/admin/anunciantes" className="text-green-600 hover:underline font-medium">
            Anunciantes
          </Link>
          <Link href="/admin/clientes" className="text-green-600 hover:underline font-medium">
            Clientes
          </Link>
          <Link href="/admin/financeiro" className="text-green-600 hover:underline font-medium">
            Financeiro
          </Link>
        </div>
      </div>

      <PeriodoSelector {...p} />

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
        </div>
      ) : resumo ? (
        <>
          {/* Receita */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500 uppercase tracking-wide">Receita simulada</p>
              <p className="text-xl font-bold text-amber-600">R$ {formatarValor(resumo.receita_simulada)}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500 uppercase tracking-wide">Receita real</p>
              <p className="text-xl font-bold text-green-700">R$ {formatarValor(resumo.receita_real)}</p>
            </div>
          </div>

          {/* Métricas */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Anunciantes ativos</p>
              <p className="text-2xl font-bold text-gray-900">{resumo.anunciantes_ativos}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Clientes total</p>
              <p className="text-2xl font-bold text-gray-900">{resumo.clientes_total}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Resgataram no período</p>
              <p className="text-2xl font-bold text-gray-900">{resumo.clientes_resgataram}</p>
            </div>
          </div>

          {/* Funil */}
          <div className="bg-white rounded-xl border p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Funil do período</h2>
            <div className="grid grid-cols-4 gap-3 text-center">
              <div>
                <p className="text-2xl font-bold text-blue-600">{resumo.cupons_emitidos}</p>
                <p className="text-xs text-gray-500">Emitidos</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-green-600">{resumo.cupons_resgatados}</p>
                <p className="text-xs text-gray-500">Resgatados</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-red-500">{resumo.cupons_expirados}</p>
                <p className="text-xs text-gray-500">Expirados</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{resumo.taxa_resgate}%</p>
                <p className="text-xs text-gray-500">Taxa resgate</p>
              </div>
            </div>
          </div>

          {/* Leads vs Recorrentes */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Leads (novos)</p>
              <p className="text-2xl font-bold text-purple-600">{resumo.leads}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Recorrentes</p>
              <p className="text-2xl font-bold text-indigo-600">{resumo.recorrentes}</p>
            </div>
          </div>

          {/* Valor movimentado */}
          <div className="bg-white rounded-xl border p-4 space-y-1">
            <p className="text-xs text-gray-500 uppercase tracking-wide">Valor movimentado (com desconto)</p>
            <p className="text-2xl font-bold text-gray-900">R$ {formatarValor(resumo.valor_movimentado)}</p>
          </div>

          {/* Gráfico de receita */}
          {historico.length > 0 && (
            <div className="bg-white rounded-xl border p-5 space-y-4">
              <h2 className="font-semibold text-gray-900">Receita mês a mês</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={historico.map((h) => ({ ...h, label: labelMes(h.mes) }))}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip
                      formatter={(v) => `R$ ${formatarValor(Number(v))}`}
                      labelFormatter={(l) => `Mês: ${l}`}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="receita_simulada"
                      name="Simulada"
                      stroke="#d97706"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="receita_real"
                      name="Real"
                      stroke="#15803d"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="text-red-600 text-sm">Erro ao carregar dados. Verifique se você está cadastrado como administrador.</p>
      )}
    </div>
  );
}
