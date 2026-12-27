# diff-merge-studio

Ferramenta estatica e offline para comparacao de textos, refinamento por palavras, merge 3-way interativo e exportacao de patches no formato Unified Diff. Todo o processamento ocorre no navegador via JavaScript puro, sem dependencias externas.

## Recursos

- **Algoritmo Myers O(ND):** calcula o script minimo de edicao linha a linha com suporte a normalizacao para ignorar espacos extras e diferenca de maiusculas/minusculas.
- **Refinamento por palavras:** linhas alteradas sao tokenizadas e comparadas novamente com Myers para destacar apenas os trechos inseridos ou removidos dentro da linha.
- **Modos Split e Unified:** alterne entre visualizacao lado a lado e coluna unica com numeracao de linhas original e modificada.
- **Minimapa de hunks:** barra lateral clicavel que salta diretamente para cada bloco de alteracao.
- **Carregamento local:** suporte a drag-and-drop e `FileReader` com limite de 2 MB por arquivo.
- **Merge 3-Way:** compara Base, Local e Remoto, aplica automaticamente mudancas nao conflitantes (ou identicas em ambos os lados) e apresenta cartoes clicaveis para resolver cada conflito (**Usar Local**, **Usar Remoto** ou **Manter Ambos**).
- **Exportacao de patch:** gera cabecalhos padrao `---`, `+++` e `@@ -a,b +c,d @@` com contexto configuravel (1, 3 ou 5 linhas).

## Fluxo de uso

### Split e Unified

1. Cole o texto nas caixas **Original** e **Modificado** ou arraste arquivos locais sobre elas.
2. Marque **Ignorar espacos** ou **Ignorar caixa** se quiser comparar apenas conteudo logico.
3. Alterne entre **Split** e **Unified** conforme o tamanho da tela.
4. Clique nas faixas coloridas do minimapa a direita para navegar entre os hunks.

### Merge 3-Way

1. Abra a aba **Merge 3-Way**.
2. Preencha **Base** (versao comum), **Local** e **Remoto** e clique em **Executar Merge 3-Way**.
3. Alteracoes disjuntas ou identicas aparecem marcadas como aplicadas automaticamente.
4. Para cada conflito pendente, escolha **Usar Local**, **Usar Remoto** ou **Manter Ambos**.
5. O painel **Resultado consolidado** e atualizado em tempo real; conflitos ainda nao decididos exibem marcadores `<<<<<<< LOCAL`, `=======` e `>>>>>>> REMOTO`.

### Aplicando o arquivo .patch gerado

Baixe `changes.patch` com **Baixar .patch** e aplique em um repositorio local com `git apply` ou `patch`:

```bash
git apply --check changes.patch
git apply changes.patch
```

Ou usando o utilitario POSIX `patch`:

```bash
patch -p1 < changes.patch
```

## Execucao local

Abra `index.html` no navegador ou sirva a pasta:

```bash
python3 -m http.server 8000
```

## Publicacao na Vercel e GitHub Pages

O arquivo `vercel.json` na raiz ja configura Content Security Policy estrita (`default-src 'self'`, `script-src 'self'`, `style-src 'self'`), HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP e CORP.

Para publicar na Vercel:

1. Importe o repositorio no painel da Vercel (Framework Preset: `Other`, Output Directory: `.`).
2. Ou execute via CLI: `vercel --prod`.

Para GitHub Pages, configure a publicacao apontando para a branch principal e pasta raiz (`/`).

## Verificacao

```bash
python3 tests/verify.py
```

## Licenca

MIT License — Copyright (c) 2026 Carlos.
