"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from "recharts";

type PorCategoria = { categoria: string; receita: number; resgates: number };
type PorFaixa = { faixa: number; faixa_label: string; receita: number; resgates: number };
type SaindoTeste = {
  id: string;
  nome: string;
  categoria: string;
  dias_restantes: number;
  receita_simulada_ultimo_mes: number;
};
type EvolucaoMensal = {
  mes: string;
  receita_simulada: number;
  receita_real: number;
  leads: number;
  recorrentes: number;
};

type Financeiro = {
  por_categoria: PorCategoria[];
  por_faixa: PorFaixa[];
  saindo_teste: SaindoTeste[];
  evolucao_mensal: EvolucaoMensal[];
};

function formatarValor(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function mesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function labelMes(mes: string) {
  const [ano, m] = mes.split("-");
  const nomes = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${nomes[parseInt(m) - 1]}/${ano.slice(2)}`;
}

export default function AdminFinanceiroPage() {
  const [mes, setMes] = useState(mesAtual());
  const [excluirTeste, setExcluirTeste] = useState(true);
  const [dados, setDados] = useState<Financeiro | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    setLoading(true);
    supabase
      .rpc("admin_financeiro", { p_mes: mes, p_excluir_teste: excluirTeste })
      .then(({ data }) => {
        if (data) setDados(data);
        setLoading(false);
      });
  }, [mes, excluirTeste]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-lg font-bold text-gray-900">Financeiro</h1>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/admin" className="text-green-600 hover:underline font-medium">
            ← Painel
          </Link>
          <Link href="/admin/anunciantes" className="text-green-600 hover:underline font-medium">
            Anunciantes
          </Link>
          <Link href="/admin/clientes" className="text-green-600 hover:underline font-medium">
            Clientes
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
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
        </div>
      ) : dados ? (
        <>
          {/* Receita por categoria */}
          <div className="bg-white rounded-xl border p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Receita por categoria</h2>
            {dados.por_categoria.length > 0 ? (
              <>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dados.por_categoria} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" tick={{ fontSize: 12 }} />
                      <YAxis type="category" dataKey="categoria" tick={{ fontSize: 11 }} width={120} />
                      <Tooltip formatter={(v) => `R$ ${formatarValor(Number(v))}`} />
                      <Bar dataKey="receita" fill="#15803d" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {dados.por_categoria.map((c) => (
                    <div key={c.categoria} className="flex justify-between text-sm">
                      <span className="text-gray-700">{c.categoria} ({c.resgates} resgates)</span>
                      <span className="font-medium text-gray-900">R$ {formatarValor(c.receita)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-gray-500">Sem dados no período</p>
            )}
          </div>

          {/* Receita por faixa */}
          <div className="bg-white rounded-xl border p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Receita por faixa de cobrança</h2>
            {dados.por_faixa.length > 0 ? (
              <div className="space-y-2">
                {dados.por_faixa.map((f) => (
                  <div key={f.faixa} className="flex justify-between items-center text-sm">
                    <div>
                      <span className="text-gray-700">{f.faixa_label}</span>
                      <span className="text-gray-400 ml-2">({f.resgates} resgates)</span>
                    </div>
                    <span className="font-medium text-gray-900">R$ {formatarValor(f.receita)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">Sem dados no período</p>
            )}
          </div>

          {/* Saindo do teste */}
          <div className="bg-white rounded-xl border p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Saindo do teste nos próximos 30 dias</h2>
            {dados.saindo_teste.length > 0 ? (
              <div className="space-y-3">
                {dados.saindo_teste.map((s) => (
                  <div key={s.id} className="flex justify-between items-center text-sm border-b pb-2 last:border-0">
                    <div>
                      <p className="font-medium text-gray-900">{s.nome}</p>
                      <p className="text-xs text-gray-500">{s.categoria}</p>
                    </div>
                    <div className="text-right">
                      <p className={`font-medium ${s.dias_restantes <= 7 ? "text-red-600" : "text-amber-600"}`}>
                        {s.dias_restantes} dias
                      </p>
                      <p className="text-xs text-gray-500">
                        Receita sim.: R$ {formatarValor(s.receita_simulada_ultimo_mes)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">Nenhum anunciante saindo do teste neste período</p>
            )}
          </div>

          {/* Evolução leads/recorrentes */}
          {dados.evolucao_mensal.length > 0 && (
            <div className="bg-white rounded-xl border p-5 space-y-4">
              <h2 className="font-semibold text-gray-900">Evolução mensal: leads vs recorrentes</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dados.evolucao_mensal.map((e) => ({ ...e, label: labelMes(e.mes) }))}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="leads" name="Leads" stroke="#9333ea" strokeWidth={2} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="recorrentes" name="Recorrentes" stroke="#4f46e5" strokeWidth={2} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      ) : (
        <p className="text-red-600 text-sm">Erro ao carregar dados.</p>
      )}
    </div>
  );
}
