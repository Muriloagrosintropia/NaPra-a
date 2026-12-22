"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";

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

export default function LojaContent({ id }: { id: string }) {
  const [loja, setLoja] = useState<Loja | null>(null);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [avaliacoes, setAvaliacoes] = useState<Avaliacao[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    if (!id) return;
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
      <header className="bg-white border-b">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/">
            <Image src="/logo.svg" alt="NaPraça" width={130} height={35} />
          </Link>
          <Link href="/login" className="text-sm text-green-600 font-medium hover:underline">
            Entrar
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-8">
        <div className="bg-white rounded-xl border p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-gray-900">{loja.nome}</h1>
              <p className="text-sm text-gray-500">{loja.categoria}</p>
            </div>
            <span className="bg-green-100 text-green-800 text-lg font-bold px-4 py-2 rounded-full shrink-0">
              {loja.percentual_desconto}% OFF
            </span>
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

          <Link
            href="/login"
            className="inline-block px-6 py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition"
          >
            Quero meu cupom de {loja.percentual_desconto}%
          </Link>
        </div>

        {produtos.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Produtos e serviços</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {produtos.map((p) => (
                <div key={p.id} className="bg-white rounded-lg border p-4 space-y-1">
                  <p className="font-medium text-gray-900">{p.nome}</p>
                  {p.descricao && <p className="text-sm text-gray-500">{p.descricao}</p>}
                  {p.preco && (
                    <p className="text-sm font-medium text-green-700">
                      R$ {p.preco.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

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
