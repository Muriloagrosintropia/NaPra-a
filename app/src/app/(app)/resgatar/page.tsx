"use client";

import { createClient } from "@/lib/supabase-browser";
import { useState, useEffect } from "react";
import Link from "next/link";

type Destaque = {
  id: string;
  nome: string;
  categoria: string;
  percentual_desconto: number;
  nota_media: number;
  total_avaliacoes: number;
};

type ResgateSucesso = {
  resgate_id: string;
  produto_nome: string;
  produto_preco: number;
  desconto_percentual: number;
  desconto_valor: number;
  valor_final: number;
  anunciante_id: string;
  anunciante_nome: string;
  pontos_ganhos: number;
  mudas_geradas: number;
};

function Estrelas({
  nota,
  interativa,
  onChange,
}: {
  nota: number;
  interativa?: boolean;
  onChange?: (n: number) => void;
}) {
  return (
    <span className={interativa ? "text-2xl" : "text-sm"}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={`${i <= Math.round(nota) ? "text-yellow-500" : "text-gray-300"} ${
            interativa ? "cursor-pointer" : ""
          }`}
          onClick={() => interativa && onChange?.(i)}
        >
          ★
        </span>
      ))}
    </span>
  );
}

function formatarPreco(preco: number) {
  return preco.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

export default function ResgatarPage() {
  const [etapa, setEtapa] = useState<"form" | "sucesso">("form");
  const [codigo, setCodigo] = useState("");
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [processando, setProcessando] = useState(false);
  const [resgate, setResgate] = useState<ResgateSucesso | null>(null);

  const [notaAvaliacao, setNotaAvaliacao] = useState(0);
  const [comentario, setComentario] = useState("");
  const [avaliacaoEnviada, setAvaliacaoEnviada] = useState(false);
  const [enviandoAvaliacao, setEnviandoAvaliacao] = useState(false);

  const [destaques, setDestaques] = useState<Destaque[]>([]);

  const supabase = createClient();

  useEffect(() => {
    supabase
      .from("anunciante")
      .select("id, nome, categoria, percentual_desconto, nota_media, total_avaliacoes")
      .eq("ativo", true)
      .eq("destaque", true)
      .order("nota_media", { ascending: false })
      .limit(6)
      .then(({ data }) => {
        if (data) setDestaques(data as Destaque[]);
      });
  }, []);

  async function handleResgatar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setProcessando(true);

    const { data, error } = await supabase.rpc("resgatar_cupom", {
      p_codigo: codigo,
      p_pin: pin,
    });

    if (error) {
      setErro(error.message);
      setProcessando(false);
      return;
    }

    if (!data.ok) {
      setErro(data.erro);
      setProcessando(false);
      return;
    }

    const { data: loja } = await supabase
      .from("anunciante")
      .select("nome")
      .eq("id", data.resgate.anunciante_id)
      .single();

    setResgate({
      resgate_id: data.resgate.id,
      produto_nome: data.produto_nome,
      produto_preco: data.produto_preco,
      desconto_percentual: data.desconto_percentual,
      desconto_valor: data.desconto_valor,
      valor_final: data.valor_final,
      anunciante_id: data.resgate.anunciante_id,
      anunciante_nome: loja?.nome ?? "Loja",
      pontos_ganhos: data.pontos_ganhos || 0,
      mudas_geradas: data.mudas_geradas || 0,
    });
    setEtapa("sucesso");
    setProcessando(false);
  }

  async function enviarAvaliacao() {
    if (!resgate || notaAvaliacao === 0) return;
    setEnviandoAvaliacao(true);

    await supabase.rpc("avaliar_resgate", {
      p_resgate_id: resgate.resgate_id,
      p_nota: notaAvaliacao,
      p_comentario: comentario || null,
    });

    setAvaliacaoEnviada(true);
    setEnviandoAvaliacao(false);
  }

  if (etapa === "sucesso" && resgate) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl border p-6 space-y-4">
          <div className="text-center space-y-1">
            <div className="text-4xl">✅</div>
            <h1 className="text-xl font-bold text-gray-900">Cupom resgatado!</h1>
            <p className="text-sm text-gray-500">{resgate.anunciante_nome}</p>
          </div>

          <div className="bg-gray-50 rounded-lg p-4 space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Produto/Serviço</span>
              <span className="font-medium text-gray-900">{resgate.produto_nome}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Valor original</span>
              <span className="text-gray-900">R$ {formatarPreco(resgate.produto_preco)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Desconto ({resgate.desconto_percentual}%)</span>
              <span className="text-green-600 font-medium">- R$ {formatarPreco(resgate.desconto_valor)}</span>
            </div>
            <div className="border-t pt-3 flex justify-between">
              <span className="font-bold text-gray-900">Você paga</span>
              <span className="text-xl font-bold text-green-700">R$ {formatarPreco(resgate.valor_final)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border p-6 space-y-4">
          {!avaliacaoEnviada ? (
            <>
              <h2 className="font-semibold text-gray-900 text-center">
                Como foi sua experiência?
              </h2>
              <div className="flex justify-center">
                <Estrelas nota={notaAvaliacao} interativa onChange={setNotaAvaliacao} />
              </div>
              {notaAvaliacao > 0 && (
                <>
                  <textarea
                    value={comentario}
                    onChange={(e) => setComentario(e.target.value)}
                    placeholder="Deixe um comentário (opcional)"
                    className="w-full border rounded-lg p-3 text-sm resize-none h-20 focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                  <button
                    onClick={enviarAvaliacao}
                    disabled={enviandoAvaliacao}
                    className="w-full py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition"
                  >
                    {enviandoAvaliacao ? "Enviando..." : "Enviar avaliação"}
                  </button>
                </>
              )}
            </>
          ) : (
            <div className="text-center space-y-2">
              <div className="text-3xl">🙏</div>
              <p className="font-semibold text-gray-900">Obrigado pela avaliação!</p>
              <p className="text-sm text-gray-500">
                Sua opinião ajuda outros membros da comunidade.
              </p>
            </div>
          )}
        </div>

        {resgate.pontos_ganhos > 0 && (
          <div className="bg-green-50 rounded-xl border border-green-200 p-6 text-center space-y-2">
            <p className="text-3xl font-bold text-green-700">+{resgate.pontos_ganhos}</p>
            <p className="text-sm font-medium text-green-800">pontos ganhos neste resgate</p>
            <Link href="/pontos" className="text-xs text-green-600 hover:underline">
              Ver meus pontos
            </Link>
          </div>
        )}

        {resgate.mudas_geradas > 0 && (
          <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-6 text-center space-y-2">
            <p className="text-3xl">🌱</p>
            <p className="text-lg font-bold text-emerald-800">
              +{resgate.mudas_geradas} {resgate.mudas_geradas === 1 ? "muda garantida" : "mudas garantidas"}!
            </p>
            <p className="text-sm text-emerald-700">
              Graças aos descontos acumulados, mais uma árvore nativa será plantada.
            </p>
            <Link href="/agrofloresta" className="text-xs text-emerald-600 hover:underline">
              Acompanhar o programa
            </Link>
          </div>
        )}

        <div className="bg-gradient-to-b from-green-50 to-white rounded-xl border border-green-100 p-6 text-center space-y-2">
          <div className="text-3xl">💚</div>
          <h2 className="font-bold text-gray-900">Obrigado por apoiar o comércio local!</h2>
          <p className="text-sm text-gray-500">
            Cada cupom resgatado fortalece a economia da nossa comunidade.
          </p>
        </div>

        {destaques.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-gray-900 text-center">
              Conheça também
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {destaques
                .filter((d) => d.id !== resgate.anunciante_id)
                .slice(0, 4)
                .map((d) => (
                  <Link
                    key={d.id}
                    href={`/loja/${d.id}`}
                    className="bg-white rounded-lg border border-amber-200 p-4 space-y-2 block hover:shadow-md transition"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-medium text-gray-900">{d.nome}</p>
                        <p className="text-xs text-gray-500">{d.categoria}</p>
                      </div>
                      <span className="bg-green-100 text-green-800 text-xs font-bold px-2 py-0.5 rounded-full">
                        {d.percentual_desconto}% OFF
                      </span>
                    </div>
                    {d.total_avaliacoes > 0 && (
                      <div className="flex items-center gap-1 text-sm">
                        <Estrelas nota={d.nota_media} />
                        <span className="text-gray-400 text-xs">({d.total_avaliacoes})</span>
                      </div>
                    )}
                  </Link>
                ))}
            </div>
          </div>
        )}

        <div className="text-center space-y-3">
          <button
            onClick={() => {
              setEtapa("form");
              setCodigo("");
              setPin("");
              setErro("");
              setResgate(null);
              setNotaAvaliacao(0);
              setComentario("");
              setAvaliacaoEnviada(false);
            }}
            className="w-full py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition text-lg"
          >
            Resgatar outro cupom
          </button>
          <Link href="/lojas" className="text-green-600 text-sm font-medium hover:underline block">
            Ver todas as lojas
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-bold text-gray-900">Resgatar cupom</h1>

      {erro && (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{erro}</div>
      )}

      <form onSubmit={handleResgatar} className="bg-white rounded-xl border p-6 space-y-5">
        <div className="space-y-1">
          <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
            <span className="bg-green-600 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold">
              1
            </span>
            Código do cupom
          </label>
          <input
            type="text"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            placeholder="Ex: A1B2C3D4E5"
            className="w-full border rounded-lg p-3 font-mono text-lg tracking-widest uppercase focus:ring-2 focus:ring-green-500 focus:border-transparent"
            required
          />
        </div>

        <div className="space-y-1">
          <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
            <span className="bg-green-600 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold">
              2
            </span>
            PIN da loja
          </label>
          <p className="text-xs text-gray-400">Peça ao atendente o PIN de 4 dígitos</p>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            placeholder="0000"
            className="w-full border rounded-lg p-3 font-mono text-lg tracking-[0.5em] text-center focus:ring-2 focus:ring-green-500 focus:border-transparent"
            required
          />
        </div>

        <button
          type="submit"
          disabled={processando || !codigo || pin.length < 4}
          className="w-full py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 disabled:opacity-50 transition text-lg"
        >
          {processando ? "Validando..." : "Resgatar desconto"}
        </button>
      </form>
    </div>
  );
}
