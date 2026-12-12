import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

export async function readArticlePdf(file: File) {
  if (!file.name.toLowerCase().endsWith(".pdf") || file.size > 5 * 1024 * 1024) {
    throw new Error("Selecione um PDF de até 5 MB.");
  }
  const buffer = await file.arrayBuffer();
  if (new TextDecoder().decode(buffer.slice(0, 5)) !== "%PDF-") throw new Error("O arquivo selecionado não é um PDF válido.");
  const task = getDocument({data: new Uint8Array(buffer), disableFontFace: true, useSystemFonts: false});
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 60) throw new Error("O PDF deve ter até 60 páginas.");
    let length = 0;
    const pages: { page: number; text: string }[] = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const pdfPage = await pdf.getPage(page);
      const result = await pdfPage.getTextContent();
      const text = result.items.map(item => "str" in item ? item.str : "").join(" ").replace(/\s+/g, " ").trim();
      pdfPage.cleanup();
      length += text.length;
      if (text.length > 24_000 || length > 90_000) throw new Error("O PDF tem texto demais para esta versão. Envie um artigo menor.");
      if (text) pages.push({page,text});
    }
    if (!pages.length) throw new Error("O PDF não tem texto selecionável. Arquivos digitalizados ainda não têm OCR.");
    return {pageCount:pdf.numPages,pages};
  } finally {
    await task.destroy();
  }
}
