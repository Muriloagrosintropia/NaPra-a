"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";

type DestaqueAtivo = {
  id: string;
  anunciante_id: string;
  nome: string;
  origem: string;
  valor: number;
  inicio: string;
  fim: string;
  dias_restantes: number;
};

type PendenteDest = {
  id: string;
  anunciante_id: string;
  nome: string;
  valor: number;
  solicitado_em: string;
  reserva_ate: string;
};

type Historico = {
  id: string;
  anunciante_id: string;
  nome: string;
  origem: string;
  valor: number;
  status: string;
  solicitado_em: string;
  inicio: string | null;
  fim: string | null;
};

type AdminDestaques = {
  vagas_total: number;
  vagas_ocupadas: number;
  ativos: DestaqueAtivo[];
  pendentes: PendenteDest[];
  receita_mes: number;
  historico: Historico[];
};

type AnuncianteOpt = { id: string; nome: string };

function formatarPreco(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

export default function AdminDestaquesPage() {
  const [dados, setDados] = useState<AdminDestaques | null>(null);
  const [anunciantes, setAnunciantes] = useState<AnuncianteOpt[]>([]);
  const [cortesiaId, setCortesiaId] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const supabase = createClient();

  async function carregar() {
    const { data } = await supabase.rpc("admin_destaques");
    if (data) setDados(data as unknown as AdminDestaques);
    setLoading(false);
  }

  useEffect(() => {
    carregar();
    supabase
      .from("anunciante")
      .select("id, nome")
      .eq("ativo", true)
      .order("nome")
      .then(({ data }) => {
        if (data) setAnunciantes(data);
      });
  }, []);

  async function confirmarPagamento(destaqueId: string) {
    setActionLoading(true);
    const { data } = await supabase.rpc("admin_confirmar_destaque", { p_destaque_id: destaqueId });
    const res = data as { ok: boolean; erro?: string; mensagem?: string } | null;
    alert(res?.ok ? res.mensagem : res?.erro || "Erro");
    await carregar();
    setActionLoading(false);
  }

  async function concederCortesia() {
    if (!cortesiaId) return;
    setActionLoading(true);
    const { data } = await supabase.rpc("admin_conceder_cortesia", { p_anunciante_id: cortesiaId });
    const res = data as { ok: boolean; erro?: string; mensagem?: string } | null;
    alert(res?.ok ? res.mensagem : res?.erro || "Erro");
    setCortesiaId("");
    await carregar();
    setActionLoading(false);
  }

  if (loading || !dados) {
    return (
      <div className="flex justify-center py-10">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-lg font-bold text-gray-900">Destaques no carrossel</h1>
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
        </div>
      </div>

      {/* Resumo de vagas */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-xs text-gray-500">Total de vagas</p>
          <p className="text-2xl font-bold text-gray-900">{dados.vagas_total}</p>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-xs text-gray-500">Ocupadas</p>
          <p className="text-2xl font-bold text-amber-600">{dados.vagas_ocupadas}</p>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-xs text-gray-500">Receita do mês</p>
          <p className="text-2xl font-bold text-green-600">R$ {formatarPreco(dados.receita_mes)}</p>
        </div>
      </div>

      {/* Ativos */}
      <div className="bg-white rounded-xl border p-5 space-y-3">
        <h2 className="font-semibold text-gray-900">Destaques ativos ({dados.ativos.length}/{dados.vagas_total})</h2>
        {dados.ativos.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum destaque ativo</p>
        ) : (
          <div className="space-y-2">
            {dados.ativos.map((d) => (
              <div key={d.id} className="flex items-center justify-between text-sm border-b last:border-0 pb-2">
                <div>
                  <span className="font-medium text-gray-900">{d.nome}</span>
                  <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                    d.origem === "pago" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"
                  }`}>
                    {d.origem === "pago" ? "Pago" : "Cortesia"}
                  </span>
                </div>
                <div className="text-right">
                  <span className={`text-xs ${d.dias_restantes <= 5 ? "text-red-600 font-medium" : "text-gray-500"}`}>
                    {d.dias_restantes} dias restantes
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pendentes */}
      {dados.pendentes.length > 0 && (
        <div className="bg-white rounded-xl border p-5 space-y-3">
          <h2 className="font-semibold text-gray-900">Solicitações pendentes</h2>
          <div className="space-y-3">
            {dados.pendentes.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm border-b last:border-0 pb-2">
                <div>
                  <span className="font-medium text-gray-900">{p.nome}</span>
                  <span className="text-gray-500 ml-2">R$ {formatarPreco(p.valor)}</span>
                  <span className="text-xs text-gray-400 ml-2">
                    Reserva até {new Date(p.reserva_ate).toLocaleDateString("pt-BR")}
                  </span>
                </div>
                <button
                  onClick={() => confirmarPagamento(p.id)}
                  disabled={actionLoading}
                  className="px-3 py-1.5 bg-green-600 text-white text-xs font-medium rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  Confirmar pagamento
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Conceder cortesia */}
      <div className="bg-white rounded-xl border p-5 space-y-3">
        <h2 className="font-semibold text-gray-900">Conceder cortesia</h2>
        <div className="flex gap-3">
          <select
            value={cortesiaId}
            onChange={(e) => setCortesiaId(e.target.value)}
            className="flex-1 border rounded-lg p-2 text-sm"
          >
            <option value="">Selecionar anunciante...</option>
            {anunciantes.map((a) => (
              <option key={a.id} value={a.id}>{a.nome}</option>
            ))}
          </select>
          <button
            onClick={concederCortesia}
            disabled={actionLoading || !cortesiaId}
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            Conceder
          </button>
        </div>
      </div>

      {/* Histórico */}
      {dados.historico.length > 0 && (
        <div className="bg-white rounded-xl border p-5 space-y-3">
          <h2 className="font-semibold text-gray-900">Histórico</h2>
          <div className="space-y-2 text-sm">
            {dados.historico.map((h) => (
              <div key={h.id} className="flex items-center justify-between border-b last:border-0 pb-2">
                <div>
                  <span className="font-medium text-gray-900">{h.nome}</span>
                  <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                    h.status === "ativo" ? "bg-green-100 text-green-700" :
                    h.status === "pendente" ? "bg-amber-100 text-amber-700" :
                    h.status === "expirado" ? "bg-gray-100 text-gray-500" :
                    "bg-red-100 text-red-700"
                  }`}>
                    {h.status}
                  </span>
                  <span className={`ml-2 text-xs ${h.origem === "pago" ? "text-green-600" : "text-blue-600"}`}>
                    {h.origem === "pago" ? `R$ ${formatarPreco(h.valor)}` : "Cortesia"}
                  </span>
                </div>
                <span className="text-xs text-gray-400">
                  {new Date(h.solicitado_em).toLocaleDateString("pt-BR")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
