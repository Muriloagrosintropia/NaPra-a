"use client";

import Link from "next/link";
import Image from "next/image";

export default function AnunciarPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/">
            <Image src="/logo.svg" alt="NaPraça" width={160} height={40} priority />
          </Link>
          <Link href="/login" className="px-5 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition">
            Entrar
          </Link>
        </div>
      </header>

      <section className="bg-gradient-to-b from-stone-800 to-stone-900 text-white py-16 px-4">
        <div className="max-w-2xl mx-auto text-center space-y-4">
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight">
            Traga seu negócio para o NaPraça
          </h1>
          <p className="text-stone-300 text-lg">
            Conecte-se com os moradores de Serra Grande. Ofereça cupons de desconto e atraia novos clientes para o seu estabelecimento.
          </p>
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-4 py-12">
        <h2 className="text-xl font-bold text-gray-900 text-center mb-8">Como funciona para o anunciante</h2>
        <div className="grid sm:grid-cols-3 gap-6 text-center">
          <div className="space-y-2">
            <div className="text-3xl">📋</div>
            <h3 className="font-semibold text-gray-900">1. Cadastre seu negócio</h3>
            <p className="text-sm text-gray-500">Preencha as informações do seu estabelecimento, adicione fotos e descreva seus produtos ou serviços.</p>
          </div>
          <div className="space-y-2">
            <div className="text-3xl">🏷️</div>
            <h3 className="font-semibold text-gray-900">2. Defina os descontos</h3>
            <p className="text-sm text-gray-500">Escolha o percentual de desconto para cada produto ou serviço. Você tem controle total.</p>
          </div>
          <div className="space-y-2">
            <div className="text-3xl">📊</div>
            <h3 className="font-semibold text-gray-900">3. Acompanhe os resultados</h3>
            <p className="text-sm text-gray-500">Veja quantos cupons foram gerados, resgatados e o volume de vendas pelo painel.</p>
          </div>
        </div>
      </section>

      <section className="max-w-2xl mx-auto px-4 pb-12">
        <div className="bg-white rounded-xl border p-6 space-y-6">
          <h2 className="text-xl font-bold text-gray-900 text-center">Planos e condições</h2>

          <div className="bg-green-50 border border-green-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="bg-green-600 text-white text-xs font-bold px-2.5 py-1 rounded-full">TESTE GRÁTIS</span>
              <span className="font-semibold text-gray-900">3 meses sem custo</span>
            </div>
            <p className="text-sm text-gray-600">
              Comece a usar o NaPraça gratuitamente por 3 meses. Acesso completo a todas as funcionalidades: perfil, produtos, cupons e painel de resultados.
            </p>
          </div>

          <div className="bg-gray-50 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-900">Após o período de teste</span>
              <span className="text-2xl font-bold text-green-700">R$ 49,90<span className="text-sm font-normal text-gray-500">/mês</span></span>
            </div>
            <p className="text-sm text-gray-600">
              Valor fixo mensal pelo serviço de publicidade e gestão de cupons na plataforma. Sem taxa por cupom, sem surpresas. Cancele quando quiser.
            </p>
          </div>

          <div className="space-y-2 text-sm text-gray-600">
            <h3 className="font-semibold text-gray-900">Regras da plataforma</h3>
            <ul className="space-y-1.5">
              <li className="flex gap-2"><span className="text-green-600">✓</span> Cada cliente pode gerar 1 cupom por loja, por mês</li>
              <li className="flex gap-2"><span className="text-green-600">✓</span> O cupom vale por 72 horas após ser gerado</li>
              <li className="flex gap-2"><span className="text-green-600">✓</span> O desconto é definido por você, produto a produto</li>
              <li className="flex gap-2"><span className="text-green-600">✓</span> O resgate é feito com seu PIN exclusivo, na sua loja</li>
              <li className="flex gap-2"><span className="text-green-600">✓</span> Clientes podem avaliar após o resgate</li>
              <li className="flex gap-2"><span className="text-green-600">✓</span> Você acompanha tudo pelo painel de resultados</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="max-w-2xl mx-auto px-4 pb-16 text-center">
        <Link
          href="/anunciar/cadastro"
          className="inline-block px-10 py-4 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition text-lg"
        >
          Quero anunciar no NaPraça
        </Link>
        <p className="text-sm text-gray-400 mt-3">
          Já tem conta? <Link href="/login" className="text-green-600 hover:underline">Faça login</Link> e acesse seu painel.
        </p>
      </section>

      <footer className="bg-stone-800 text-stone-400 text-sm py-8 px-4 text-center">
        <p>NaPraça · Cupons da sua comunidade</p>
        <p className="mt-1">Serra Grande, Uruçuca-BA</p>
      </footer>
    </div>
  );
}
