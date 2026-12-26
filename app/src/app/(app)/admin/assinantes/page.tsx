"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";

type Assinante = {
  cliente_id: string;
  nome: string;
  telefone: string;
  status: string;
  vencimento: string;
  usar_pontos: boolean;
  dias_restantes: number;
  saldo_pontos: number;
  saldo_reais: number;
};

type NumerosMes = {
  assinantes_ativos: number;
  receita_assinaturas: number;
  total_abatido: number;
  pontos_emitidos_mes: number;
  pontos_usados_mes: number;
  pontos_expirados_mes: number;
};

type DadosAdmin = {
  nome_moeda: string;
  assinantes: Assinante[];
  vencendo_7_dias: { cliente_id: string; nome: string; telefone: string; vencimento: string; dias_restantes: number }[];
  numeros_mes: NumerosMes;
  saldo_total_pontos: { pontos: number; reais: number };
  pix_configurado: boolean;
};

type SimRenovacao = {
  ok: boolean;
  cliente_id: string;
  cliente_nome: string;
  saldo_pontos: number;
  usar_pontos: boolean;
  pontos_usados: number;
  abatimento: number;
  valor_bruto: number;
  valor_pix: number;
  vencimento_atual: string | null;
  novo_vencimento: string;
  assinatura_existente: boolean;
};

