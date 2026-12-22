"use client";

import { createClient } from "@/lib/supabase-browser";
import { useState } from "react";

type Resgate = {
  id: string;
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
  const [avaliando, setAvaliando] = useState(false);
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState("");
  const [avaliacaoEnviada, setAvaliacaoEnviada] = useState(false);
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

  async function enviarAvaliacao() {
    if (!resgate || nota === 0) return;
    setAvaliando(true);
    await supabase.rpc("avaliar_resgate", {
      p_resgate_id: resgate.id,
      p_nota: nota,
      p_comentario: comentario.trim() || null,
    });
    setAvaliacaoEnviada(true);
    setAvaliando(false);
  }

  function formatBRL(n: number) {
    return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  if (resgate) {
    return (
      <div className="space-y-6 text-center">
        <div className="text-5xl">🎉</div>
        <h1 className="text-xl font-bold text-gray-900">Cupom resgatado!</h1>
        <div className="bg-white rounded-xl border p-6 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Valor da compra</span>
            <span className="text-gray-900 font-medium">
              {formatBRL(resgate.valor_informado)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Seu desconto</span>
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

        {/* Avaliação */}
        {!avaliacaoEnviada ? (
          <div className="bg-white rounded-xl border p-6 space-y-4 text-left">
            <h2 className="font-semibold text-gray-900 text-center">Como foi a experiência?</h2>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <button
                  key={i}
                  onClick={() => setNota(i)}
                  className={`text-3xl transition ${i <= nota ? "text-yellow-500" : "text-gray-300"} hover:text-yellow-400`}
                >
                  ★
                </button>
              ))}
            </div>
            {nota > 0 && (
              <>
                <textarea
                  placeholder="Deixe um comentário (opcional)"
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  rows={2}
                  className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 text-sm resize-none"
                />
                <button
                  onClick={enviarAvaliacao}
                  disabled={avaliando}
                  className="w-full py-2 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition text-sm"
                >
                  {avaliando ? "Enviando..." : "Enviar avaliação"}
                </button>
              </>
            )}
          </div>
        ) : (
          <p className="text-sm text-green-600">✅ Avaliação enviada. Obrigado!</p>
        )}

        <button
          onClick={() => {
            setResgate(null);
            setCodigo("");
            setPin("");
            setValor("");
            setProduto("");
            setNota(0);
            setComentario("");
            setAvaliacaoEnviada(false);
          }}
          className="text-sm text-green-600 hover:underline"
        >
          Resgatar outro cupom
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-bold text-gray-900">Resgatar cupom</h1>
        <p className="text-sm text-gray-500 mt-1">
          Preencha os dados abaixo. O PIN é informado pelo atendente da loja.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Passo 1 */}
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700">
            1. Código do cupom
          </label>
          <p className="text-xs text-gray-400">O código que apareceu quando você gerou o cupom</p>
          <input
            type="text"
            placeholder="Ex.: A3F2B91C4D"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            required
            maxLength={10}
            className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-green-500 font-mono tracking-widest text-center text-lg"
          />
        </div>

        {/* Passo 2 */}
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700">
            2. PIN da loja
          </label>
          <p className="text-xs text-gray-400">Peça os 4 dígitos ao atendente — ele digita aqui no seu celular</p>
          <input
            type="password"
            inputMode="numeric"
            placeholder="• • • •"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            required
            maxLength={4}
            className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-green-500 text-center tracking-[0.5em] text-lg"
          />
        </div>

        {/* Passo 3 */}
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700">
            3. Valor da compra (R$)
          </label>
          <p className="text-xs text-gray-400">O valor total antes do desconto</p>
          <input
            type="text"
            inputMode="decimal"
            placeholder="Ex.: 85,00"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            required
            className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
        </div>

        {/* Passo 4 */}
        <div className="space-y-1">
          <label className="block text-sm font-medium text-gray-700">
            4. O que você comprou? <span className="font-normal text-gray-400">(opcional)</span>
          </label>
          <input
            type="text"
            placeholder="Ex.: aula de yoga, prancha, etc."
            value={produto}
            onChange={(e) => setProduto(e.target.value)}
            className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
        </div>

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
          {loading ? "Validando..." : "Resgatar desconto"}
        </button>
      </form>
    </div>
  );
}
