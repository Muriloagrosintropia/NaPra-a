"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";

type Anunciante = {
  id: string;
  nome: string;
  categoria: string;
  descricao: string | null;
  logo_url: string | null;
  max_desconto: number;
  nota_media: number;
  total_avaliacoes: number;
  destaque: boolean;
  comunidade: { nome: string; cidade: string };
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

function CardLoja({ loja, origem }: { loja: Anunciante & { origem?: string }; origem?: string }) {
  const isDestaque = !!origem;
  const selo = origem === "pago" ? "Patrocinado" : origem ? "Destaque" : null;
  return (
    <Link
      href={`/loja/${loja.id}`}
      className={`bg-white rounded-xl border hover:shadow-md transition p-5 space-y-3 block relative ${
        isDestaque ? "border-amber-300 ring-1 ring-amber-200" : ""
      }`}
    >
      {selo && (
        <span className="absolute -top-2.5 left-4 bg-amber-400 text-amber-900 text-xs font-bold px-2.5 py-0.5 rounded-full">
          {selo}
        </span>
      )}
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-semibold text-gray-900">{loja.nome}</h3>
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
            <span>({loja.total_avaliacoes})</span>
          </>
        ) : (
          <span>Sem avaliações ainda</span>
        )}
      </div>
    </Link>
  );
}

function CarrosselDestaquesPublic({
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
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-gray-900 text-center">
        Parceiros em destaque
      </h2>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-hide"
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

export default function LandingPage() {
  const [lojas, setLojas] = useState<Anunciante[]>([]);
  const [destaquesList, setDestaquesList] = useState<DestaqueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [categoriaAtiva, setCategoriaAtiva] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    supabase.rpc("listar_anunciantes").then(({ data }) => {
      if (data) setLojas(data as Anunciante[]);
      setLoading(false);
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

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <Image src="/brand/napraca-logo-horizontal.svg" alt="NaPraça" width={160} height={44} priority />
          <div className="flex items-center gap-3">
            <Link
              href="/anunciar"
              className="px-4 py-2 text-stone-700 text-sm font-medium hover:text-green-700 transition"
            >
              Quero anunciar
            </Link>
            <Link
              href="/login"
              className="px-5 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition"
            >
              Entrar
            </Link>
          </div>
        </div>
      </header>

      <section className="bg-gradient-to-b from-stone-800 to-stone-900 text-white py-16 px-4">
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight">
            Descubra os melhores negócios da sua comunidade
          </h1>
          <p className="text-stone-300 text-lg">
            Cupons de desconto exclusivos dos comerciantes e profissionais de Serra Grande.
            Apoie quem está perto de você.
          </p>
          <Link
            href="/login"
            className="inline-block mt-4 px-8 py-3 bg-white text-green-700 font-bold rounded-lg hover:bg-green-50 transition text-lg"
          >
            Quero meus cupons
          </Link>
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-4 py-12">
        <h2 className="text-xl font-bold text-gray-900 text-center mb-8">Como funciona</h2>
        <div className="grid sm:grid-cols-3 gap-6 text-center">
          <div className="space-y-2">
            <div className="text-3xl">📱</div>
            <h3 className="font-semibold text-gray-900">1. Pegue seu cupom</h3>
            <p className="text-sm text-gray-500">Escolha a loja e gere um cupom de desconto grátis. Um por loja, por mês.</p>
          </div>
          <div className="space-y-2">
            <div className="text-3xl">🛍️</div>
            <h3 className="font-semibold text-gray-900">2. Vá até a loja</h3>
            <p className="text-sm text-gray-500">Faça sua compra normalmente. Você tem 72 horas para usar o cupom.</p>
          </div>
          <div className="space-y-2">
            <div className="text-3xl">🎉</div>
            <h3 className="font-semibold text-gray-900">3. Resgate o desconto</h3>
            <p className="text-sm text-gray-500">O atendente digita o PIN e você recebe o desconto na hora.</p>
          </div>
        </div>
      </section>

      {/* Destaques */}
      {destaquesList.length > 0 && (
        <section className="max-w-3xl mx-auto px-4 pb-8">
          <CarrosselDestaquesPublic destaques={destaquesList} CardLoja={CardLoja} />
        </section>
      )}

      {/* Categorias + Lojas */}
      <section className="max-w-3xl mx-auto px-4 pb-16">
        <h2 className="text-xl font-bold text-gray-900 text-center mb-4">
          Conheça os parceiros
        </h2>

        {/* Busca */}
        <div className="relative mb-4">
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

        {/* Filtro de categorias */}
        {categorias.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-4 mb-4 -mx-4 px-4 scrollbar-hide">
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

        {loading ? (
          <div className="flex justify-center py-10">
            <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
          </div>
        ) : lojasFiltradas.length === 0 ? (
          <p className="text-gray-500 text-center">Nenhum parceiro nesta categoria</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {lojasFiltradas.map((loja) => (
              <CardLoja key={loja.id} loja={loja} />
            ))}
          </div>
        )}
      </section>

      {/* CTA Anunciante */}
      <section className="bg-stone-100 py-10 px-4">
        <div className="max-w-2xl mx-auto text-center space-y-3">
          <h2 className="text-lg font-bold text-gray-900">Tem um negócio em Serra Grande?</h2>
          <p className="text-sm text-gray-600">Traga seu estabelecimento para o NaPraça e conecte-se com a comunidade local.</p>
          <Link
            href="/anunciar"
            className="inline-block px-8 py-3 bg-stone-800 text-white font-bold rounded-lg hover:bg-stone-900 transition"
          >
            Quero anunciar
          </Link>
        </div>
      </section>

      <footer className="bg-stone-800 text-stone-400 text-sm py-8 px-4 text-center space-y-3">
        <Image src="/brand/napraca-logo-horizontal-negativo.svg" alt="NaPraça" width={120} height={33} className="mx-auto mb-2" />
        <p>Cupons Comunitários</p>
        <p>Serra Grande, Uruçuca-BA</p>
        <a
          href="https://wa.me/5562984507993?text=Ol%C3%A1%2C%20quero%20saber%20mais%20sobre%20o%20NaPra%C3%A7a"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-green-400 hover:text-green-300 transition"
        >
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
          Fale conosco pelo WhatsApp
        </a>
      </footer>
    </div>
  );
}
