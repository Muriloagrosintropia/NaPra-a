"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";

type Resumo = {
  total_descontos: number;
  mudas_garantidas: number;
  mudas_plantadas: number;
  mudas_a_plantar: number;
  falta_para_proxima: number;
  progresso_proxima: number;
  numero_plantios: number;
  parceiro: string;
  desconto_por_muda: number;
};

type Plantio = {
  id: string;
  data: string;
  local: string;
  parceiro: string | null;
  quantidade_mudas: number;
  latitude: number | null;
  longitude: number | null;
  observacoes: string | null;
  fotos: { id: string; caminho: string; legenda: string | null }[];
};

function f(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function fd(d: string) {
  return new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

export default function AgroflorestaPage() {
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [plantios, setPlantios] = useState<Plantio[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    Promise.all([
      supabase.rpc("agrofloresta_resumo"),
      supabase.from("plantio").select("id, data, local, parceiro, quantidade_mudas, latitude, longitude, observacoes").order("data", { ascending: false }).limit(20),
    ]).then(([resResumo, resPlantios]) => {
      if (resResumo.data) setResumo(resResumo.data as unknown as Resumo);
      if (resPlantios.data) {
        const ids = resPlantios.data.map((p: { id: string }) => p.id);
        if (ids.length > 0) {
          supabase.from("plantio_foto").select("id, plantio_id, caminho, legenda").in("plantio_id", ids).then(({ data: fotos }) => {
            const fotoMap: Record<string, { id: string; caminho: string; legenda: string | null }[]> = {};
            (fotos || []).forEach((fo: { id: string; plantio_id: string; caminho: string; legenda: string | null }) => {
              if (!fotoMap[fo.plantio_id]) fotoMap[fo.plantio_id] = [];
              fotoMap[fo.plantio_id].push({ id: fo.id, caminho: fo.caminho, legenda: fo.legenda });
            });
            setPlantios(resPlantios.data.map((p: Record<string, unknown>) => ({ ...p, fotos: fotoMap[p.id as string] || [] } as Plantio)));
          });
        } else {
          setPlantios([]);
        }
      }
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-xl font-bold text-gray-900">Cada compra, uma muda</h1>
        <p className="text-sm text-gray-500">
          A cada R$ {f(resumo?.desconto_por_muda || 500)} em descontos resgatados pela comunidade,
          uma muda nativa é plantada{resumo?.parceiro ? ` em parceria com ${resumo.parceiro}` : ""}.
        </p>
      </div>

      {resumo && (
        <>
          {/* Contadores principais */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-xl border p-4 text-center">
              <p className="text-3xl font-bold text-green-700">{resumo.mudas_garantidas}</p>
              <p className="text-xs text-gray-500">mudas garantidas</p>
            </div>
            <div className="bg-white rounded-xl border p-4 text-center">
              <p className="text-3xl font-bold text-green-600">{resumo.mudas_plantadas}</p>
              <p className="text-xs text-gray-500">já plantadas</p>
            </div>
            <div className="bg-white rounded-xl border p-4 text-center">
              <p className="text-3xl font-bold text-amber-600">{resumo.mudas_a_plantar}</p>
              <p className="text-xs text-gray-500">aguardando plantio</p>
            </div>
            <div className="bg-white rounded-xl border p-4 text-center">
              <p className="text-3xl font-bold text-gray-900">{resumo.numero_plantios}</p>
              <p className="text-xs text-gray-500">mutirões realizados</p>
            </div>
          </div>

          {/* Progresso da próxima muda */}
          <div className="bg-white rounded-xl border p-5 space-y-3">
            <h2 className="font-semibold text-gray-900 text-sm">Progresso para a próxima muda</h2>
            <div className="w-full bg-gray-200 rounded-full h-4 overflow-hidden">
              <div
                className="bg-green-600 h-4 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, resumo.progresso_proxima)}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-gray-500">
              <span>{resumo.progresso_proxima.toFixed(0)}%</span>
              <span>Faltam R$ {f(resumo.falta_para_proxima)}</span>
            </div>
          </div>

          {/* Total movimentado */}
          <div className="bg-green-50 rounded-xl border border-green-200 p-5 text-center space-y-1">
            <p className="text-sm text-green-800">Total em descontos que contaram para o programa</p>
            <p className="text-2xl font-bold text-green-700">R$ {f(resumo.total_descontos)}</p>
          </div>
        </>
      )}

      {/* Histórico de plantios */}
      {plantios.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-gray-900">Plantios realizados</h2>
          {plantios.map((p) => (
            <div key={p.id} className="bg-white rounded-xl border overflow-hidden">
              {p.fotos.length > 0 && (
                <div className="flex overflow-x-auto gap-1">
                  {p.fotos.map((foto) => (
                    <img
                      key={foto.id}
                      src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/plantios/${foto.caminho}`}
                      alt={foto.legenda || "Foto do plantio"}
                      className="h-40 w-auto object-cover flex-shrink-0"
                    />
                  ))}
                </div>
              )}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-gray-900">{p.local}</p>
                  <span className="bg-green-100 text-green-800 text-xs font-bold px-2 py-0.5 rounded-full">
                    {p.quantidade_mudas} mudas
                  </span>
                </div>
                <p className="text-sm text-gray-500">{fd(p.data)}</p>
                {p.parceiro && <p className="text-xs text-gray-400">Parceiro: {p.parceiro}</p>}
                {p.observacoes && <p className="text-sm text-gray-600">{p.observacoes}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {plantios.length === 0 && (
        <div className="bg-gray-50 rounded-xl p-6 text-center space-y-2">
          <p className="text-gray-500">Nenhum plantio realizado ainda.</p>
          <p className="text-sm text-gray-400">As mudas estão sendo acumuladas. Em breve teremos o primeiro mutirão!</p>
        </div>
      )}
    </div>
  );
}
