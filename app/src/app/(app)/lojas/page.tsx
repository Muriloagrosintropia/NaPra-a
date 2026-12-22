"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState, useMemo } from "react";

type Anunciante = {
  id: string;
  nome: string;
  categoria: string;
  descricao: string | null;
  percentual_desconto: number;
  nota_media: number;
  total_avaliacoes: number;
  destaque: boolean;
};

type Cupom = {
  id: string;
  codigo: string;
  percentual_desconto: number;
  status: string;
  emitido_em: string;
};

function Estrelas({ nota }: { nota: number }) {
  return (
    <span className="text-sm">
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= Math.round(nota) ? "text-yellow-500" : "text-gray-300"}>
          ★
        </span>
      ))}
    </span>
  );
}

function tempoRestante(emitidoEm: string): string {
  const expira = new Date(emitidoEm).getTime() + 72 * 60 * 60 * 1000;
  const agora = Date.now();
  const diff = expira - agora;
  if (diff <= 0) return "Expirado";
  const h = Math.floor(diff / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return `${h}h${m.toString().padStart(2, "0")}min restantes`;
}

export default function LojasPage() {
  const [lojas, setLojas] = useState<Anunciante[]>([]);
  const [emitindo, setEmitindo] = useState<string | null>(null);
  const [cupomGerado, setCupomGerado] = useState<Cupom | null>(null);
  const [erro, setErro] = useState("");
  const [categoriaAtiva, setCategoriaAtiva] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    supabase
      .from("anunciante")
      .select("id, nome, categoria, descricao, percentual_desconto, nota_media, total_avaliacoes, destaque")
      .eq("ativo", true)
      .order("nome")
      .then(({ data }) => {
        if (data) setLojas(data as Anunciante[]);
      });
  }, []);

  const categorias = useMemo(() => {
    const cats = [...new Set(lojas.map((l) => l.categoria))];
    cats.sort((a, b) => a.localeCompare(b, "pt-BR"));
    return cats;
  }, [lojas]);

  const destaques = useMemo(
    () => lojas.filter((l) => l.destaque),
    [lojas]
  );

  const lojasFiltradas = useMemo(
    () =>
      categoriaAtiva
        ? lojas.filter((l) => l.categoria === categoriaAtiva)
        : lojas,
    [lojas, categoriaAtiva]
  );

  async function emitir(lojaId: string) {
    setEmitindo(lojaId);
    setErro("");
    setCupomGerado(null);

    const { data, error } = await supabase.rpc("emitir_cupom", {
      p_anunciante_id: lojaId,
    });

    if (error) {
      setErro(error.message);
      setEmitindo(null);
      return;
    }

    setCupomGerado(data);
    setEmitindo(null);
  }

  function CardLoja({ loja, destaque }: { loja: Anunciante; destaque?: boolean }) {
    return (
      <div
        className={`bg-white rounded-xl border p-4 space-y-3 relative ${
          destaque ? "border-amber-300 ring-1 ring-amber-200" : ""
        }`}
      >
        {destaque && (
          <span className="absolute -top-2.5 left-4 bg-amber-400 text-amber-900 text-xs font-bold px-2.5 py-0.5 rounded-full">
            Destaque
          </span>
        )}
        <div className="flex items-start justify-between">
          <div className="space-y-0.5">
            <p className="font-semibold text-gray-900">{loja.nome}</p>
            <p className="text-sm text-gray-500">{loja.categoria}</p>
          </div>
          <button
            onClick={() => emitir(loja.id)}
            disabled={emitindo === loja.id}
            className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition shrink-0"
          >
            {emitindo === loja.id ? "..." : `${loja.percentual_desconto}% OFF`}
          </button>
        </div>
        {loja.descricao && (
          <p className="text-sm text-gray-600 line-clamp-2">{loja.descricao}</p>
        )}
        <div className="flex items-center gap-2 text-sm text-gray-500">
          {loja.total_avaliacoes > 0 ? (
            <>
              <Estrelas nota={loja.nota_media} />
              <span>{loja.nota_media}</span>
              <span className="text-gray-400">({loja.total_avaliacoes})</span>
            </>
          ) : (
            <span className="text-gray-400">Sem avaliações ainda</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-gray-900">Lojas da comunidade</h1>

      {erro && (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">
          {erro}
        </div>
      )}

      {cupomGerado && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-5 text-center space-y-3">
          <p className="text-sm text-green-700 font-medium">Cupom gerado!</p>
          <p className="text-2xl font-mono font-bold text-green-900 tracking-widest">
            {cupomGerado.codigo}
          </p>
          <p className="text-sm text-green-600">
            {cupomGerado.percentual_desconto}% de desconto
          </p>
          <p className="text-xs text-amber-600 font-medium">
            ⏰ {tempoRestante(cupomGerado.emitido_em)}
          </p>
          <p className="text-xs text-gray-400">
            Vá até a loja e use a aba &quot;Resgatar&quot; para validar
          </p>
          <button
            onClick={() => setCupomGerado(null)}
            className="text-xs text-gray-400 hover:text-gray-600"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Destaques */}
      {destaques.length > 0 && !categoriaAtiva && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-amber-700 uppercase tracking-wide">
            Parceiros em destaque
          </h2>
          {destaques.map((loja) => (
            <CardLoja key={loja.id} loja={loja} destaque />
          ))}
        </div>
      )}

      {/* Filtro de categorias */}
      {categorias.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
          <button
            onClick={() => setCategoriaAtiva(null)}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium transition ${
              categoriaAtiva === null
                ? "bg-green-600 text-white"
                : "bg-white text-gray-600 border hover:bg-gray-50"
            }`}
          >
            Todas
          </button>
          {categorias.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoriaAtiva(cat === categoriaAtiva ? null : cat)}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium transition ${
                categoriaAtiva === cat
                  ? "bg-green-600 text-white"
                  : "bg-white text-gray-600 border hover:bg-gray-50"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {lojasFiltradas.length === 0 ? (
        <p className="text-gray-500 text-sm">Nenhuma loja nesta categoria</p>
      ) : (
        <div className="space-y-3">
          {lojasFiltradas.map((loja) => (
            <CardLoja key={loja.id} loja={loja} />
          ))}
        </div>
      )}
    </div>
  );
}
