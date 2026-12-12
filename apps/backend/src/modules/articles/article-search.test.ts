import test from "node:test";
import assert from "node:assert/strict";
import { passages, lexicalVector, searchPassages, citedOrNull } from "./article-search";

test("retrieve relevant accented terms and preserve page identity", () => {
  const records = passages([
    {page:2,text:"A salinidade do manguezal varia com as marés e influencia a distribuição das plantas."},
    {page:5,text:"Aves de montanha migram no inverno e buscam sementes."}
  ]).map((p,ordinal) => ({article_id:"test",title:"Artigo de teste",ordinal,page:p.page,body:p.body,lexical_vector:p.vector}));
  assert.equal(lexicalVector("marés").length,384);
  assert.deepEqual(lexicalVector("marés"),lexicalVector("mares"));
  assert.deepEqual(searchPassages("Como salinidade do manguezal varia?",records).map(x=>x.page),[2]);
  assert.deepEqual(searchPassages("temperatura do oceano polar",records),[]);
});

test("do not accept output without an available source citation", () => {
  assert.equal(citedOrNull("Muda com a maré [1].",[1]),"Muda com a maré [1].");
  assert.equal(citedOrNull("Muda com a maré.",[1]),null);
  assert.equal(citedOrNull("Muda com a maré [2].",[1]),null);
});
