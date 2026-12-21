"use client";

import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Comunidade = { id: string; nome: string; cidade: string };

export default function CadastroPage() {
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [comunidades, setComunidades] = useState<Comunidade[]>([]);
  const [comunidadeId, setComunidadeId] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    supabase
      .from("comunidade")
      .select("id, nome, cidade")
      .then(({ data }) => {
        if (data && data.length > 0) {
          setComunidades(data);
          setComunidadeId(data[0].id);
        }
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setLoading(true);

    const { error } = await supabase.from("cliente").insert({
      nome,
      telefone,
      comunidade_id: comunidadeId,
    });

    if (error) {
      if (error.message.includes("telefone_unico")) {
        setErro("Este telefone já está cadastrado");
      } else if (error.message.includes("telefone_formato")) {
        setErro("Telefone inválido. Use um celular com DDD, ex.: 73 99999-0000");
      } else {
        setErro(error.message);
      }
      setLoading(false);
      return;
    }

    router.push("/lojas");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="text-xl font-bold text-gray-900">Complete seu cadastro</h1>
          <p className="text-sm text-gray-500 mt-1">Precisamos de mais alguns dados</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Seu nome"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            required
            className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
          />
          <input
            type="tel"
            placeholder="Celular com DDD (ex.: 73 99999-0000)"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            required
            className="w-full px-4 py-3 border rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
          />

          {comunidades.length > 1 && (
            <select
              value={comunidadeId}
              onChange={(e) => setComunidadeId(e.target.value)}
              className="w-full px-4 py-3 border rounded-lg text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
            >
              {comunidades.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} — {c.cidade}
                </option>
              ))}
            </select>
          )}

          {erro && <p className="text-red-600 text-sm">{erro}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition"
          >
            {loading ? "Salvando..." : "Continuar"}
          </button>
        </form>
      </div>
    </div>
  );
}
