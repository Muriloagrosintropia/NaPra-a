"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

type Estabelecimento = { id: string; nome: string };

type Produto = {
  id: string;
  nome: string;
  descricao: string | null;
  preco: number | null;
  percentual_desconto: number | null;
  ativo: boolean;
  exclusivo_premium: boolean;
};

function formatarPreco(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function ProdutosContent() {
  const searchParams = useSearchParams();
  const [estabelecimentos, setEstabelecimentos] = useState<Estabelecimento[]>([]);
  const [anuncianteId, setAnuncianteId] = useState<string | null>(null);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [loading, setLoading] = useState(true);

  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [preco, setPreco] = useState("");
  const [desconto, setDesconto] = useState("");
  const [adicionando, setAdicionando] = useState(false);
  const [erro, setErro] = useState("");
  const [formAberto, setFormAberto] = useState(false);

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
            const idParam = searchParams.get("id");
            const inicial = lista.find((e) => e.id === idParam) || lista[0];
            setAnuncianteId(inicial.id);
          } else {
            setLoading(false);
          }
        });
    });
  }, []);

  useEffect(() => {
    if (!anuncianteId) return;
    carregarProdutos(anuncianteId);
  }, [anuncianteId]);

  async function carregarProdutos(id: string) {
    setLoading(true);
    const { data } = await supabase
      .from("anunciante_produto")
      .select("id, nome, descricao, preco, percentual_desconto, ativo, exclusivo_premium")
      .eq("anunciante_id", id)
      .eq("ativo", true)
      .order("nome");

    if (data) setProdutos(data);
    setLoading(false);
  }

  async function handleAdicionar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setAdicionando(true);

    const { error } = await supabase.from("anunciante_produto").insert({
      anunciante_id: anuncianteId,
      nome,
      descricao: descricao || null,
      preco: preco ? parseFloat(preco) : null,
      percentual_desconto: desconto ? parseInt(desconto) : null,
    });

    if (error) {
      setErro(error.message);
      setAdicionando(false);
      return;
    }

    setNome("");
    setDescricao("");
    setPreco("");
    setDesconto("");
    setFormAberto(false);
    setAdicionando(false);
    if (anuncianteId) await carregarProdutos(anuncianteId);
  }

  async function removerProduto(produtoId: string) {
    await supabase.from("anunciante_produto").update({ ativo: false }).eq("id", produtoId);
    setProdutos((prev) => prev.filter((p) => p.id !== produtoId));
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-gray-900">Meus produtos e serviços</h1>
        <Link href="/painel" className="text-sm text-green-600 font-medium hover:underline">
          ← Painel
        </Link>
      </div>

      {/* Seletor de estabelecimento */}
      {estabelecimentos.length > 1 && (
        <select
          value={anuncianteId || ""}
          onChange={(e) => setAnuncianteId(e.target.value)}
          className="w-full border rounded-xl p-3 text-sm text-gray-900 bg-white font-medium focus:ring-2 focus:ring-green-500 focus:border-transparent"
        >
          {estabelecimentos.map((est) => (
            <option key={est.id} value={est.id}>{est.nome}</option>
          ))}
        </select>
      )}

      {/* Botão adicionar */}
      {!formAberto && (
        <button
          onClick={() => setFormAberto(true)}
          className="w-full py-3 border-2 border-dashed border-green-300 text-green-600 font-medium rounded-xl hover:bg-green-50 transition"
        >
          + Adicionar produto ou serviço
        </button>
      )}

      {/* Formulário */}
      {formAberto && (
        <form onSubmit={handleAdicionar} className="bg-white rounded-xl border p-5 space-y-4">
          <h2 className="font-semibold text-gray-900">Novo produto ou serviço</h2>

          {erro && (
            <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{erro}</div>
          )}

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Nome *</label>
            <input
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Corte masculino, Moqueca de peixe"
              className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Descrição</label>
            <textarea
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Detalhes do produto ou serviço"
              className="w-full border rounded-lg p-3 text-sm text-gray-900 resize-none h-16 focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Preço (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                placeholder="0,00"
                className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Desconto (%)</label>
              <input
                type="number"
                min="1"
                max="50"
                value={desconto}
                onChange={(e) => setDesconto(e.target.value)}
                placeholder="Ex: 10"
                className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
              <p className="text-xs text-gray-400">De 1% a 50%</p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={adicionando}
              className="flex-1 py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition"
            >
              {adicionando ? "Adicionando..." : "Adicionar"}
            </button>
            <button
              type="button"
              onClick={() => { setFormAberto(false); setErro(""); }}
              className="px-4 py-3 border rounded-lg text-gray-500 hover:bg-gray-50 transition"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Lista de produtos */}
      {produtos.length === 0 ? (
        <div className="bg-gray-50 rounded-xl p-6 text-center space-y-2">
          <p className="text-gray-500">Nenhum produto cadastrado ainda.</p>
          <p className="text-sm text-gray-400">Adicione seus produtos e serviços com o desconto de cada um.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {produtos.map((p) => (
            <div key={p.id} className="bg-white rounded-xl border p-4 flex items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="font-medium text-gray-900">{p.nome}</p>
                {p.descricao && <p className="text-sm text-gray-500 line-clamp-1">{p.descricao}</p>}
                <div className="flex items-baseline gap-3 text-sm">
                  {p.preco != null && (
                    <span className="text-gray-900">R$ {formatarPreco(p.preco)}</span>
                  )}
                  {p.percentual_desconto != null && (
                    <span className="bg-green-100 text-green-800 text-xs font-bold px-2 py-0.5 rounded-full">
                      {p.percentual_desconto}% OFF
                    </span>
                  )}
                  {p.preco != null && p.percentual_desconto != null && (
                    <span className="text-green-600 text-xs">
                      → R$ {formatarPreco(p.preco * (1 - p.percentual_desconto / 100))}
                    </span>
                  )}
                </div>
                {p.exclusivo_premium && (
                  <span className="inline-block bg-amber-100 text-amber-800 text-xs font-medium px-2 py-0.5 rounded-full">
                    Exclusivo Premium
                  </span>
                )}
              </div>
              <div className="shrink-0 flex flex-col items-end gap-2">
                <button
                  onClick={async () => {
                    await supabase.rpc("toggle_exclusivo_premium", { p_produto_id: p.id, p_exclusivo: !p.exclusivo_premium });
                    if (anuncianteId) await carregarProdutos(anuncianteId);
                  }}
                  className={`text-xs px-2 py-1 rounded border ${p.exclusivo_premium ? "border-amber-300 text-amber-700 bg-amber-50" : "border-gray-200 text-gray-500"}`}
                >
                  {p.exclusivo_premium ? "Premium" : "Todos"}
                </button>
                <button
                  onClick={() => removerProduto(p.id)}
                  className="text-red-400 hover:text-red-600 text-xs"
                >
                  Remover
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProdutosPage() {
  return (
    <Suspense fallback={
      <div className="flex justify-center py-10">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    }>
      <ProdutosContent />
    </Suspense>
  );
}
