"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Nav } from "@/components/nav";

type Loja = {
  id: string;
  nome: string;
  categoria: string;
  descricao: string | null;
  logo_url: string | null;
  percentual_desconto: number;
  nota_media: number;
  total_avaliacoes: number;
  telefone: string | null;
  instagram: string | null;
  endereco: string | null;
};

type Produto = {
  id: string;
  nome: string;
  descricao: string | null;
  preco: number | null;
  percentual_desconto: number | null;
  foto_url: string | null;
};

type Avaliacao = {
  id: string;
  nota: number;
  comentario: string | null;
  criado_em: string;
};

function Estrelas({ nota }: { nota: number }) {
  return (
    <span>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= Math.round(nota) ? "text-yellow-500" : "text-gray-300"}>
          ★
        </span>
      ))}
    </span>
  );
}

function CopiaCodigo({ codigo }: { codigo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(codigo);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}
      className="inline-flex items-center gap-2 mx-auto"
    >
      <span className="text-3xl font-mono font-bold text-green-900 tracking-widest">
        {codigo}
      </span>
      <span className="text-gray-400 hover:text-gray-600 transition">
        {copiado ? (
          <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
        ) : (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
        )}
      </span>
    </button>
  );
}

function formatarPreco(preco: number) {
  return preco.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

export default function LojaContent({ id }: { id: string }) {
  const [loja, setLoja] = useState<Loja | null>(null);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [avaliacoes, setAvaliacoes] = useState<Avaliacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [logado, setLogado] = useState(false);
  const [emitindo, setEmitindo] = useState<string | null>(null);
  const [cupomGerado, setCupomGerado] = useState<{ codigo: string; produto_nome: string; produto_preco: number; percentual_desconto: number } | null>(null);
  const [erro, setErro] = useState("");
  const supabase = createClient();

  useEffect(() => {
    if (!id) return;

    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setLogado(true);
    });

    Promise.all([
      supabase.from("anunciante").select("*").eq("id", id).eq("ativo", true).single(),
      supabase.from("anunciante_produto").select("*").eq("anunciante_id", id).eq("ativo", true).order("nome"),
      supabase.from("avaliacao").select("id, nota, comentario, criado_em").eq("anunciante_id", id).order("criado_em", { ascending: false }).limit(20),
    ]).then(([lojaRes, prodRes, avalRes]) => {
      if (lojaRes.data) setLoja(lojaRes.data as Loja);
      if (prodRes.data) setProdutos(prodRes.data);
      if (avalRes.data) setAvaliacoes(avalRes.data);
      setLoading(false);
    });
  }, [id]);

  async function gerarCupom(produto: Produto) {
    if (!loja) return;
    setEmitindo(produto.id);
    setErro("");
    setCupomGerado(null);

    const { data, error } = await supabase.rpc("emitir_cupom", {
      p_anunciante_id: loja.id,
      p_produto_id: produto.id,
    });

    if (error) {
      setErro(error.message);
      setEmitindo(null);
      return;
    }

    setCupomGerado({
      codigo: data.codigo,
      produto_nome: produto.nome,
      produto_preco: produto.preco ?? 0,
      percentual_desconto: data.percentual_desconto,
    });
    setEmitindo(null);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!loja) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4">
        <p className="text-gray-500">Loja não encontrada</p>
        <Link href="/" className="text-green-600 hover:underline">Voltar</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {logado ? (
        <Nav />
      ) : (
        <header className="bg-white border-b">
          <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-3">
              <span className="text-gray-400 text-lg">←</span>
              <Image src="/logo.svg" alt="NaPraça" width={130} height={35} />
            </Link>
            <Link href="/login" className="text-sm text-green-600 font-medium hover:underline">
              Entrar
            </Link>
          </div>
        </header>
      )}

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-8">
        {/* Perfil da loja */}
        <div className="bg-white rounded-xl border p-6 space-y-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{loja.nome}</h1>
            <p className="text-sm text-gray-500">{loja.categoria}</p>
          </div>

          {loja.descricao && <p className="text-gray-700">{loja.descricao}</p>}

          <div className="flex flex-wrap gap-4 text-sm text-gray-600">
            {loja.endereco && (
              <span className="flex items-center gap-1">📍 {loja.endereco}</span>
            )}
            {loja.instagram && (
              <a
                href={`https://instagram.com/${loja.instagram.replace("@", "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-green-600 hover:underline"
              >
                📸 {loja.instagram}
              </a>
            )}
            {loja.telefone && (
              <a href={`tel:${loja.telefone}`} className="flex items-center gap-1 text-green-600 hover:underline">
                📞 {loja.telefone}
              </a>
            )}
          </div>

          {loja.total_avaliacoes > 0 && (
            <div className="flex items-center gap-2">
              <Estrelas nota={loja.nota_media} />
              <span className="text-sm text-gray-600">
                {loja.nota_media} ({loja.total_avaliacoes} {loja.total_avaliacoes === 1 ? "avaliação" : "avaliações"})
              </span>
            </div>
          )}
        </div>

        {/* Erros */}
        {erro && (
          <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{erro}</div>
        )}

        {/* Cupom gerado */}
        {cupomGerado && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-green-700 font-medium">Cupom gerado para:</p>
            <p className="font-semibold text-gray-900">{cupomGerado.produto_nome}</p>
            <p className="text-sm text-gray-600">
              R$ {formatarPreco(cupomGerado.produto_preco)} com {cupomGerado.percentual_desconto}% de desconto
            </p>
            <CopiaCodigo codigo={cupomGerado.codigo} />
            <p className="text-xs text-gray-400">
              Vá até a loja e use a aba &quot;Resgatar&quot; para validar com este código
            </p>
            <button
              onClick={() => setCupomGerado(null)}
              className="text-xs text-gray-400 hover:text-gray-600"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Produtos com botão de cupom */}
        {produtos.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Produtos e serviços</h2>
            <div className="space-y-3">
              {produtos.map((p) => (
                <div key={p.id} className="bg-white rounded-lg border p-4 flex items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <p className="font-medium text-gray-900">{p.nome}</p>
                    {p.descricao && <p className="text-sm text-gray-500 line-clamp-2">{p.descricao}</p>}
                    <div className="flex items-baseline gap-2 flex-wrap">
                      {p.preco != null && (
                        <p className="text-sm font-medium text-gray-900">
                          R$ {formatarPreco(p.preco)}
                        </p>
                      )}
                      {(p.percentual_desconto ?? loja.percentual_desconto) > 0 && (
                        <span className="bg-green-100 text-green-800 text-xs font-bold px-2 py-0.5 rounded-full">
                          {p.percentual_desconto ?? loja.percentual_desconto}% OFF
                        </span>
                      )}
                      {p.preco != null && (p.percentual_desconto ?? loja.percentual_desconto) > 0 && (
                        <p className="text-xs text-green-600 font-medium">
                          com cupom: R$ {formatarPreco(p.preco * (1 - (p.percentual_desconto ?? loja.percentual_desconto) / 100))}
                        </p>
                      )}
                    </div>
                  </div>
                  {logado ? (
                    <button
                      onClick={() => gerarCupom(p)}
                      disabled={emitindo === p.id}
                      className="shrink-0 px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition"
                    >
                      {emitindo === p.id ? "..." : "Gerar cupom"}
                    </button>
                  ) : (
                    <Link
                      href="/login"
                      className="shrink-0 px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition"
                    >
                      Gerar cupom
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Avaliações */}
        {avaliacoes.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Avaliações</h2>
            <div className="space-y-3">
              {avaliacoes.map((a) => (
                <div key={a.id} className="bg-white rounded-lg border p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <Estrelas nota={a.nota} />
                    <span className="text-xs text-gray-400">
                      {new Date(a.criado_em).toLocaleDateString("pt-BR")}
                    </span>
                  </div>
                  {a.comentario && <p className="text-sm text-gray-700">{a.comentario}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
