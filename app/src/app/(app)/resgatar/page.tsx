"use client";

import { createClient } from "@/lib/supabase-browser";
import { useState } from "react";

type Resgate = {
  valor_informado: number;
  desconto_calculado: number;
  cliente_novo: boolean;
  produto: string | null;
};

export default function ResgatarPage() {
  const [codigo, setCodigo] = useState("");
  const [pin, setPin] = useState("");
  const [valor, setValor] = useState("");
  const [produto, setProduto] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  const [resgate, setResgate] = useState<Resgate | null>(null);
  const supabase = createClient();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setResgate(null);
    setLoading(true);

    const valorNum = parseFloat(valor.replace(",", "."));
    if (isNaN(valorNum) || valorNum <= 0) {
      setErro("Informe um valor válido");
      setLoading(false);
      return;
    }

    const { data, error } = await supabase.rpc("resgatar_cupom", {
      p_codigo: codigo.trim(),
      p_pin: pin,
      p_valor: valorNum,
      p_produto: produto.trim() || null,
    });

    if (error) {
      setErro(error.message);
      setLoading(false);
      return;
    }

    if (!data.ok) {
      setErro(data.erro);
      setLoading(false);
      return;
    }

    setResgate(data.resgate);
    setLoading(false);
  }

  function formatBRL(n: number) {
    return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  if (resgate) {
    return (
      <div className="space-y-6 text-center">
        <div className="text-5xl">🎉</div>
        <h1 className="text-xl font-bold text-gray-900">Cupom resgatado!</h1>
        <div className="bg-white rounded-lg border p-6 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Valor da compra</span>
            <span className="text-gray-900 font-medium">
              {formatBRL(resgate.valor_informado)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Desconto</span>
            <span className="text-green-700 font-bold text-lg">
              −{formatBRL(resgate.desconto_calculado)}
            </span>
          </div>
          {resgate.produto && (
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Produto</span>
              <span className="text-gray-900">{resgate.produto}</span>
            </div>
          )}
          {resgate.cliente_novo && (
            <p className="text-xs text-green-600 bg-green-50 rounded-full py-1 px-3 inline-block">
              ⭐ Primeira compra nesta loja!
            </p>
          )}
        </div>
        <button
          onClick={() => {
            setResgate(null);
            setCodigo("");
            setPin("");
            setValor("");
            setProduto("");
          }}
          className="text-sm text-green-600 hover:underline"
        >
          Resgatar outro cupom
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-gray-900">Resgatar cupom</h1>
      <p className="text-sm text-gray-500">
        Peça o PIN ao atendente da loja e informe o valor da compra.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="text"
          placeholder="Código do cupom"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.toUpperCase())}
          required
          maxLength={10}
          className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 font-mono tracking-widest text-center text-lg"
        />
        <input
          type="password"
          inputMode="numeric"
          placeholder="PIN da loja (4 dígitos)"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          required
          maxLength={4}
          className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 text-center tracking-[0.5em] text-lg"
        />
        <input
          type="text"
          inputMode="decimal"
          placeholder="Valor da compra (R$)"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          required
          className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
        />
        <input
          type="text"
          placeholder="Produto (opcional)"
          value={produto}
          onChange={(e) => setProduto(e.target.value)}
          className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
        />

        {erro && (
          <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">
            {erro}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition"
        >
          {loading ? "Validando..." : "Resgatar"}
        </button>
      </form>
    </div>
  );
}
