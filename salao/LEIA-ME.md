# Checklist do Salão (Mettra Checklist)

App da recepção e dos garçons: abertura, turno (com rondas) e fechamento, pendências de clientes, diário do dia, painel do dono e ajustes. Segue o modelo aprovado em `modelo-checklist/`.

## Links

| Quem | Link |
|---|---|
| Equipe do Gabba | `…/salao/?loja=gabba` |
| Equipe da Uau! | `…/salao/?loja=uau` |
| Equipe da Feijuca | `…/salao/?loja=feijuca` |
| Dono (painel) | o mesmo link + `#painel` |
| Dono (ajustes) | o mesmo link + `#ajustes` |
| Demonstração (Mettra) | `…/salao/?loja=demo` (PIN 1234) |
| QR code para imprimir | `…/salao/qr.html` |
| Página de venda | `…/mettra/checklist/` |

Hoje `…` é `https://gabbaheyburger-alt.github.io/-roleta-gabba`. Depois do domínio próprio, vira `https://equipe.grupogabba.com.br`.

Link sem `?loja=`, ou com uma loja que não existe, mostra "Link incompleto". A equipe não consegue trocar de loja.

**PIN no celular:**
- Depois de digitado, o PIN fica guardado só naquela aba do navegador.
- O botão **"Sair da gestão"**, no Painel e nos Ajustes, apaga o PIN e volta para a tela da Equipe. Use sempre que mexer no celular da loja.
- Depois de **15 minutos sem uso** (sem toque nem tecla), o app sai da gestão sozinho e pede o PIN de novo.

## Onde ficam os dados

No Worker **gabba-assistente** da Cloudflare, num banco próprio do salão (Durable Object `SalaoDB`, com SQLite), separado do banco do ponto. Os dados ficam separados por **cliente** e por **loja**:

- cliente `grupo-gabba`: Gabba, Uau! e Feijuca (e as lojas que você criar em Ajustes);
- cliente `demo`: a loja de demonstração, que se apaga e volta ao começo todo dia.

Os nomes da equipe e os telefones das pendências ficam **só no servidor**, nunca no código. O repositório é público.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `salao/index.html`, `app.js`, `estilo.css` | O app (equipe, painel e ajustes) |
| `salao/config.json` | Endereço do servidor |
| `salao/qr.html` | QR code de cada loja para imprimir |
| `assistente/salao.js` | Servidor do salão (banco, PIN, regras de acesso) |
| `assistente/salao-regras.js` | Regras usadas pelo servidor e pelo app (tarefas iniciais, contas do painel) |
| `assistente/worker.js` e `wrangler.jsonc` | Ligam o salão no Worker |
| `assistente/dev/` | Simulador e testes para rodar no computador |
| `mettra/checklist/index.html` | Página de venda |

## Como entra no ar

1. Você aprova e junta o Pull Request na `main`.
2. Sozinhos, sem você fazer nada:
   - o GitHub Pages publica o app em `salao/`;
   - a Cloudflare (Workers Builds) publica o Worker **gabba-assistente** com o banco novo do salão.
3. Confira se o Worker publicou: abra `https://gabba-assistente.gabbaheyburger.workers.dev/` e procure `"salao": true` no texto. Se aparecer `"salao": false`, me avise.

**Primeiro acesso (você, pelo celular):**
1. Abra `…/salao/?loja=gabba#ajustes`.
2. Crie o PIN de 4 números (ele pede duas vezes). O mesmo PIN vale para as três lojas.
3. Em **Pessoas**, cadastre as três:
   - Natasha, como **Recepção**;
   - Jessica, como **Garçom**;
   - Jessy, como **Folguista**.
4. Mande para a equipe o link `…/salao/?loja=gabba`, ou imprima o QR.

Faça o primeiro acesso logo depois de publicar: quem entrar primeiro no Ajustes é quem cria o PIN.

## Testar no computador (antes de publicar)

Na pasta do repositório:

```bash
node assistente/dev/salao-testar.mjs
```

```bash
node assistente/dev/salao-simulador.mjs
```

O segundo comando abre o simulador. Depois abra `http://localhost:8765/salao/?loja=demo` (PIN 1234) ou `?loja=gabba`. No simulador, os dados ficam só em `assistente/dev/salao-simulador.sqlite`.

## Roteiro de teste com 2 celulares

Use a loja de demonstração (`?loja=demo`, PIN 1234) ou o Gabba depois de cadastrar a equipe. Chame de A e B os dois celulares.

1. **Marcar tarefa:** no A, toque em Ana e marque 3 tarefas da Abertura. No B, abra o mesmo link: em até 20 segundos a bolinha da Ana fica amarela (em andamento).
2. **Falta:** no A, toque em "Falta?" numa tarefa, escolha "Quebrado" e escreva uma observação. A tarefa fica amarela.
3. **Ronda:** no B, toque em Bruno > aba Durante > botão grande da ronda. Aparece o horário e "Próxima até…".
4. **Ajuda entre celulares:**
   - No A, Ana > Abertura > seção "Ajudar o colega" > **Ajudei** em "Mesas e cadeiras retiradas do salão".
   - No B, Bruno > Abertura: aparece "Ana disse que ajudou às …. Teve ajuda?". Toque em **Sim, tive ajuda**.
   - No A, a tarefa mostra "confirmado ✓".
