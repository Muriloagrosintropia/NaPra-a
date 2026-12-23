"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";

type CupomComLoja = {
  id: string;
  codigo: string;
  status: string;
  mes_ref: string;
  percentual_desconto: number;
  emitido_em: string | null;
  produto_nome: string | null;
  produto_preco: number | null;
  anunciante: { nome: string };
};

const statusLabel: Record<string, { text: string; color: string }> = {
  ativo: { text: "Disponível", color: "bg-green-100 text-green-800" },
  validado: { text: "Usado", color: "bg-gray-100 text-gray-500" },
  expirado: { text: "Expirado", color: "bg-red-100 text-red-700" },
};

function tempoRestante(emitidoEm: string): { texto: string; expirado: boolean } {
  const expira = new Date(emitidoEm).getTime() + 72 * 60 * 60 * 1000;
  const diff = expira - Date.now();
  if (diff <= 0) return { texto: "Expirado", expirado: true };
  const h = Math.floor(diff / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return { texto: `${h}h${m.toString().padStart(2, "0")}min restantes`, expirado: false };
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
      className="inline-flex items-center gap-2"
    >
      <span className="font-mono text-lg tracking-widest text-gray-700">{codigo}</span>
      <span className="text-gray-400 hover:text-gray-600 transition">
        {copiado ? (
          <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
        ) : (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
        )}
      </span>
    </button>
  );
}

function formatarPreco(preco: number) {
  return preco.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

export default function CuponsPage() {
  const [cupons, setCupons] = useState<CupomComLoja[]>([]);
  const [, setTick] = useState(0);
  const supabase = createClient();

  useEffect(() => {
    supabase
      .from("cupom")
      .select("id, codigo, status, mes_ref, percentual_desconto, emitido_em, produto_nome, produto_preco, anunciante(nome)")
      .order("criado_em", { ascending: false })
      .then(({ data }) => {
        if (data) setCupons(data as unknown as CupomComLoja[]);
      });
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(interval);
  }, []);

  function mesFormatado(ref: string) {
    const d = new Date(ref + "T12:00:00");
    return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-gray-900">Meus cupons</h1>

      {cupons.length === 0 ? (
        <p className="text-gray-500 text-sm">Nenhum cupom ainda</p>
      ) : (
        <div className="space-y-3">
          {cupons.map((c) => {
            const st = statusLabel[c.status] || statusLabel.ativo;
            const countdown =
              c.status === "ativo" && c.emitido_em
                ? tempoRestante(c.emitido_em)
                : null;
            return (
              <div key={c.id} className="bg-white rounded-xl border p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-gray-900">
                    {c.anunciante?.nome ?? "Loja"}
                  </p>
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${st.color}`}
                  >
                    {st.text}
                  </span>
                </div>

                {c.produto_nome && (
                  <div className="bg-gray-50 rounded-lg px-3 py-2">
                    <p className="text-sm font-medium text-gray-800">{c.produto_nome}</p>
                    {c.produto_preco != null && (
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <p className="text-sm text-gray-500">R$ {formatarPreco(c.produto_preco)}</p>
                        <p className="text-sm font-medium text-green-600">
                          com cupom: R$ {formatarPreco(c.produto_preco * (1 - c.percentual_desconto / 100))}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <CopiaCodigo codigo={c.codigo} />

                  <p className="text-sm text-gray-500">
                    {c.percentual_desconto}% · {mesFormatado(c.mes_ref)}
                  </p>
                </div>
                {countdown && (
                  <p className={`text-xs font-medium ${countdown.expirado ? "text-red-500" : "text-amber-600"}`}>
                    ⏰ {countdown.texto}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
