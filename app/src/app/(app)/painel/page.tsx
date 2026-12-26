"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";

type Estabelecimento = { id: string; nome: string };

type InfoDestaque = {
  vagas_total: number;
  vagas_ocupadas: number;
  vagas_livres: number;
  preco: number;
  proxima_vaga: string | null;
  meu_destaque: {
    id: string;
    status: string;
    origem: string;
    inicio: string;
    fim: string;
    valor: number;
    expirando_em_breve: boolean;
  } | null;
};

type Dashboard = {
  ok: boolean;
  erro?: string;
  total_cupons_emitidos: number;
  cupons_ativos: number;
  total_resgates: number;
  leads_convertidos: number;
  recorrentes: number;
  valor_total_vendas: number;
  valor_total_descontos: number;
  nota_media: number;
  total_avaliacoes: number;
  clientes_novos: number;
  valor_a_pagar_total: number;
  valor_a_pagar_simulado: number;
  valor_a_pagar_mes: number;
  plano: string;
  resgates_por_mes: { mes: string; total: number; leads: number; recorrentes: number; valor: number; cobranca: number }[];
};

function formatarPreco(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function formatarMes(mes: string) {
  const [ano, m] = mes.split("-");
  const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  return `${meses[parseInt(m) - 1]}/${ano}`;
}

function labelPlano(p: string) {
  if (p === "teste") return "Teste gratuito";
  if (p === "ativo") return "Ativo";
  return "Inativo";
}

export default function PainelPage() {
  const [estabelecimentos, setEstabelecimentos] = useState<Estabelecimento[]>([]);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [dados, setDados] = useState<Dashboard | null>(null);
  const [destaque, setDestaque] = useState<InfoDestaque | null>(null);
  const [destaqueLoading, setDestaqueLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [limitePremium, setLimitePremium] = useState(4);
  const [salvandoLimite, setSalvandoLimite] = useState(false);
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
    supabase.rpc("info_destaque_anunciante", { p_anunciante_id: selecionado }).then(({ data }) => {
      if (data) setDestaque(data as unknown as InfoDestaque);
    });
    supabase.from("anunciante").select("limite_cupons_premium").eq("id", selecionado).single().then(({ data }) => {
      if (data) setLimitePremium(data.limite_cupons_premium);
    });
  }, [selecionado]);

  async function solicitarDestaque() {
    if (!selecionado) return;
    setDestaqueLoading(true);
    const { data } = await supabase.rpc("solicitar_destaque", { p_anunciante_id: selecionado });
    const res = data as { ok: boolean; erro?: string; mensagem?: string } | null;
    if (res?.ok) {
      alert(res.mensagem || "Solicitação registrada!");
    } else {
      alert(res?.erro || "Erro ao solicitar destaque");
    }
    const { data: d2 } = await supabase.rpc("info_destaque_anunciante", { p_anunciante_id: selecionado });
    if (d2) setDestaque(d2 as unknown as InfoDestaque);
    setDestaqueLoading(false);
  }

  async function renovarDestaque() {
    if (!selecionado) return;
    setDestaqueLoading(true);
    const { data } = await supabase.rpc("renovar_destaque", { p_anunciante_id: selecionado });
    const res = data as { ok: boolean; erro?: string; mensagem?: string } | null;
    if (res?.ok) {
      alert(res.mensagem || "Renovação solicitada!");
    } else {
      alert(res?.erro || "Erro ao renovar destaque");
    }
    const { data: d2 } = await supabase.rpc("info_destaque_anunciante", { p_anunciante_id: selecionado });
    if (d2) setDestaque(d2 as unknown as InfoDestaque);
    setDestaqueLoading(false);
  }

  async function salvarLimitePremium(novoLimite: number) {
    if (!selecionado || novoLimite < 1 || novoLimite > 30) return;
    setSalvandoLimite(true);
    await supabase.rpc("atualizar_limite_premium", { p_anunciante_id: selecionado, p_limite: novoLimite });
    setLimitePremium(novoLimite);
    setSalvandoLimite(false);
  }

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
          {/* Plano */}
          <div className={`rounded-xl border p-4 flex items-center justify-between ${
            dados.plano === "teste" ? "bg-amber-50 border-amber-200" : "bg-green-50 border-green-200"
          }`}>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Seu plano</p>
              <p className={`text-lg font-bold ${dados.plano === "teste" ? "text-amber-700" : "text-green-700"}`}>
                {labelPlano(dados.plano)}
              </p>
            </div>
            {dados.plano === "teste" && (
              <span className="text-xs text-amber-600 bg-amber-100 px-2 py-1 rounded-full">
                3 meses grátis
              </span>
            )}
          </div>

          {/* Config Premium */}
          <div className="bg-white rounded-xl border p-4 space-y-3">
            <h2 className="text-sm font-semibold text-gray-900">Cupons premium por mês</h2>
            <p className="text-xs text-gray-500">
              Clientes premium podem gerar até este limite de cupons na sua loja por mês.
            </p>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={1}
                max={30}
                value={limitePremium}
                onChange={(e) => setLimitePremium(parseInt(e.target.value) || 1)}
                className="w-20 border rounded-lg p-2 text-sm text-center"
              />
              <button
                onClick={() => salvarLimitePremium(limitePremium)}
                disabled={salvandoLimite}
                className="px-3 py-2 bg-green-600 text-white text-xs rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {salvandoLimite ? "..." : "Salvar"}
              </button>
              <span className="text-xs text-gray-400">1 a 30</span>
            </div>
          </div>

          {/* Cards de métricas */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Cupons emitidos</p>
              <p className="text-2xl font-bold text-gray-900">{dados.total_cupons_emitidos}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Cupons ativos agora</p>
              <p className="text-2xl font-bold text-blue-600">{dados.cupons_ativos}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Resgates</p>
              <p className="text-2xl font-bold text-green-600">{dados.total_resgates}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Leads convertidos</p>
              <p className="text-2xl font-bold text-purple-600">{dados.leads_convertidos}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Recorrentes</p>
              <p className="text-2xl font-bold text-blue-600">{dados.recorrentes}</p>
            </div>
            <div className="bg-white rounded-xl border p-4 space-y-1">
              <p className="text-xs text-gray-500">Clientes novos</p>
              <p className="text-2xl font-bold text-teal-600">{dados.clientes_novos}</p>
            </div>
          </div>

          {/* Valor a pagar */}
          <div className="bg-white rounded-xl border p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Valor a pagar ao NaPraça</h2>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Este mês</span>
                <span className="text-lg font-bold text-gray-900">R$ {formatarPreco(dados.valor_a_pagar_mes)}</span>
              </div>
              {dados.plano === "teste" && dados.valor_a_pagar_simulado > 0 && (
                <div className="bg-amber-50 rounded-lg p-3 text-sm text-amber-800">
                  Durante o teste, a cobrança é simulada. Se estivesse no plano ativo, você pagaria{" "}
                  <strong>R$ {formatarPreco(dados.valor_a_pagar_simulado)}</strong> no total acumulado.
                </div>
              )}
              {dados.plano === "ativo" && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Total acumulado</span>
                  <span className="font-medium text-gray-900">R$ {formatarPreco(dados.valor_a_pagar_total)}</span>
                </div>
              )}
              <div className="text-xs text-gray-400 space-y-1">
                <p>Cobrança por resgate (lead / recorrente):</p>
                <p>Até R$ 100: R$ 5,00 / R$ 2,50 · Até R$ 300: R$ 10,00 / R$ 5,00 · Acima: R$ 15,00 / R$ 7,50</p>
                <p>A taxa nunca passa de 10% do valor com desconto.</p>
              </div>
            </div>
          </div>

          {/* Financeiro */}
          <div className="bg-white rounded-xl border p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Resumo de vendas com cupom</h2>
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

          {/* Destaque no carrossel */}
          {destaque && (
            <div className="bg-white rounded-xl border p-5 space-y-4">
              <h2 className="font-semibold text-gray-900">Destaque no carrossel</h2>

              {destaque.meu_destaque ? (
                <div className="space-y-3">
                  <div className={`rounded-lg p-3 text-sm ${
                    destaque.meu_destaque.status === "ativo"
                      ? "bg-green-50 text-green-800"
                      : "bg-amber-50 text-amber-800"
                  }`}>
                    {destaque.meu_destaque.status === "ativo" ? (
                      <>
                        Seu destaque está ativo até{" "}
                        <strong>{new Date(destaque.meu_destaque.fim).toLocaleDateString("pt-BR")}</strong>
                        {destaque.meu_destaque.expirando_em_breve && (
                          <span className="block mt-1 text-amber-700 font-medium">
                            Expira em breve! Renove para manter sua visibilidade.
                          </span>
                        )}
                      </>
                    ) : (
                      <>Aguardando confirmação de pagamento (reserva por 48h)</>
                    )}
                  </div>
                  {destaque.meu_destaque.status === "ativo" && (
                    <button
                      onClick={renovarDestaque}
                      disabled={destaqueLoading}
                      className="w-full py-2.5 bg-amber-500 text-white font-medium rounded-lg hover:bg-amber-600 transition disabled:opacity-50"
                    >
                      {destaqueLoading ? "Processando..." : `Renovar destaque (R$ ${formatarPreco(destaque.preco)})`}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-sm text-gray-600 space-y-1">
                    <p>
                      Apareça no carrossel da página inicial por <strong>30 dias</strong>.
                    </p>
                    <p>
                      {destaque.vagas_livres > 0 ? (
                        <span className="text-green-700 font-medium">
                          {destaque.vagas_livres} vaga{destaque.vagas_livres > 1 ? "s" : ""} disponível{destaque.vagas_livres > 1 ? "is" : ""}
                        </span>
                      ) : (
                        <span className="text-red-600 font-medium">
                          Sem vagas no momento.
                          {destaque.proxima_vaga && (
                            <> Próxima vaga em {new Date(destaque.proxima_vaga).toLocaleDateString("pt-BR")}.</>
                          )}
                        </span>
                      )}
                    </p>
                  </div>
                  {destaque.vagas_livres > 0 && (
                    <>
                      <button
                        onClick={solicitarDestaque}
                        disabled={destaqueLoading}
                        className="w-full py-2.5 bg-amber-500 text-white font-medium rounded-lg hover:bg-amber-600 transition disabled:opacity-50"
                      >
                        {destaqueLoading ? "Processando..." : `Quero destaque (R$ ${formatarPreco(destaque.preco)})`}
                      </button>
                      <div className="text-xs text-gray-400 space-y-1">
                        <p>Pagamento via Pix. A vaga fica reservada por 48h até a confirmação.</p>
                        <p>Pix: NaPraça · Chave: 62984507993</p>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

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
                  <div key={m.mes} className="flex items-center justify-between text-sm border-b last:border-0 pb-2 last:pb-0">
                    <span className="text-gray-600 font-medium">{formatarMes(m.mes)}</span>
                    <div className="text-right text-xs space-y-0.5">
                      <div className="flex gap-3 justify-end">
                        <span className="text-gray-900 font-medium">{m.total} resgates</span>
                        <span className="text-purple-600">{m.leads} leads</span>
                        <span className="text-blue-600">{m.recorrentes} rec.</span>
                      </div>
                      <div className="flex gap-3 justify-end">
                        <span className="text-gray-600">R$ {formatarPreco(m.valor)}</span>
                        <span className="text-amber-600">taxa R$ {formatarPreco(m.cobranca)}</span>
                      </div>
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
