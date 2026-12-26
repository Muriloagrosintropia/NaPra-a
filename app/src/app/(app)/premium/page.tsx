"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";

type PremiumInfo = {
  ok: boolean;
  erro?: string;
  premium: boolean;
  assinatura: {
    id: string;
    status: string;
    inicio: string;
    vencimento: string;
    usar_pontos: boolean;
    dias_restantes: number;
  } | null;
  pontos: {
    saldo: number;
    valor_em_reais: number;
    nome_moeda: string;
    ultimo_resgate: string | null;
    expiracao_pontos: string | null;
    expiracao_proxima: boolean;
  };
  abatimento_preview: {
    pontos_usados: number;
    abatimento: number;
    valor_pix: number;
  } | null;
  mensalidade: number;
  pix_chave: string;
  pix_nome_recebedor: string;
  pix_configurado: boolean;
};

function formatarPreco(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function formatarData(d: string) {
  return new Date(d).toLocaleDateString("pt-BR");
}

export default function PremiumPage() {
  const [info, setInfo] = useState<PremiumInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const supabase = createClient();

  async function carregar() {
    const { data } = await supabase.rpc("meu_premium");
    if (data) setInfo(data as unknown as PremiumInfo);
    setLoading(false);
  }

  useEffect(() => { carregar(); }, []);

  async function togglePontos() {
    if (!info?.assinatura) return;
    setToggling(true);
    await supabase.rpc("toggle_usar_pontos", { p_usar: !info.assinatura.usar_pontos });
    await carregar();
    setToggling(false);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!info?.ok) {
    return <div className="text-center py-10 text-gray-500">{info?.erro || "Erro ao carregar"}</div>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-bold text-gray-900">Plano Premium</h1>

      {/* Status do plano */}
      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">Seu plano</p>
            <p className="text-xl font-bold text-gray-900">
              {info.premium ? "Premium" : "Gratuito"}
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-sm font-medium ${
            info.premium
              ? "bg-green-100 text-green-800"
              : "bg-gray-100 text-gray-600"
          }`}>
            {info.premium ? "Ativo" : "Free"}
          </span>
        </div>

        {info.assinatura && (
          <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Início</span>
              <span className="text-gray-900">{formatarData(info.assinatura.inicio)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Vencimento</span>
              <span className={`font-medium ${
                info.assinatura.dias_restantes <= 7 ? "text-red-600" : "text-gray-900"
              }`}>
                {formatarData(info.assinatura.vencimento)}
                {info.assinatura.dias_restantes <= 7 && ` (${info.assinatura.dias_restantes} dias)`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Mensalidade</span>
              <span className="text-gray-900">R$ {formatarPreco(info.mensalidade)}</span>
            </div>
          </div>
        )}

        {!info.premium && (
          <div className="bg-green-50 rounded-lg p-4 space-y-3">
            <p className="text-sm font-medium text-green-900">Vantagens do Premium</p>
            <ul className="text-sm text-green-800 space-y-1">
              <li>Vários cupons por loja por mês</li>
              <li>Acesso a produtos exclusivos</li>
              <li>Use pontos para abater a mensalidade</li>
            </ul>
            <p className="text-sm text-green-700">
              Para assinar, fale com a administração pelo WhatsApp. Pagamento via Pix, R$ {formatarPreco(info.mensalidade)}/mês.
            </p>
          </div>
        )}
      </div>

      {/* Saldo de pontos */}
      <div className="bg-white rounded-xl border p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">Seus {info.pontos.nome_moeda}</p>
            <p className="text-3xl font-bold text-green-700">{info.pontos.saldo}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-500">Equivale a</p>
            <p className="text-lg font-bold text-gray-900">R$ {formatarPreco(info.pontos.valor_em_reais)}</p>
          </div>
        </div>

        {info.pontos.expiracao_proxima && info.pontos.expiracao_pontos && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
            Seus pontos expiram em {formatarData(info.pontos.expiracao_pontos)} por inatividade.
            Resgate um cupom para manter seus pontos ativos.
          </div>
        )}

        <Link
          href="/pontos"
          className="block text-center text-sm text-green-600 font-medium hover:underline"
        >
          Ver extrato de pontos
        </Link>
      </div>

      {/* Usar pontos na mensalidade */}
      {info.assinatura && (
        <div className="bg-white rounded-xl border p-6 space-y-4">
          <h2 className="font-semibold text-gray-900">Usar pontos na mensalidade</h2>

          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-600">
              {info.assinatura.usar_pontos
                ? "Pontos serão usados na próxima renovação"
                : "Pontos não serão usados"}
            </div>
            <button
              onClick={togglePontos}
              disabled={toggling}
              className={`relative w-12 h-6 rounded-full transition ${
                info.assinatura.usar_pontos ? "bg-green-600" : "bg-gray-300"
              } ${toggling ? "opacity-50" : ""}`}
            >
              <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                info.assinatura.usar_pontos ? "translate-x-6" : "translate-x-0.5"
              }`} />
            </button>
          </div>

          {info.abatimento_preview && (
            <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
              <p className="font-medium text-gray-900">Preview da próxima renovação:</p>
              <div className="flex justify-between">
                <span className="text-gray-600">Pontos usados</span>
                <span className="text-gray-900">{info.abatimento_preview.pontos_usados}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Abatimento</span>
                <span className="text-green-600 font-medium">- R$ {formatarPreco(info.abatimento_preview.abatimento)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-gray-900">Valor Pix</span>
                <span className="text-gray-900">R$ {formatarPreco(info.abatimento_preview.valor_pix)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Info Pix */}
      {info.pix_configurado && info.premium && (
        <div className="bg-white rounded-xl border p-6 space-y-3">
          <h2 className="font-semibold text-gray-900">Pagamento via Pix</h2>
          <div className="bg-gray-50 rounded-lg p-4 text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-600">Chave Pix</span>
              <span className="text-gray-900 font-mono text-xs break-all">{info.pix_chave}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Nome</span>
              <span className="text-gray-900">{info.pix_nome_recebedor}</span>
            </div>
          </div>
          <p className="text-xs text-gray-400">
            Faça o Pix e aguarde a confirmação do administrador.
          </p>
        </div>
      )}
    </div>
  );
}
