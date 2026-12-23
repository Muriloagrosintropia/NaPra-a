import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type Resumo = {
  receita_simulada: number;
  receita_real: number;
  cupons_emitidos: number;
  cupons_resgatados: number;
  cupons_expirados: number;
  taxa_resgate: number;
  anunciantes_ativos: number;
  clientes_total: number;
  clientes_resgataram: number;
  leads: number;
  recorrentes: number;
  valor_movimentado: number;
};

type AnuncianteRow = {
  nome: string;
  categoria: string;
  email?: string | null;
  telefone?: string | null;
  cupons_emitidos: number;
  resgates: number;
  receita_simulada: number;
  ativo: boolean;
};

type ClienteRow = {
  nome: string;
  telefone: string;
  email?: string | null;
  comunidade?: string | null;
  cupons_emitidos: number;
  cupons_resgatados: number;
};

function fmt(v: number) {
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
}

function labelPeriodo(mesInicio: string, mesFim: string) {
  const nomes = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  function f(m: string) {
    const [a, mm] = m.split("-");
    return `${nomes[parseInt(mm) - 1]}/${a}`;
  }
  return mesInicio === mesFim ? f(mesFim) : `${f(mesInicio)} a ${f(mesFim)}`;
}

export async function exportarRelatorioPDF({
  resumo,
  anunciantes,
  clientes,
  mesInicio,
  mesFim,
}: {
  resumo: Resumo;
  anunciantes: AnuncianteRow[];
  clientes: ClienteRow[];
  mesInicio: string;
  mesFim: string;
}) {
  const doc = new jsPDF();
  const w = doc.internal.pageSize.getWidth();
  let y = 15;

  // Cabeçalho
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("NaPraça — Relatório de Resultados", w / 2, y, { align: "center" });
  y += 8;
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(`Período: ${labelPeriodo(mesInicio, mesFim)}`, w / 2, y, { align: "center" });
  y += 5;
  const agora = new Date();
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(`Gerado em ${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`, w / 2, y, { align: "center" });
  doc.setTextColor(0);
  y += 10;

  // Resumo financeiro
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text("Resumo financeiro", 14, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    theme: "grid",
    headStyles: { fillColor: [34, 120, 60], fontSize: 10 },
    styles: { fontSize: 10 },
    head: [["Indicador", "Valor"]],
    body: [
      ["Receita simulada", `R$ ${fmt(resumo.receita_simulada)}`],
      ["Receita real", `R$ ${fmt(resumo.receita_real)}`],
      ["Valor movimentado (c/ desconto)", `R$ ${fmt(resumo.valor_movimentado)}`],
      ["Cupons emitidos", String(resumo.cupons_emitidos)],
      ["Cupons resgatados", String(resumo.cupons_resgatados)],
      ["Cupons expirados", String(resumo.cupons_expirados)],
      ["Taxa de resgate", `${resumo.taxa_resgate}%`],
      ["Anunciantes ativos", String(resumo.anunciantes_ativos)],
      ["Clientes total", String(resumo.clientes_total)],
      ["Clientes que resgataram", String(resumo.clientes_resgataram)],
      ["Leads (novos)", String(resumo.leads)],
      ["Recorrentes", String(resumo.recorrentes)],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  // Anunciantes
  if (anunciantes.length > 0) {
    if (y > 240) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.text(`Anunciantes (${anunciantes.length})`, 14, y);
    y += 2;

    autoTable(doc, {
      startY: y,
      theme: "grid",
      headStyles: { fillColor: [34, 120, 60], fontSize: 9 },
      styles: { fontSize: 8 },
      head: [["Nome", "Categoria", "Contato", "Cupons", "Resgates", "Receita sim.", "Status"]],
      body: anunciantes.map((a) => [
        a.nome,
        a.categoria,
        a.email || a.telefone || "—",
        String(a.cupons_emitidos),
        String(a.resgates),
        `R$ ${fmt(a.receita_simulada)}`,
        a.ativo ? "Ativo" : "Inativo",
      ]),
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  // Clientes
  if (clientes.length > 0) {
    if (y > 240) { doc.addPage(); y = 15; }
    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.text(`Clientes (${clientes.length})`, 14, y);
    y += 2;

    autoTable(doc, {
      startY: y,
      theme: "grid",
      headStyles: { fillColor: [34, 120, 60], fontSize: 9 },
      styles: { fontSize: 8 },
      head: [["Nome", "Telefone", "Email", "Comunidade", "Cupons", "Resgates"]],
      body: clientes.map((c) => [
        c.nome,
        c.telefone,
        c.email || "—",
        c.comunidade || "—",
        String(c.cupons_emitidos),
        String(c.cupons_resgatados),
      ]),
    });
  }

  // Rodapé em todas as páginas
  const totalPages = (doc as any).getNumberOfPages() as number;
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text("NaPraça — Plataforma de cupons comunitários", 14, doc.internal.pageSize.getHeight() - 8);
    doc.text(`Página ${i} de ${totalPages}`, w - 14, doc.internal.pageSize.getHeight() - 8, { align: "right" });
  }

  const periodo = labelPeriodo(mesInicio, mesFim).replace(/\//g, "-").replace(/ /g, "_");
  const filename = `napraca_relatorio_${periodo}.pdf`;

  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isIOS) {
    window.open(url, "_blank");
  } else {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }
}
