"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";

type CupomComLoja = {
  id: string;
  codigo: string;
  status: string;
  mes_ref: string;
  percentual_desconto: number;
  anunciante: { nome: string };
};

const statusLabel: Record<string, { text: string; color: string }> = {
  ativo: { text: "Disponível", color: "bg-green-100 text-green-800" },
  validado: { text: "Usado", color: "bg-gray-100 text-gray-500" },
  expirado: { text: "Expirado", color: "bg-red-100 text-red-700" },
};

export default function CuponsPage() {
  const [cupons, setCupons] = useState<CupomComLoja[]>([]);
  const supabase = createClient();

  useEffect(() => {
    supabase
      .from("cupom")
      .select("id, codigo, status, mes_ref, percentual_desconto, anunciante(nome)")
      .order("criado_em", { ascending: false })
      .then(({ data }) => {
        if (data) setCupons(data as unknown as CupomComLoja[]);
      });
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
            return (
              <div key={c.id} className="bg-white rounded-lg border p-4 space-y-2">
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
                <div className="flex items-center justify-between">
                  <p className="font-mono text-lg tracking-widest text-gray-700">
                    {c.codigo}
                  </p>
                  <p className="text-sm text-gray-500">
                    {c.percentual_desconto}% · {mesFormatado(c.mes_ref)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