function f(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function fd(d: string) {
  return new Date(d).toLocaleDateString("pt-BR");
}

export default function AdminAssinantesPage() {
  const [dados, setDados] = useState<DadosAdmin | null>(null);
  const [loading, setLoading] = useState(true);
  const [simModal, setSimModal] = useState<SimRenovacao | null>(null);
  const [processando, setProcessando] = useState(false);
  const [ajusteModal, setAjusteModal] = useState<{ id: string; nome: string } | null>(null);
  const [ajusteQtd, setAjusteQtd] = useState("");
  const [ajusteMotivo, setAjusteMotivo] = useState("");
  const [configModal, setConfigModal] = useState(false);
  const [pixChave, setPixChave] = useState("");
  const [pixNome, setPixNome] = useState("");
  const supabase = createClient();

  async function carregar() {
    setLoading(true);
    const { data } = await supabase.rpc("admin_assinantes");
    if (data) setDados(data as unknown as DadosAdmin);
    setLoading(false);
  }

  useEffect(() => { carregar(); }, []);

  async function simularRenovacao(clienteId: string) {
    setProcessando(true);
    const { data } = await supabase.rpc("admin_simular_renovacao", { p_cliente_id: clienteId });
    if (data) setSimModal(data as unknown as SimRenovacao);
    setProcessando(false);
  }

  async function confirmarRenovacao() {
    if (!simModal) return;
    setProcessando(true);
    const { data, error } = await supabase.rpc("admin_renovar_assinatura", { p_cliente_id: simModal.cliente_id });
    if (error) {
      alert(error.message);
    } else {
      const res = data as { ok: boolean; erro?: string } | null;
      if (res?.ok) {
        alert("Renovação confirmada!");
        setSimModal(null);
        await carregar();
      } else {
        alert(res?.erro || "Erro ao renovar");
      }
    }
    setProcessando(false);
  }

  async function salvarAjuste() {
    if (!ajusteModal) return;
    setProcessando(true);
    const { data, error } = await supabase.rpc("admin_ajustar_pontos", {
      p_cliente_id: ajusteModal.id,
      p_quantidade: parseInt(ajusteQtd),
      p_motivo: ajusteMotivo,
    });
    if (error) {
      alert(error.message);
    } else {
      const res = data as { ok: boolean; erro?: string; novo_saldo?: number } | null;
      if (res?.ok) {
        alert(`Ajuste aplicado. Novo saldo: ${res.novo_saldo}`);
        setAjusteModal(null);
        setAjusteQtd("");
        setAjusteMotivo("");
        await carregar();
      } else {
        alert(res?.erro || "Erro");
      }
    }
    setProcessando(false);
  }

  async function carregarConfig() {
    const { data } = await supabase.rpc("admin_config_premium");
    if (data) {
      const cfg = data as Record<string, string>;
      setPixChave(cfg.pix_chave || "");
      setPixNome(cfg.pix_nome_recebedor || "");
    }
    setConfigModal(true);
  }

  async function salvarConfig() {
    setProcessando(true);
    await supabase.rpc("admin_atualizar_config_premium", { p_chave: "pix_chave", p_valor: pixChave });
    await supabase.rpc("admin_atualizar_config_premium", { p_chave: "pix_nome_recebedor", p_valor: pixNome });
    setConfigModal(false);
    setProcessando(false);
    await carregar();
  }

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!dados) {
    return <div className="text-center py-10 text-gray-500">Erro ao carregar dados</div>;
  }

  const n = dados.numeros_mes;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-gray-900">Assinantes Premium</h1>
        <div className="flex gap-2">
          <button onClick={carregarConfig} className="text-sm text-green-600 font-medium hover:underline">
            Config Pix
          </button>
          <Link href="/admin" className="text-sm text-green-600 font-medium hover:underline">
            ← Admin
          </Link>
        </div>
      </div>

      {!dados.pix_configurado && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
          Chave Pix não configurada. <button onClick={carregarConfig} className="underline font-medium">Configurar agora</button>.
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-2xl font-bold text-green-700">{n.assinantes_ativos}</p>
          <p className="text-xs text-gray-500">Ativos</p>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-2xl font-bold text-gray-900">R$ {f(n.receita_assinaturas)}</p>
          <p className="text-xs text-gray-500">Receita mês</p>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-2xl font-bold text-green-600">{n.pontos_emitidos_mes}</p>
          <p className="text-xs text-gray-500">Pontos emitidos</p>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-2xl font-bold text-red-600">{n.pontos_usados_mes}</p>
          <p className="text-xs text-gray-500">Pontos usados</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border p-4 flex justify-between text-sm">
        <span className="text-gray-600">Saldo total {dados.nome_moeda} em circulação</span>
        <span className="font-bold text-gray-900">{dados.saldo_total_pontos.pontos} (R$ {f(dados.saldo_total_pontos.reais)})</span>
      </div>

      {/* Vencendo em 7 dias */}
      {dados.vencendo_7_dias.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
          <p className="text-sm font-semibold text-amber-900">Vencendo nos próximos 7 dias</p>
          {dados.vencendo_7_dias.map((v) => (
            <div key={v.cliente_id} className="flex items-center justify-between text-sm">
              <div>
                <span className="font-medium text-gray-900">{v.nome}</span>
                <span className="text-gray-500 ml-2">{v.telefone}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-amber-700">{v.dias_restantes}d</span>
                <button
                  onClick={() => simularRenovacao(v.cliente_id)}
                  className="px-2 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700"
                >
                  Renovar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lista de assinantes */}
      <div className="bg-white rounded-xl border divide-y">
        <div className="p-4">
          <h2 className="font-semibold text-gray-900 text-sm">Todos os assinantes ({dados.assinantes.length})</h2>
        </div>

        {dados.assinantes.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-500">Nenhum assinante ainda.</div>
        ) : (
          dados.assinantes.map((a) => (
            <div key={a.cliente_id} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900">{a.nome}</p>
                  <p className="text-xs text-gray-500">{a.telefone}</p>
                </div>
                <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                  a.status === "ativa" && a.dias_restantes > 0
                    ? "bg-green-100 text-green-800"
                    : "bg-red-100 text-red-800"
                }`}>
                  {a.status === "ativa" && a.dias_restantes > 0 ? `${a.dias_restantes}d` : "Vencida"}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>Venc: {fd(a.vencimento)}</span>
                <span>{a.saldo_pontos} pts (R$ {f(a.saldo_reais)})</span>
                <span>{a.usar_pontos ? "Usa pontos" : "Sem pontos"}</span>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => simularRenovacao(a.cliente_id)}
                  className="flex-1 py-1.5 bg-green-600 text-white text-xs rounded-lg hover:bg-green-700"
                >
                  Renovar
                </button>
                <button
                  onClick={() => setAjusteModal({ id: a.cliente_id, nome: a.nome })}
                  className="flex-1 py-1.5 border border-gray-300 text-gray-700 text-xs rounded-lg hover:bg-gray-50"
                >
                  Ajustar pontos
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal simulação renovação */}
      {simModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm space-y-4">
            <h3 className="font-bold text-gray-900">Renovar assinatura</h3>
            <p className="text-sm text-gray-700">{simModal.cliente_nome}</p>

            <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Valor bruto</span>
                <span className="text-gray-900">R$ {f(simModal.valor_bruto)}</span>
              </div>
              {simModal.usar_pontos && simModal.pontos_usados > 0 && (
                <>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Pontos usados</span>
                    <span className="text-gray-900">{simModal.pontos_usados}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Abatimento</span>
                    <span className="text-green-600">- R$ {f(simModal.abatimento)}</span>
                  </div>
                </>
              )}
              <div className="border-t pt-2 flex justify-between font-bold">
                <span>Valor Pix</span>
                <span>R$ {f(simModal.valor_pix)}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span>Novo vencimento</span>
                <span>{fd(simModal.novo_vencimento)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setSimModal(null)}
                className="flex-1 py-2 border rounded-lg text-sm"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarRenovacao}
                disabled={processando}
                className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
              >
                {processando ? "..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal ajuste de pontos */}
      {ajusteModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm space-y-4">
            <h3 className="font-bold text-gray-900">Ajustar pontos</h3>
            <p className="text-sm text-gray-700">{ajusteModal.nome}</p>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Quantidade (+ ou -)</label>
                <input
                  type="number"
                  value={ajusteQtd}
                  onChange={(e) => setAjusteQtd(e.target.value)}
                  placeholder="Ex: 50 ou -30"
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Motivo *</label>
                <input
                  type="text"
                  value={ajusteMotivo}
                  onChange={(e) => setAjusteMotivo(e.target.value)}
                  placeholder="Motivo do ajuste"
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => { setAjusteModal(null); setAjusteQtd(""); setAjusteMotivo(""); }}
                className="flex-1 py-2 border rounded-lg text-sm"
              >
                Cancelar
              </button>
              <button
                onClick={salvarAjuste}
                disabled={processando || !ajusteQtd || !ajusteMotivo}
                className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
              >
                {processando ? "..." : "Aplicar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal config Pix */}
      {configModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm space-y-4">
            <h3 className="font-bold text-gray-900">Configuração Pix</h3>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Chave Pix</label>
                <input
                  type="text"
                  value={pixChave}
                  onChange={(e) => setPixChave(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Nome do recebedor</label>
                <input
                  type="text"
                  value={pixNome}
                  onChange={(e) => setPixNome(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button onClick={() => setConfigModal(false)} className="flex-1 py-2 border rounded-lg text-sm">
                Cancelar
              </button>
              <button
                onClick={salvarConfig}
                disabled={processando}
                className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
              >
                {processando ? "..." : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