5. **Folguista:** no B, toque em Carla e escolha Garçom. No A, a Carla aparece como Garçom.
6. **Enviar:** no A, Ana > Enviar abertura. O app avisa as tarefas que faltam. Toque em "Enviar assim". A bolinha da abertura fica verde nos dois celulares.
7. **Trocar o dono de uma tarefa:**
   - No A, vá em Ajustes (PIN) > Tarefas e troque "Computador e impressora ligados" de Recepção para Garçom.
   - No B, abra Bruno > Abertura: a tarefa passou para ele.
8. **Pendência:**
   - No A, toque em Pendências > + Nova pendência > Crédito de cliente, com cliente e telefone.
   - No B, abra Pendências: ela aparece, com o botão de WhatsApp. Toque em **Dar baixa**.
   - No A, ela sai da lista e aparece em "Resolvidas recentemente".
9. **Diário:**
   - No A, escreva um recado "Só dono/gestor" e outro "Toda a equipe".
   - No B, só o recado da equipe aparece.
   - No Painel (PIN), os dois aparecem, com "só para você" e "para a equipe". Toque em **Li e entendi**.
10. **Sem internet:** ponha o A no modo avião e marque 2 tarefas. Aparece a faixa "Sem internet…". Tire do modo avião e a faixa some. No B, as tarefas aparecem.

## Domínio próprio: equipe.grupogabba.com.br

O objetivo é o site do GitHub Pages abrir em `equipe.grupogabba.com.br`, por exemplo `equipe.grupogabba.com.br/salao/?loja=gabba`.

**Antes de começar, saiba:** o domínio vale para o repositório inteiro, então roleta, bio, ponto e checklist também passam a abrir pelo endereço novo. Os links antigos `gabbaheyburger-alt.github.io/-roleta-gabba/...` **continuam funcionando**: o GitHub redireciona sozinho para o endereço novo.

**Passo 1: descobrir onde o domínio é administrado (pelo celular)**
- Entre no **Registro.br** com a sua conta e toque em `grupogabba.com.br`.
- Veja o campo **"Servidores DNS"**:
  - se mostrar `a.dns.br` e `b.dns.br`, o DNS é do próprio Registro.br: faça o passo 2 lá;
  - se mostrar algo como `ns1.dns-parking.com` ou `hostinger`, o DNS está na Hostinger: faça o passo 2 no painel da Hostinger, em Domínios > DNS / Nameservers.

**Passo 2: criar o apelido (registro CNAME)**
- Na tela de DNS, toque em adicionar registro e preencha:
  - **Tipo:** CNAME
  - **Nome:** `equipe`
  - **Valor / Destino:** `gabbaheyburger-alt.github.io`
  - **TTL:** o padrão
- Salve e espere de 15 minutos a algumas horas.

**Passo 3: avisar o GitHub (pelo celular, no navegador)**
1. Abra `github.com/gabbaheyburger-alt/-roleta-gabba`, toque em **Settings** e depois em **Pages**.
2. Em **Custom domain**, escreva `equipe.grupogabba.com.br` e toque em **Save**.
3. Espere aparecer o aviso verde "DNS check successful".
4. Marque **Enforce HTTPS**. Essa opção pode demorar até 1 hora para liberar.

**Passo 4: conferir**
- Abra `https://equipe.grupogabba.com.br/salao/?loja=gabba`.
- O Worker já aceita pedidos vindos desse endereço: isso entrou neste Pull Request.

## Futuro: domínio da Mettra (sejamettra.com.br)

Nesta etapa, só a documentação. Quando você comprar o domínio:

1. **Página de venda:** pode ficar num repositório separado da Mettra, com GitHub Pages em `sejamettra.com.br`. A página `mettra/checklist/` é copiada para lá.
2. **App dos clientes:** `app.sejamettra.com.br/salao/?c=CODIGO&loja=LOJA`, apontando para o mesmo app.
   - O `?c=` é o **código do cliente**. O servidor já separa tudo por cliente, então cada cliente tem as próprias lojas, o próprio PIN e os próprios dados, sem misturar com o Grupo Gabba.
3. **Configuração:**
   - no `assistente/worker.js`, colocar o endereço novo em `ORIGENS`;
   - criar o primeiro acesso de cada cliente. Hoje um cliente novo começa sem lojas. Vai faltar um passo simples para criar as lojas dele (cadastro), que fica para a etapa de vendas.
4. **Cobrança e cadastro automático:** ainda não existem, e nada no código impede de fazer depois.

## O que ainda falta (fica para depois, com o seu OK)

- **Botões no Hub da Equipe ("Checklist do Salão" e "Painel do Salão").** O Hub fica em outro Worker (`gabba-estoque-gpt`), fora deste repositório. Os botões são:
  - equipe: `…/salao/?loja=LOJA`;
  - painel: `…/salao/?loja=LOJA#painel`.
  
  Cada um usa a loja do próprio Hub. Fica para quando você liberar a atualização daquele Worker.
- **Checklist antigo do salão** (`checklist/salao.js`, Recepção e Garçom no formulário Google): continua no ar até você testar o novo. Depois, é só trocar o link da equipe.
- **Checklist da cozinha** (`checklist/`): não foi alterado.

## Versão (para o celular baixar a atualização)
A cada mudança em `app.js`, `estilo.css` ou `assistente/salao-regras.js`, troque o `?v=` nos 3 lugares: `index.html` (2×) e a linha do `import` no topo do `app.js`.
