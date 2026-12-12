import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { fetchWithTimeout } from "../services/api/client";
import "./article-library.css";

type Article = { id: string; title: string; pageCount: number };
type Answer = { mode:"insufficient"|"excerpts"|"llm"; answer:string; sources:{ id:number; title:string; page:number; excerpt:string }[] };
const fixedApi = (import.meta.env.VITE_API_BASE_URL ?? "/api/v1").replace(/\/+$/, "");

async function libraryRequest<T>(key: string, path = "", method = "GET", body?: unknown): Promise<T> {
  const response = await fetchWithTimeout(fixedApi + "/articles" + path, {
    method, cache: "no-store", redirect: "error",
    headers: {"Authorization":"Bearer " + key, ...(body ? {"Content-Type":"application/json"} : {})},
    body: body ? JSON.stringify(body) : undefined
  }, 30_000);
  if (response.status === 204) return undefined as T;
  const payload = await response.json() as { error?:{message?:string} };
  if (!response.ok) throw new Error(response.status === 413 ? "O texto extraído excede o limite de envio." : payload.error?.message || "Não foi possível acessar a biblioteca.");
  return payload as T;
}

export function ArticleLibraryPage() {
  const [key,setKey] = useState("");
  const [session,setSession] = useState<{ key:string; modelEnabled:boolean }|null>(null);
  const [articles,setArticles] = useState<Article[]>([]);
  const [file,setFile] = useState<File|null>(null);
  const [title,setTitle] = useState("");
  const [question,setQuestion] = useState("");
  const [model,setModel] = useState(false);
  const [answer,setAnswer] = useState<Answer|null>(null);
  const [deleteId,setDeleteId] = useState<string|null>(null);
  const [busy,setBusy] = useState("");
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");

  async function perform(label:string, work:()=>Promise<void>) {
    setBusy(label); setError(""); setNotice("");
    try { await work(); }
    catch (err) { setError(err instanceof Error ? err.message : "Algo deu errado. Tente novamente."); }
    finally { setBusy(""); }
  }

  async function unlock(event:FormEvent) {
    event.preventDefault();
    await perform("Abrindo biblioteca…",async()=>{
      const currentKey=key.trim();
      const result=await libraryRequest<{data:Article[];modelEnabled:boolean}>(currentKey);
      setArticles(result.data); setSession({key:currentKey,modelEnabled:result.modelEnabled}); setKey("");
    });
  }

  async function upload(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !file) return;
    const form=event.currentTarget;
    await perform("Lendo e indexando o artigo…",async()=>{
      const { readArticlePdf }=await import("./article-pdf");
      const parsed=await readArticlePdf(file);
      const data=await libraryRequest<{data:{duplicate:boolean}}>(session.key,"","POST",{title:title.trim() || file.name.slice(0,160),...parsed});
      const list=await libraryRequest<{data:Article[]}>(session.key);
      setArticles(list.data); setTitle(""); setFile(null); form.reset();
      setNotice(data.data.duplicate ? "Este artigo já está na biblioteca." : "Artigo pronto para consulta.");
    });
  }

  function lock() {
    setSession(null); setArticles([]); setAnswer(null); setFile(null); setTitle(""); setQuestion(""); setModel(false);
    setDeleteId(null); setError(""); setNotice("");
  }

  async function ask(event:FormEvent) {
    event.preventDefault();
    if (!session) return;
    setAnswer(null);
    await perform("Buscando evidências…",async()=>{
      const result=await libraryRequest<{data:Answer}>(session.key,"/ask","POST",{question,useModel:model});
      setAnswer(result.data);
    });
  }

  return <main className="article-library">
    <Link to="/ecology">← Voltar à simulação</Link>
    <header><p>Pesquisa · SARA</p><h1>Biblioteca de artigos</h1>
      <p>Envie um PDF, faça uma pergunta e confira de qual página veio cada trecho.</p></header>
    {busy && <p role="status">{busy}</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {!session ? <form onSubmit={unlock} className="article-panel">
      <h2>Acesso restrito</h2>
      <label>Chave da biblioteca<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)} required /></label>
      <button disabled={!!busy}>Abrir biblioteca</button>
    </form> : <>
      <button type="button" disabled={!!busy} onClick={lock}>Bloquear biblioteca</button>
      <div className="article-library__grid">
        <section className="article-panel"><h2>Adicionar artigo</h2>
          <p>PDF com texto selecionável, até 5 MB e 60 páginas. O navegador extrai o texto; o servidor guarda os trechos e as páginas, não o arquivo original.</p>
          <form onSubmit={upload}>
            <label>Arquivo PDF<input type="file" accept="application/pdf,.pdf" required onChange={e=>setFile(e.target.files?.[0] ?? null)} /></label>
            <label>Título (opcional)<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} /></label>
            <button disabled={!!busy || !file}>Indexar artigo</button>
          </form>
          <h2>Artigos ({articles.length}/20)</h2>
          {!articles.length && <p>Nenhum artigo indexado.</p>}
          <ul>{articles.map(article=><li key={article.id}>
            <strong>{article.title}</strong> · {article.pageCount} pág.
            {deleteId===article.id ? <div>
              <button type="button" disabled={!!busy} onClick={()=>void perform("Removendo artigo…",async()=>{
                await libraryRequest(session.key,"/"+article.id,"DELETE");
                setArticles(current=>current.filter(a=>a.id!==article.id)); setDeleteId(null); setAnswer(null); setNotice("Artigo e trechos removidos.");
              })}>Confirmar remoção</button>{" "}
              <button type="button" onClick={()=>setDeleteId(null)}>Cancelar</button>
            </div> : <button type="button" disabled={!!busy} onClick={()=>setDeleteId(article.id)} aria-label={"Remover " + article.title}>Remover</button>}
          </li>)}</ul>
        </section>
        <section className="article-panel"><h2>Perguntar aos artigos</h2>
          <form onSubmit={ask}>
            <label>Pergunta<textarea value={question} onChange={e=>setQuestion(e.target.value)} required minLength={5} maxLength={500} placeholder="Ex.: O que o artigo diz sobre a salinidade do manguezal?" /></label>
            {session.modelEnabled && <label className="article-consent"><input type="checkbox" checked={model} onChange={e=>setModel(e.target.checked)} />
              Permitir que esta pergunta e os trechos recuperados sejam enviados ao modelo configurado.</label>}
            <button disabled={!!busy || !articles.length}>Buscar evidências</button>
          </form>
          {answer && <div aria-live="polite"><h3>{answer.mode==="llm" ? "Resposta da IA" : "Resultado da busca"}</h3>
            <p className="article-answer">{answer.answer}</p>
            {!!answer.sources.length && <ol>{answer.sources.map(source=><li key={source.id}>
              <strong>{source.title} · p. {source.page}</strong><blockquote>{source.excerpt}</blockquote>
            </li>)}</ol>}
          </div>}
        </section>
      </div>
    </>}
  </main>;
}
