"use client";

import { createClient } from "@/lib/supabase-browser";
import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";

const CATEGORIAS = [
  "Alimentação",
  "Arte e Cultura",
  "Beleza e Estética",
  "Educação",
  "Esportes",
  "Manutenção e Reparos",
  "Pets",
  "Saúde e Bem-estar",
  "Serviços Domésticos",
  "Turismo e Hospedagem",
];

export default function CadastroAnunciantePage() {
  const [logado, setLogado] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [authErro, setAuthErro] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState("");
  const [descricao, setDescricao] = useState("");
  const [telefone, setTelefone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [endereco, setEndereco] = useState("");
  const [erro, setErro] = useState("");
  const [processando, setProcessando] = useState(false);
  const [pin, setPin] = useState("");
  const [sucesso, setSucesso] = useState(false);
  const [aceitouTermos, setAceitouTermos] = useState(false);

  const supabase = createClient();
  const router = useRouter();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setLogado(!!data.user);
    });
  }, []);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthErro("");
    setAuthLoading(true);

    // Tenta login primeiro
    const { error: loginErr } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (!loginErr) {
      setLogado(true);
      setAuthLoading(false);
      return;
    }

    // Se não conseguiu login, tenta criar conta
    const { error: signupErr } = await supabase.auth.signUp({ email, password: senha });
    if (signupErr) {
      setAuthErro(signupErr.message);
      setAuthLoading(false);
      return;
    }

    // Tenta login de novo após signup
    const { error: login2Err } = await supabase.auth.signInWithPassword({ email, password: senha });
    if (login2Err) {
      setAuthErro("Conta criada. Verifique seu e-mail para confirmar, depois faça login.");
      setAuthLoading(false);
      return;
    }

    setLogado(true);
    setAuthLoading(false);
  }

  async function handleCadastro(e: React.FormEvent) {
    e.preventDefault();
    if (!aceitouTermos) {
      setErro("Você precisa aceitar os termos para continuar.");
      return;
    }
    setErro("");
    setProcessando(true);

    const { data, error } = await supabase.rpc("cadastrar_anunciante", {
      p_nome: nome,
      p_categoria: categoria,
      p_descricao: descricao,
      p_telefone: telefone || null,
      p_instagram: instagram || null,
      p_endereco: endereco || null,
    });

    if (error) {
      setErro(error.message);
      setProcessando(false);
      return;
    }

    if (!data.ok) {
      setErro(data.erro || "Erro ao cadastrar");
      setProcessando(false);
      return;
    }

    setPin(data.pin);
    setSucesso(true);
    setProcessando(false);
  }

  if (logado === null) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (sucesso) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="bg-white border-b">
          <div className="max-w-2xl mx-auto px-4 h-14 flex items-center">
            <Image src="/logo.svg" alt="NaPraça" width={130} height={35} />
          </div>
        </header>
        <main className="max-w-lg mx-auto px-4 py-10 space-y-6">
          <div className="bg-green-50 border border-green-200 rounded-xl p-6 text-center space-y-4">
            <div className="text-4xl">🎉</div>
            <h1 className="text-2xl font-bold text-gray-900">Cadastro realizado!</h1>
            <p className="text-gray-600">Seu estabelecimento <strong>{nome}</strong> está ativo no NaPraça.</p>

            <div className="bg-white rounded-lg border-2 border-green-300 p-4 space-y-2">
              <p className="text-sm text-gray-500 font-medium">Seu PIN exclusivo</p>
              <p className="text-4xl font-mono font-bold text-green-900 tracking-[0.3em]">{pin}</p>
              <p className="text-xs text-red-500 font-medium">
                Guarde este PIN! Ele é usado para validar os cupons dos seus clientes.
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
              <strong>Período de teste:</strong> 3 meses grátis a partir de hoje. Após este período, o plano é de R$ 49,90/mês.
            </div>
          </div>

          <div className="text-center space-y-3">
            <Link
              href="/painel/produtos"
              className="inline-block w-full py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition text-center"
            >
              Adicionar meus produtos
            </Link>
            <Link
              href="/painel"
              className="inline-block text-green-600 text-sm font-medium hover:underline"
            >
              Ir para o painel
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/anunciar" className="flex items-center gap-3">
            <span className="text-gray-400 text-lg">←</span>
            <Image src="/logo.svg" alt="NaPraça" width={130} height={35} />
          </Link>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-8 space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-bold text-gray-900">Cadastrar meu negócio</h1>
          <p className="text-sm text-gray-500">Preencha as informações do seu estabelecimento</p>
        </div>

        {/* Auth se não está logado */}
        {!logado && (
          <form onSubmit={handleAuth} className="bg-white rounded-xl border p-6 space-y-4">
            <h2 className="font-semibold text-gray-900">Primeiro, crie sua conta</h2>
            {authErro && (
              <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{authErro}</div>
            )}
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Seu e-mail"
              className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
              required
            />
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Sua senha (mínimo 6 caracteres)"
              minLength={6}
              className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
              required
            />
            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 transition"
            >
              {authLoading ? "Entrando..." : "Continuar"}
            </button>
          </form>
        )}

        {/* Formulário do estabelecimento */}
        {logado && (
          <form onSubmit={handleCadastro} className="bg-white rounded-xl border p-6 space-y-4">
            {erro && (
              <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{erro}</div>
            )}

            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Nome do estabelecimento *</label>
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Restaurante Pé na Areia"
                className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Categoria *</label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              >
                <option value="">Selecione uma categoria</option>
                {CATEGORIAS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Descrição *</label>
              <textarea
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Descreva seu negócio, o que você oferece e o que torna seu estabelecimento especial"
                className="w-full border rounded-lg p-3 text-sm text-gray-900 resize-none h-24 focus:ring-2 focus:ring-green-500 focus:border-transparent"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Telefone</label>
                <input
                  type="tel"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  placeholder="(73) 99999-0000"
                  className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Instagram</label>
                <input
                  type="text"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="@seunegocio"
                  className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Endereço</label>
              <input
                type="text"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                placeholder="Rua, bairro, Serra Grande - BA"
                className="w-full border rounded-lg p-3 text-sm text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>

            <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm text-gray-600">
              <p className="font-medium text-gray-900">Ao se cadastrar, você concorda que:</p>
              <ul className="space-y-1">
                <li>• O período de teste é de <strong>3 meses grátis</strong></li>
                <li>• Após o teste, a mensalidade é de <strong>R$ 49,90/mês</strong></li>
                <li>• O desconto é definido por você em cada produto</li>
                <li>• Cada cliente pode gerar 1 cupom por mês na sua loja</li>
                <li>• O cupom vale 72 horas após ser gerado</li>
              </ul>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={aceitouTermos}
                onChange={(e) => setAceitouTermos(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
              />
              <span className="text-sm text-gray-700">
                Li e aceito as condições de uso da plataforma NaPraça
              </span>
            </label>

            <button
              type="submit"
              disabled={processando || !aceitouTermos}
              className="w-full py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 disabled:opacity-50 transition text-lg"
            >
              {processando ? "Cadastrando..." : "Cadastrar meu negócio"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
