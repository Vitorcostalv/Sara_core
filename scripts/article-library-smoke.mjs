import assert from "node:assert/strict";

function fixturePdf() {
  const stream = "BT /F1 12 Tf 50 710 Td (Mangrove salinity changes with the tide. Salt tolerant plants are common here.) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((value, i) => {
    const offset = pdf.length;
    pdf += (i + 1) + " 0 obj\n" + value + "\nendobj\n";
    return offset;
  });
  const xref = pdf.length;
  pdf += "xref\n0 6\n0000000000 65535 f \n" + offsets.map(n => String(n).padStart(10, "0") + " 00000 n \n").join("");
  pdf += "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return Buffer.from(pdf);
}

export async function checkPrivateArticles(page, web, api, key) {
  assert.equal(new URL(api).hostname, "127.0.0.1");
  for (const [suffix, method] of [["","GET"],["","POST"],["/ask","POST"]]) {
    const response = await fetch(api + "/articles" + suffix, {method});
    assert.equal(response.status, 401);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  }
  await page.goto(web + "/artigos");
  await page.getByLabel("Chave da biblioteca").fill(key);
  await page.getByRole("button", { name: "Abrir biblioteca" }).click();
  await page.getByLabel("Arquivo PDF").setInputFiles({name:"artigo-demo.pdf",mimeType:"application/pdf",buffer:fixturePdf()});
  await page.getByRole("button",{name:"Indexar artigo"}).click();
  await page.getByText("Artigo pronto para consulta.").waitFor();
  await page.getByLabel("Pergunta").fill("Mangrove salinity tide");
  await page.getByRole("button",{name:"Buscar evidências"}).click();
  await page.getByText("artigo-demo.pdf · p. 1",{exact:true}).waitFor();
  await page.getByText("Mangrove salinity changes with the tide.",{exact:false}).waitFor();
  await page.getByLabel("Pergunta").fill("Qual a altitude da montanha nevada?");
  await page.getByRole("button",{name:"Buscar evidências"}).click();
  await page.getByText("Não encontrei evidência suficiente nos artigos da biblioteca.").waitFor();
  await page.getByRole("button",{name:"Remover artigo-demo.pdf"}).click();
  await page.getByRole("button",{name:"Confirmar remoção"}).click();
  await page.getByText("Nenhum artigo indexado.").waitFor();
  console.log("PASS: private articles, PDF upload, page citations, insufficient evidence, deletion");
}
