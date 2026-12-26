"use client";

import Link from "next/link";
import Image from "next/image";

export default function AnunciarPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/">
            <Image src="/brand/napraca-logo-horizontal.svg" alt="NaPraça" width={160} height={44} priority />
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
            <div>
              <span className="font-semibold text-gray-900">Só pague quando virar cliente.</span>
              <p className="text-sm text-gray-500 mt-1">Sem mensalidade fixa. 3 meses grátis em Serra Grande.</p>
            </div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 text-gray-500 font-medium">Valor com desconto</th>
                  <th className="text-right py-2 text-gray-500 font-medium">Lead</th>
                  <th className="text-right py-2 text-gray-500 font-medium">Recorrente</th>
                </tr>
              </thead>
              <tbody className="text-gray-700">
                <tr className="border-b">
                  <td className="py-2">Até R$ 100</td>
                  <td className="py-2 text-right">R$ 5,00</td>
                  <td className="py-2 text-right">R$ 2,50</td>
                </tr>
                <tr className="border-b">
                  <td className="py-2">R$ 100 a R$ 300</td>
                  <td className="py-2 text-right">R$ 10,00</td>
                  <td className="py-2 text-right">R$ 5,00</td>
                </tr>
                <tr>
                  <td className="py-2">Acima de R$ 300</td>
                  <td className="py-2 text-right">R$ 15,00</td>
                  <td className="py-2 text-right">R$ 7,50</td>
                </tr>
              </tbody>
            </table>
            <p className="text-xs text-gray-500">A taxa nunca passa de 10% do valor com desconto.</p>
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

      <section className="max-w-2xl mx-auto px-4 pb-12">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <span className="bg-amber-400 text-amber-900 text-xs font-bold px-2.5 py-1 rounded-full">DESTAQUE</span>
            <span className="font-semibold text-gray-900">Apareça no carrossel da página inicial</span>
          </div>
          <p className="text-sm text-gray-600">
            Seu negócio aparece em destaque no carrossel da página principal por <strong>30 dias</strong>.
            Mais visibilidade para atrair novos clientes.
          </p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900">R$ 150</span>
            <span className="text-sm text-gray-500">/ 30 dias</span>
          </div>
          <ul className="text-sm text-gray-600 space-y-1">
            <li className="flex gap-2"><span className="text-amber-600">★</span> Selo &quot;Patrocinado&quot; no carrossel</li>
            <li className="flex gap-2"><span className="text-amber-600">★</span> Rotação aleatória entre até 5 anunciantes</li>
            <li className="flex gap-2"><span className="text-amber-600">★</span> Pagamento via Pix, confirmação em até 48h</li>
          </ul>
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
        <p>NaPraça · Cupons Comunitários</p>
        <p className="mt-1">Serra Grande, Uruçuca-BA</p>
      </footer>
    </div>
  );
}
