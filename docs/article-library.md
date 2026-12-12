# Biblioteca privada de artigos

MVP em `/artigos`. Aceita PDF textual de até 5 MB e 60 páginas; o PDF é processado no navegador e o original não é guardado. O PostgreSQL persiste texto paginado, título e vetores lexicais determinísticos (feature hashing, não embeddings semânticos). O índice de termos seleciona candidatos para o ranqueamento por similaridade. Limite de 20 artigos por instalação, 240 trechos por artigo. Sem OCR.

## Ativação em ambiente isolado

1. Use uma base PostgreSQL de teste separada da produção e aplique as migrações com `npm run db:migrate --workspace @sara/backend`.
2. Configure no servidor `SARA_ARTICLE_LIBRARY_KEY` com 32 caracteres aleatórios ou mais. Não use variável VITE nem commit a chave. A chave concede leitura e escrita da biblioteca; compartilhe só com mantenedores. A página não persiste a chave.
3. Mantenha `SARA_ARTICLE_ALLOW_LLM` desativada por padrão. Se ativar explicitamente, confira o modelo configurado no ambiente e os direitos de envio dos textos: o modelo recebe a pergunta e até quatro trechos, apenas quando o usuário marca a opção. Sem permissão, sem evidências ou quando o modelo indisponível, a biblioteca não inventa uma síntese.
4. Não carregue artigos confidenciais ou sem autorização de uso. Remover o artigo apaga seus trechos do banco ativo; não altera backups do provedor. As páginas citadas são as do PDF, contadas a partir de 1. IDs de fonte são verificados, mas o conteúdo da resposta ainda deve ser conferido no artigo.
