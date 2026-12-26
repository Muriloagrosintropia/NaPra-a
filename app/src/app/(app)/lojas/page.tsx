"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import Link from "next/link";

type Anunciante = {
  id: string;
  nome: string;
  categoria: string;
  descricao: string | null;
  max_desconto: number;
  nota_media: number;
  total_avaliacoes: number;
  destaque: boolean;
};

type DestaqueItem = Anunciante & { origem: string };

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

function CarrosselDestaques({
  destaques,
  CardLoja,
}: {
  destaques: DestaqueItem[];
  CardLoja: React.ComponentType<{ loja: DestaqueItem; origem?: string }>;
}) {
  const [atual, setAtual] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const ir = useCallback(
    (idx: number) => {
      const next = ((idx % destaques.length) + destaques.length) % destaques.length;
      setAtual(next);
      scrollRef.current?.children[next]?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    },
    [destaques.length]
  );

  useEffect(() => {
    if (destaques.length <= 1) return;
    timerRef.current = setInterval(() => ir(atual + 1), 20000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [atual, destaques.length, ir]);

  function handleScroll() {
    if (!scrollRef.current) return;
    const container = scrollRef.current;
    const cardWidth = container.children[0]?.clientWidth ?? 1;
    const idx = Math.round(container.scrollLeft / cardWidth);
    if (idx !== atual) setAtual(idx);
  }

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-amber-700 uppercase tracking-wide">
        Parceiros em destaque
      </h2>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-hide -mx-4 px-4 pt-3"
      >
        {destaques.map((loja) => (
          <div key={loja.id} className="snap-center shrink-0 w-full">
            <CardLoja loja={loja} origem={loja.origem} />
          </div>
        ))}
      </div>
      {destaques.length > 1 && (
        <div className="flex justify-center gap-2">
          {destaques.map((_, i) => (
            <button
              key={i}
              onClick={() => ir(i)}
              className={`w-2 h-2 rounded-full transition ${
                i === atual ? "bg-amber-500" : "bg-gray-300"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function LojasPage() {
  const [lojas, setLojas] = useState<Anunciante[]>([]);
  const [destaquesList, setDestaquesList] = useState<DestaqueItem[]>([]);
  const [busca, setBusca] = useState("");
  const [categoriaAtiva, setCategoriaAtiva] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    supabase.rpc("listar_anunciantes").then(({ data }) => {
      if (data) setLojas(data as Anunciante[]);
    });
    supabase.rpc("destaques_ativos").then(({ data }) => {
      if (data) setDestaquesList(data as DestaqueItem[]);
    });
  }, []);

  const categorias = useMemo(() => {
    const cats = [...new Set(lojas.map((l) => l.categoria))];
    cats.sort((a, b) => a.localeCompare(b, "pt-BR"));
    return cats;
  }, [lojas]);


  const lojasFiltradas = useMemo(() => {
    let resultado = lojas;
    if (categoriaAtiva) {
      resultado = resultado.filter((l) => l.categoria === categoriaAtiva);
    }
    if (busca.trim()) {
      const termo = busca.trim().toLowerCase();
      resultado = resultado.filter(
        (l) =>
          l.nome.toLowerCase().includes(termo) ||
          l.categoria.toLowerCase().includes(termo) ||
          (l.descricao && l.descricao.toLowerCase().includes(termo))
      );
    }
    return resultado;
  }, [lojas, categoriaAtiva, busca]);

  function CardLojaDestaque({ loja, origem }: { loja: DestaqueItem; origem?: string }) {
    const selo = origem === "pago" ? "Patrocinado" : "Destaque";
    return (
      <Link
        href={`/loja/${loja.id}`}
        className="bg-white rounded-xl border border-amber-300 ring-1 ring-amber-200 p-4 space-y-3 block hover:shadow-md transition relative"
      >
        <span className="absolute -top-2.5 left-4 bg-amber-400 text-amber-900 text-xs font-bold px-2.5 py-0.5 rounded-full">
          {selo}
        </span>
        <div className="flex items-start justify-between">
          <div className="space-y-0.5">
            <p className="font-semibold text-gray-900">{loja.nome}</p>
            <p className="text-sm text-gray-500">{loja.categoria}</p>
          </div>
          <span className="bg-green-100 text-green-800 text-sm font-bold px-3 py-1 rounded-full shrink-0">
            Até {loja.max_desconto}%
          </span>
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
      </Link>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-gray-900">Lojas da comunidade</h1>

      {/* Busca */}
      <div className="relative">
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome, categoria ou descrição..."
          className="w-full border rounded-xl p-3 pl-10 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-green-500 focus:border-transparent"
        />
        <svg className="absolute left-3 top-3.5 h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>

      {/* Destaques — carrossel */}
      {destaquesList.length > 0 && !categoriaAtiva && (
        <CarrosselDestaques destaques={destaquesList} CardLoja={CardLojaDestaque} />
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
            <Link
              key={loja.id}
              href={`/loja/${loja.id}`}
              className="bg-white rounded-xl border p-4 space-y-3 block hover:shadow-md transition"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-0.5">
                  <p className="font-semibold text-gray-900">{loja.nome}</p>
                  <p className="text-sm text-gray-500">{loja.categoria}</p>
                </div>
                <span className="bg-green-100 text-green-800 text-sm font-bold px-3 py-1 rounded-full shrink-0">
                  Até {loja.max_desconto}%
                </span>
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
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
