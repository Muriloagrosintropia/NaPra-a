"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";

type Anunciante = {
  id: string;
  nome: string;
  categoria: string;
  percentual_desconto: number;
};

type Cupom = {
  id: string;
  codigo: string;
  percentual_desconto: number;
  status: string;
};

export default function LojasPage() {
  const [lojas, setLojas] = useState<Anunciante[]>([]);
  const [emitindo, setEmitindo] = useState<string | null>(null);
  const [cupomGerado, setCupomGerado] = useState<Cupom | null>(null);
  const [erro, setErro] = useState("");
  const supabase = createClient();

  useEffect(() => {
    supabase
      .from("anunciante")
      .select("id, nome, categoria, percentual_desconto")
      .eq("ativo", true)
      .order("nome")
      .then(({ data }) => {
        if (data) setLojas(data);
      });
  }, []);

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

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-gray-900">Lojas da comunidade</h1>

      {erro && (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">
          {erro}
        </div>
      )}

      {cupomGerado && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center space-y-2">
          <p className="text-sm text-green-700">Cupom gerado!</p>
          <p className="text-2xl font-mono font-bold text-green-900 tracking-widest">
            {cupomGerado.codigo}
          </p>
          <p className="text-sm text-green-600">
            {cupomGerado.percentual_desconto}% de desconto
          </p>
          <button
            onClick={() => setCupomGerado(null)}
            className="text-xs text-gray-400 hover:text-gray-600"
          >
            Fechar
          </button>
        </div>
      )}

      {lojas.length === 0 ? (
        <p className="text-gray-500 text-sm">Nenhuma loja disponível</p>
      ) : (
        <div className="space-y-3">
          {lojas.map((loja) => (
            <div
              key={loja.id}
              className="bg-white rounded-lg border p-4 flex items-center justify-between"
            >
              <div>
                <p className="font-medium text-gray-900">{loja.nome}</p>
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
          ))}
        </div>
      )}
    </div>
  );
}
