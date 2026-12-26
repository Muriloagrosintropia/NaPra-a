"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";

type Plantio = {
  id: string;
  data: string;
  local: string;
  parceiro: string | null;
  quantidade_mudas: number;
  custo_total: number;
  latitude: number | null;
  longitude: number | null;
  observacoes: string | null;
  link_relatorio: string | null;
  criado_em: string;
  fotos: { id: string; caminho: string; legenda: string | null }[];
};

type Totais = {
  total_plantios: number;
  total_mudas_plantadas: number;
  custo_total: number;
  mudas_pendentes: number;
};

function f(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function fd(d: string) {
  return new Date(d + "T12:00:00").toLocaleDateString("pt-BR");
}

export default function AdminPlantiosPage() {
  const [plantios, setPlantios] = useState<Plantio[]>([]);
  const [totais, setTotais] = useState<Totais | null>(null);
  const [loading, setLoading] = useState(true);
  const [formAberto, setFormAberto] = useState(false);
  const [processando, setProcessando] = useState(false);

  const [novoData, setNovoData] = useState("");
  const [novoLocal, setNovoLocal] = useState("");
  const [novoParceiro, setNovoParceiro] = useState("");
  const [novoQtd, setNovoQtd] = useState("");
  const [novoObs, setNovoObs] = useState("");
  const [novoLink, setNovoLink] = useState("");
  const [novoLat, setNovoLat] = useState("");
  const [novoLng, setNovoLng] = useState("");
  const [erro, setErro] = useState("");

  const [configModal, setConfigModal] = useState(false);
  const [cfgDescontoPorMuda, setCfgDescontoPorMuda] = useState("");
  const [cfgCustoPorMuda, setCfgCustoPorMuda] = useState("");
  const [cfgParceiro, setCfgParceiro] = useState("");
  const [cfgAtivo, setCfgAtivo] = useState("true");

  const supabase = createClient();

  async function carregar() {
    setLoading(true);
    const { data } = await supabase.rpc("admin_plantios");
    if (data) {
      const d = data as { ok: boolean; plantios: Plantio[]; totais: Totais };
      setPlantios(d.plantios || []);
      setTotais(d.totais || null);
    }
    setLoading(false);
  }

  useEffect(() => { carregar(); }, []);

  async function registrarPlantio(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setProcessando(true);

    const { data, error } = await supabase.rpc("admin_registrar_plantio", {
      p_data: novoData,
      p_local: novoLocal,
      p_parceiro: novoParceiro || null,
      p_quantidade: parseInt(novoQtd) || 0,
      p_latitude: novoLat ? parseFloat(novoLat) : null,
      p_longitude: novoLng ? parseFloat(novoLng) : null,
      p_observacoes: novoObs || null,
      p_link_relatorio: novoLink || null,
    });

    if (error) {
      setErro(error.message);
      setProcessando(false);
      return;
    }

    const res = data as { ok: boolean; erro?: string; aviso?: string; mudas_vinculadas?: number } | null;
    if (res?.ok) {
      let msg = `Plantio registrado! ${res.mudas_vinculadas} mudas vinculadas.`;
      if (res.aviso) msg += `\n\n${res.aviso}`;
      alert(msg);
      setFormAberto(false);
      setNovoData(""); setNovoLocal(""); setNovoParceiro(""); setNovoQtd("");
      setNovoObs(""); setNovoLink(""); setNovoLat(""); setNovoLng("");
      await carregar();
    } else {
      setErro(res?.erro || "Erro ao registrar");
    }
    setProcessando(false);
  }

  async function carregarConfig() {
    const { data } = await supabase.rpc("admin_config_agrofloresta");
    if (data) {
      const cfg = data as Record<string, string>;
      setCfgDescontoPorMuda(cfg.desconto_por_muda || "500");
      setCfgCustoPorMuda(cfg.custo_por_muda || "15");
      setCfgParceiro(cfg.parceiro || "");
      setCfgAtivo(cfg.programa_ativo || "true");
    }
    setConfigModal(true);
  }

  async function salvarConfig() {
    setProcessando(true);
    await supabase.rpc("admin_atualizar_config_agrofloresta", { p_chave: "desconto_por_muda", p_valor: cfgDescontoPorMuda });
    await supabase.rpc("admin_atualizar_config_agrofloresta", { p_chave: "custo_por_muda", p_valor: cfgCustoPorMuda });
    await supabase.rpc("admin_atualizar_config_agrofloresta", { p_chave: "parceiro", p_valor: cfgParceiro });
    await supabase.rpc("admin_atualizar_config_agrofloresta", { p_chave: "programa_ativo", p_valor: cfgAtivo });
    setConfigModal(false);
    setProcessando(false);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-gray-900">Plantios e Agrofloresta</h1>
        <div className="flex gap-2">
          <button onClick={carregarConfig} className="text-sm text-green-600 font-medium hover:underline">Config</button>
          <Link href="/admin" className="text-sm text-green-600 font-medium hover:underline">← Admin</Link>
        </div>
      </div>

      {/* KPIs */}
      {totais && (
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-xl border p-4 text-center">
            <p className="text-2xl font-bold text-green-700">{totais.total_mudas_plantadas}</p>
            <p className="text-xs text-gray-500">Mudas plantadas</p>
          </div>
          <div className="bg-white rounded-xl border p-4 text-center">
            <p className="text-2xl font-bold text-amber-600">{totais.mudas_pendentes}</p>
            <p className="text-xs text-gray-500">Aguardando plantio</p>
          </div>
          <div className="bg-white rounded-xl border p-4 text-center">
            <p className="text-2xl font-bold text-gray-900">{totais.total_plantios}</p>
            <p className="text-xs text-gray-500">Mutirões</p>
          </div>
          <div className="bg-white rounded-xl border p-4 text-center">
            <p className="text-2xl font-bold text-gray-900">R$ {f(totais.custo_total)}</p>
            <p className="text-xs text-gray-500">Custo total mudas</p>
          </div>
        </div>
      )}

      {/* Botão novo plantio */}
      {!formAberto && (
        <button
          onClick={() => setFormAberto(true)}
          className="w-full py-3 bg-green-600 text-white font-medium rounded-xl hover:bg-green-700 transition"
        >
          Registrar novo plantio
        </button>
      )}

      {/* Formulário */}
      {formAberto && (
        <form onSubmit={registrarPlantio} className="bg-white rounded-xl border p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Novo plantio</h2>

          {erro && <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{erro}</div>}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Data *</label>
              <input type="date" value={novoData} onChange={(e) => setNovoData(e.target.value)}
                className="w-full border rounded-lg p-2 text-sm" required />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Quantidade mudas *</label>
              <input type="number" min="1" value={novoQtd} onChange={(e) => setNovoQtd(e.target.value)}
                className="w-full border rounded-lg p-2 text-sm" required />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Local *</label>
            <input type="text" value={novoLocal} onChange={(e) => setNovoLocal(e.target.value)}
              placeholder="Ex: Margem do Rio de Contas, Serra Grande" className="w-full border rounded-lg p-2 text-sm" required />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Parceiro</label>
            <input type="text" value={novoParceiro} onChange={(e) => setNovoParceiro(e.target.value)}
              placeholder="Ex: Fazenda Kaypora" className="w-full border rounded-lg p-2 text-sm" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Latitude</label>
              <input type="text" value={novoLat} onChange={(e) => setNovoLat(e.target.value)}
                placeholder="-14.4321" className="w-full border rounded-lg p-2 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Longitude</label>
              <input type="text" value={novoLng} onChange={(e) => setNovoLng(e.target.value)}
                placeholder="-39.0654" className="w-full border rounded-lg p-2 text-sm" />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Observações</label>
            <textarea value={novoObs} onChange={(e) => setNovoObs(e.target.value)}
              className="w-full border rounded-lg p-2 text-sm resize-none h-16" />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Link do relatório</label>
            <input type="url" value={novoLink} onChange={(e) => setNovoLink(e.target.value)}
              placeholder="https://..." className="w-full border rounded-lg p-2 text-sm" />
          </div>

          <div className="flex gap-2">
            <button type="submit" disabled={processando}
              className="flex-1 py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50">
              {processando ? "Registrando..." : "Registrar plantio"}
            </button>
            <button type="button" onClick={() => setFormAberto(false)}
              className="px-4 py-3 border rounded-lg text-gray-500 hover:bg-gray-50">
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Lista de plantios */}
      <div className="space-y-4">
        <h2 className="font-semibold text-gray-900">Histórico de plantios</h2>
        {plantios.length === 0 ? (
          <div className="bg-gray-50 rounded-xl p-6 text-center text-sm text-gray-500">
            Nenhum plantio registrado ainda.
          </div>
        ) : (
          plantios.map((p) => (
            <div key={p.id} className="bg-white rounded-xl border p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900">{p.local}</p>
                  <p className="text-xs text-gray-500">{fd(p.data)}{p.parceiro ? ` · ${p.parceiro}` : ""}</p>
                </div>
                <div className="text-right">
                  <span className="bg-green-100 text-green-800 text-xs font-bold px-2 py-0.5 rounded-full">
                    {p.quantidade_mudas} mudas
                  </span>
                  <p className="text-xs text-gray-400 mt-1">R$ {f(p.custo_total)}</p>
                </div>
              </div>
              {p.observacoes && <p className="text-sm text-gray-600">{p.observacoes}</p>}
              {p.fotos.length > 0 && (
                <div className="flex gap-2 overflow-x-auto">
                  {p.fotos.map((foto) => (
                    <img
                      key={foto.id}
                      src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/plantios/${foto.caminho}`}
                      alt={foto.legenda || "Foto"}
                      className="h-24 w-auto rounded-lg object-cover flex-shrink-0"
                    />
                  ))}
                </div>
              )}
              {p.link_relatorio && (
                <a href={p.link_relatorio} target="_blank" rel="noopener noreferrer"
                  className="text-xs text-green-600 hover:underline">
                  Ver relatório
                </a>
              )}
            </div>
          ))
        )}
      </div>

      {/* Modal config */}
      {configModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-sm space-y-4">
            <h3 className="font-bold text-gray-900">Config Agrofloresta</h3>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Desconto por muda (R$)</label>
                <input type="text" value={cfgDescontoPorMuda} onChange={(e) => setCfgDescontoPorMuda(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Custo por muda (R$)</label>
                <input type="text" value={cfgCustoPorMuda} onChange={(e) => setCfgCustoPorMuda(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Parceiro</label>
                <input type="text" value={cfgParceiro} onChange={(e) => setCfgParceiro(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Programa ativo</span>
                <button
                  onClick={() => setCfgAtivo(cfgAtivo === "true" ? "false" : "true")}
                  className={`relative w-12 h-6 rounded-full transition ${cfgAtivo === "true" ? "bg-green-600" : "bg-gray-300"}`}
                >
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                    cfgAtivo === "true" ? "translate-x-6" : "translate-x-0.5"
                  }`} />
                </button>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setConfigModal(false)} className="flex-1 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={salvarConfig} disabled={processando}
                className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50">
                {processando ? "..." : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
