"use client";

import { useState } from "react";
import Link from "next/link";

const WHATSAPP = "5562984507993";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP}?text=Ol%C3%A1%2C%20preciso%20de%20ajuda%20com%20o%20NaPra%C3%A7a`;

type FAQ = { pergunta: string; resposta: string };

const faqCliente: FAQ[] = [
  {
    pergunta: "Como funciona o cupom?",
    resposta:
      "Você escolhe uma loja, seleciona o produto com desconto e gera um cupom. Ele vale por 72 horas. Na hora da compra, você mostra o código do cupom e o lojista valida com o PIN dele.",
  },
  {
    pergunta: "Quantos cupons posso gerar por mês?",
    resposta:
      "Você pode gerar 1 cupom por loja por mês. Depois de resgatado, você só poderá gerar outro cupom naquela loja no mês seguinte.",
  },
  {
    pergunta: "O cupom expirou, posso gerar outro?",
    resposta:
      "Sim. Se o cupom expirou sem ser usado (passou das 72 horas), você pode gerar um novo para a mesma loja no mesmo mês.",
  },
  {
    pergunta: "Preciso pagar para usar o NaPraça?",
    resposta:
      "Não. O uso é totalmente gratuito para clientes. Você se cadastra, gera cupons e aproveita os descontos sem nenhum custo.",
  },
  {
    pergunta: "Como resgato meu cupom?",
    resposta:
      "Na hora da compra, acesse 'Resgatar' no menu, digite o código do cupom e o PIN da loja (o lojista informa). O desconto é aplicado na hora.",
  },
  {
    pergunta: "Esqueci minha senha, o que faço?",
    resposta:
      "Na tela de login, clique em 'Esqueci minha senha'. Você receberá um e-mail para redefinir.",
  },
];

const faqAnunciante: FAQ[] = [
  {
    pergunta: "Como cadastro meu negócio?",
    resposta:
      "Acesse 'Quero anunciar' na página inicial, crie sua conta e preencha as informações do estabelecimento. Você recebe um PIN exclusivo para validar os cupons dos clientes.",
  },
  {
    pergunta: "Quanto custa anunciar no NaPraça?",
    resposta:
      "Os primeiros 3 meses são grátis (período de teste). Depois, a cobrança é por resgate: R$ 2 (produtos até R$ 50), R$ 4 (até R$ 150), R$ 7 (até R$ 500) ou R$ 12 (acima de R$ 500). Você só paga quando o cliente realmente usa o cupom.",
  },
  {
    pergunta: "Como defino o desconto dos meus produtos?",
    resposta:
      "No seu painel, acesse 'Meus produtos', adicione cada produto com nome, preço e o percentual de desconto que você quer oferecer (de 1% a 50%).",
  },
  {
    pergunta: "O que é o PIN e como uso?",
    resposta:
      "O PIN é um código de 4 dígitos que você recebeu ao se cadastrar. Quando um cliente vier resgatar um cupom, ele vai precisar do PIN para confirmar. Você informa o PIN ao cliente na hora da compra.",
  },
  {
    pergunta: "Onde vejo meus resultados?",
    resposta:
      "No menu, clique em 'Painel'. Lá você vê cupons emitidos, resgates, clientes novos, vendas com cupom, quanto deve pagar ao NaPraça e sua avaliação.",
  },
  {
    pergunta: "Posso desativar meu estabelecimento temporariamente?",
    resposta:
      "Entre em contato conosco pelo WhatsApp que desativamos seu perfil. Seus dados ficam salvos para quando quiser voltar.",
  },
];

function Accordion({ items }: { items: FAQ[] }) {
  const [aberto, setAberto] = useState<number | null>(null);

  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="bg-white rounded-xl border overflow-hidden">
          <button
            onClick={() => setAberto(aberto === i ? null : i)}
            className="w-full text-left px-4 py-3 flex items-center justify-between gap-3"
          >
            <span className="text-sm font-medium text-gray-900">{item.pergunta}</span>
            <span className={`text-gray-400 transition-transform ${aberto === i ? "rotate-180" : ""}`}>
              ▾
            </span>
          </button>
          {aberto === i && (
            <div className="px-4 pb-4 text-sm text-gray-600 leading-relaxed">
              {item.resposta}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function AjudaPage() {
  const [aba, setAba] = useState<"cliente" | "anunciante">("cliente");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-gray-900">Ajuda</h1>
        <Link href="/lojas" className="text-green-600 hover:underline text-sm font-medium">
          ← Voltar
        </Link>
      </div>

      {/* Abas */}
      <div className="flex gap-2">
        <button
          onClick={() => setAba("cliente")}
          className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition ${
            aba === "cliente"
              ? "bg-green-600 text-white"
              : "bg-white text-gray-600 border hover:bg-gray-50"
          }`}
        >
          Sou cliente
        </button>
        <button
          onClick={() => setAba("anunciante")}
          className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition ${
            aba === "anunciante"
              ? "bg-green-600 text-white"
              : "bg-white text-gray-600 border hover:bg-gray-50"
          }`}
        >
          Sou anunciante
        </button>
      </div>

      {/* FAQ */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
          Perguntas frequentes
        </h2>
        <Accordion items={aba === "cliente" ? faqCliente : faqAnunciante} />
      </div>

      {/* WhatsApp */}
      <div className="bg-green-50 border border-green-200 rounded-xl p-5 space-y-3 text-center">
        <p className="text-sm text-gray-700">
          Não encontrou o que procurava? Fale com a gente:
        </p>
        <a
          href={WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition text-base"
        >
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
          Falar pelo WhatsApp
        </a>
      </div>
    </div>
  );
}
