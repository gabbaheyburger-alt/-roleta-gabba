# Prompt — Mettra Checklist (começando pelo Checklist do Salão do Gabba Hey Burger)

Você vai construir um app web para celular: o **Checklist do Salão** do Gabba Hey Burger, uma hamburgueria em Paracuru (CE). A equipe de recepção e garçons marca as tarefas do dia com toques na tela, e o dono acompanha tudo por um painel e configura pelo próprio celular.

Anexei os arquivos **modelo-app.html** (app) e **venda.html** (página de venda). O modelo-app.html é o modelo aprovado de visual e de fluxo e funciona como protótipo (dados salvos só no aparelho e painel com dados de exemplo). Siga esse modelo nas telas, cores, textos e comportamento. O trabalho é transformar o protótipo em app de verdade, com dados salvos num servidor e compartilhados entre todos os celulares.

Antes de escrever código, me mostre um plano curto: arquivos, onde os dados ficam salvos e o que eu preciso fazer. Sou o dono, não sou programador e faço tudo pelo celular, então me explique cada passo de forma simples.

---

## 1. Quem usa

| Pessoa | Função |
|---|---|
| Natasha | Recepção (fixa) |
| Jessica | Garçom (fixa) |
| Jessy | Folguista: no dia em que cobre a folga de alguém, escolhe Recepção ou Garçom |

- Todo dia trabalham **2 pessoas**: uma na recepção e uma de garçom.
- Horário: segunda a quinta, 15h30–23h; sexta a domingo, 15h30–0h.
- A equipe **não faz login**. A pessoa abre o link e toca no próprio nome.
- O dono e o gestor entram no **Painel** e nos **Ajustes** com um **PIN de 4 dígitos**.

## 2. Telas da equipe

1. **Início:** cartões grandes com o nome de cada pessoa, a função do dia e 3 bolinhas de status (abertura, turno, fechamento) nas cores verde (enviado), amarelo (em andamento) e cinza (não começou).
2. **Folguista:** ao tocar no nome, escolhe "Qual sua função hoje?". A escolha vale para o dia inteiro, em todos os celulares, e pode ser trocada.
3. **Checklist da pessoa,** com abas **Abertura | Durante | Fechamento**:
   - Anel de progresso (%) com "X de Y tarefas" e contagem regressiva do prazo (abertura até 17:00, fechamento até 23:00). Depois do prazo, mostra o atraso em vermelho.
   - Tarefas separadas por grupo. **Um toque marca como feita** e grava o horário.
   - Botão **"Falta?"** em cada tarefa: abre os motivos (Acabou no estoque / Pedido, aguardando / Quebrado / Não deu tempo) e uma observação opcional. A tarefa fica amarela.
   - Botão **"Enviar"** no rodapé. Se houver tarefas sem marcar, o app avisa e pergunta se quer enviar assim mesmo.
4. **Rondas (aba Durante):** cada função pode ter uma ronda com um botão grande, e cada toque grava o horário. O app mostra até quando deve ser feita a próxima.
   - **Garçom:** "Ronda do banheiro", a cada 2 horas (banheiro limpo, papel, sabonete, lixo).
   - **Recepção:** "Vistoria do salão interno", a cada 2 horas (chopeira sem chope derramado, mesas limpas, chão limpo).
5. **Tarefas em conjunto:** algumas tarefas têm um dono e um ajudante.
   - Quem ajuda vê a seção **"Ajudar o colega"** no topo, com o botão **"Ajudei"**, que grava quem ajudou e o horário.
   - O dono da tarefa vê: "Natasha disse que ajudou às 16:41. Teve ajuda?", com os botões **"Sim, tive ajuda"** e **"Não"**. A resposta pode ser mudada depois.
   - Precisa funcionar entre celulares diferentes.

## 3. Tarefas iniciais (o dono altera depois em Ajustes)

Legenda: **[sex]** aparece só na sexta. **[+ Recepção ajuda]** é uma tarefa em conjunto.

**RECEPÇÃO**
- **Abertura**
  - Equipamentos: Computador e impressora ligados · Sistemas abertos (Saipos, iFood, WhatsApp) · Telão e som ligados e testados · Karaokê ligado e testado [sex] · Maquininhas e celular carregando
  - Salão interno: Balcão da recepção limpo e organizado · Mesas do salão interno organizadas · Salão varrido e com pano passado · Cardápios limpos
  - Estoque: Bebidas suficientes para o turno · Produtos pausados conferidos com a cozinha
- **Durante:** Pedidos de bebidas feitos ao estoque, mais a ronda "Vistoria do salão interno"
- **Fechamento**
  - Salão: Salão interno limpo e mesas organizadas · Salão interno fechado
  - Desligar: Karaokê desligado e guardado [sex] · Telão e som desligados · Ar e cortina de ar desligados · Computador e maquininhas desligados
  - Caixa e pedidos: Caixa fechado · Solicitação ao estoque para amanhã feita

**GARÇOM**
- **Abertura**
  - Mesas e cadeiras: Mesas e cadeiras retiradas do salão [+ Recepção ajuda]
  - Chope: Barril pego e chope ligado [+ Recepção ajuda] · Chopeira limpa · Canecas limpas e no freezer
  - Abastecimento: Gelo abastecido · Limão cortado · Bebidas abastecidas no freezer · Talheres, guardanapos e suportes · Sachês de maionese e ketchup · Cebola crispy · Luvas
  - Limpeza e área externa: Mesas da calçada arrumadas · Calçada varrida · Corredor lateral limpo · Banheiro limpo
- **Durante:** Gelo, limão e mesas repostos · Barril trocado quando acabou, mais a ronda "Ronda do banheiro"
- **Fechamento**
  - Chope: Chopeira limpa e chope desligado · Barril retirado · Baldes de sangria retirados e limpos · Canecas da cozinha guardadas no freezer
  - Área externa: Mesas e cadeiras recolhidas para o salão [+ Recepção ajuda] · Luzes externas desligadas · Lixo retirado · Banheiro trancado

## 4. Painel do dono (com PIN)

- Filtro **Esta semana | Semana passada**.
- Um cartão por pessoa, com:
  - **nota da semana de 0 a 10** (média do % concluído ÷ 10, menos 0,4 por atraso);
  - % concluído;
  - nº de atrasos;
  - rondas por dia;
  - barras dos 7 dias (verde ≥ 90%, amarelo entre 70% e 89% ou com atraso, vermelho abaixo de 70%, cinza em dia de folga).
- **Itens mais esquecidos:** ranking das tarefas não feitas ou marcadas com falta, com o nome de quem esqueceu.
- **Hoje, agora:** cada pessoa com a função do dia, o horário de envio da abertura e do fechamento e o nº de rondas.
- **Trabalho em equipe:** quem ajudou quem, em qual tarefa e se a ajuda ficou confirmada, não confirmada ou aguardando.
- Mostra a função de cada pessoa em cada dia.

## 5. Ajustes (com PIN)

Tudo salva na hora e vale para todos os celulares:
- **Pessoas:** adicionar quem entrar, remover quem sair e escolher a função (Recepção, Garçom, outra função criada ou Folguista). Remover alguém não apaga o histórico.
- **Funções:** criar (ex.: Caixa), renomear e remover. Só dá para remover uma função que não tenha tarefas. Cada função pode ter uma ronda: intervalo (sem ronda, 30 min, 1h, 1h30, 2h ou 3h), nome, o que conferir e texto do botão.
- **Tarefas:** por turno, com o seletor **"Quem faz"**, que mostra a função e quem está nela hoje (ex.: "Recepção · hoje: Natasha"). A tarefa pertence à **função**, não à pessoa: quem estiver na função no dia faz. Também dá para criar, editar o texto e o grupo, mudar o turno, escolher os dias da semana (nenhum marcado = todo dia), marcar **"Tarefa em conjunto? Quem ajuda"** e apagar, sempre com confirmação.
- **Prazos** da abertura e do fechamento.
- **Voltar para a configuração inicial**, com confirmação.

## 5A. Pendências (canal compartilhado entre todas as telas)

Serve para casos como: o cliente pediu uma Coca, ela não foi entregue e ele pediu para ficar como crédito. Quem estiver no turno quando ele voltar precisa ver isso e dar baixa, mesmo que quem registrou esteja de folga.

- Na tela inicial e no topo do checklist de cada pessoa aparece o cartão **"Pendências abertas (N)"**, que abre a tela de Pendências.
- **Nova pendência:**
  - tipo (Crédito de cliente / Item faltou / Outro);
  - cliente (nome, apelido ou mesa);
  - telefone (opcional);
  - o que aconteceu e o que ficou combinado;
  - quem registrou;
  - data e hora (automáticas).
- Busca por nome ou telefone do cliente.
- Cada pendência mostra há quantos dias está aberta e quando sai da tela. Se tiver telefone, mostra um botão de WhatsApp (link wa.me).
- **Dar baixa:** qualquer pessoa da equipe pode dar. Informa como foi resolvido (Cliente voltou e recebeu / Devolvido em dinheiro ou Pix / Cliente desistiu / Outro), uma observação e quem deu baixa. As resolvidas ficam numa lista recolhida, "Resolvidas recentemente".
- **Prazo:** uma pendência sem baixa por mais de **7 dias** (configurável em Ajustes) sai da tela da equipe e vai para o **Painel do dono**, no quadro "Pendências vencidas". Ali o dono escolhe entre **Dar baixa** e **Renovar** por mais 7 dias.

## 5B. Diário do dia

Um canal para a equipe registrar o dia. Serve para o dono entender o que está acontecendo com a divisão de tarefas e se a equipe está se ajudando, e para passar recados a todos.

- Cartão **"Diário do dia"** na tela inicial e no topo do checklist, com a quantidade de recados do dia para a equipe.
- **Escrever no diário:**
  - **Para quem:** **Só dono/gestor** (privado, vem marcado por padrão) ou **Toda a equipe**;
  - tipo (Intercorrência / Observação / Ajuda entre a equipe / Desabafo). Ao escolher Desabafo, "Para quem" volta automaticamente para "Só dono/gestor";
  - texto;
  - quem escreveu;
  - horário (automático).
- A tela do Diário mostra para a equipe **só os recados marcados como "Toda a equipe"**. As mensagens privadas nunca aparecem para a equipe.
- O **Painel do dono** (com PIN) mostra tudo, privado e público, com a indicação "só para você" ou "para a equipe".
- **Baixa do dono:** no Painel, o quadro "Diário · não lidos (N)" junta as mensagens não lidas de todos os dias (não só de hoje). Cada uma tem o botão **"Li e entendi · dar baixa"**. As lidas vão para uma lista recolhida "Lidos", com a opção "desfazer". Uma mensagem só sai da lista de não lidos quando o dono dá baixa.

## 5C. Várias lojas (preparar desde já)

O app começa no **Gabba Hey Burger**, mas deve ficar pronto para **Uau! Pastelaria** e **Feijuca do Gabba** e para outras lojas no futuro, inclusive de clientes (ver seção 8B).

- Cada loja tem os próprios **pessoas, funções, tarefas, rondas, prazos, pendências, diário e painel**. Nada se mistura entre lojas.
- Link por loja, sem login: `salao/?loja=gabba`, `salao/?loja=uau`, `salao/?loja=feijuca`, seguindo o mesmo padrão do Hub da Equipe e do ponto.
- No topo do app, o nome e a inicial da loja.
- **A equipe não pode trocar de loja.** A loja fica presa ao link (`?loja=`). Quem tem o link do Gabba só vê o Gabba. A troca de loja existe **só para o dono/gestor**, depois do PIN (em Ajustes > Lojas > Abrir, ou tocando no nome da loja no topo quando já entrou com o PIN).
- Link sem `?loja=` ou com uma loja que não existe: mostrar a mensagem "Link incompleto. Peça ao seu gestor o link da sua loja." Não abrir nenhuma loja por padrão.
- Em **Ajustes > Lojas**, o dono vê as lojas, renomeia, adiciona uma loja nova e abre os ajustes de cada uma.
- **Loja nova começa com as tarefas do Gabba como modelo** e sem pessoas. O app mostra um aviso para cadastrar a equipe e revisar as tarefas e os prazos.
- A Feijuca funciona só aos sábados e domingos. Os prazos são configurados por loja.
- O PIN pode ser o mesmo para as lojas do Grupo Gabba. Deixe preparado para ter um PIN diferente por loja.
- No rodapé, a marca discreta **"Mettra Checklist"**.

## 6. Dados que precisam ser gravados

Cada registro leva **loja**, data, pessoa e função do dia:
- envio de cada turno: horário, % concluído, tarefas feitas com horário, tarefas não feitas e tarefas com falta + motivo + observação;
- cada ronda, com o horário;
- cada ajuda: quem ajudou, a tarefa, o horário e a confirmação do dono da tarefa;
- cada pendência (criação e baixa) e cada anotação do diário;
- a configuração dos Ajustes, incluindo os dias de validade das pendências.

## 7. Visual

- Celular em primeiro lugar, botões de no mínimo 44px e fonte **Inter**.
- Barra superior preta (#111) com o logo "G" em vermelho (#c8102e) e texto creme (#f5f2dc). Fundo creme claro (#f4f2ea) e cartões brancos com cantos bem arredondados.
- Verde (#1f8a4c) para feito/confirmado, amarelo (#c98a00) para falta/em andamento, vermelho para atraso.
- Funcionar no modo escuro do celular.
- Poder adicionar à tela de início do iPhone (ícone e nome "Checklist Salão").
- Todo o texto em português do Brasil.

## 8. Parte técnica

**Se você tiver acesso ao meu repositório GitHub `gabbaheyburger-alt/-roleta-gabba`** (Claude Code):
- O site roda no **GitHub Pages**. Já existe um checklist antigo em `checklist/` (salao.js, config.json, equipe.json) que grava num formulário Google → planilha CHECKLISTS, e existe um Worker Cloudflare **gabba-assistente** (pasta `assistente/`) usado pelo ponto (`ponto/` e `ponto/adm/`, com PIN).
- Substitua o checklist do salão por este app, salvando os dados e os Ajustes pelo Worker **gabba-assistente**, no mesmo padrão do ponto (Durable Object com SQLite, como o `PontoDB`).
- Eu atualizo o Worker **copiando e colando** o código no painel da Cloudflare, pela página `assistente/copiar.html`. Mantenha esse jeito e me diga exatamente quando preciso fazer isso.
- Coloque o app em `salao/` (equipe) e `salao/#painel` / `salao/#ajustes` (dono). Não apague o `checklist/` da cozinha (Chapa, Aux, Liderança, Fechamento).
- Coloque os botões **"Checklist do Salão"** e **"Painel do Salão"** no Hub da Equipe.
- **Links por loja:** a equipe usa `salao/?loja=gabba`, `salao/?loja=uau` e `salao/?loja=feijuca`, e o dono usa o mesmo link com `#painel` ou `#ajustes`. O botão do Hub da Equipe de cada loja deve abrir o checklist da mesma loja (o Hub já usa `?loja=`).
- **QR code por loja:** gere uma página simples `salao/qr.html` com o QR code e o link de cada loja, pronta para imprimir e colar no balcão.
- **Domínio próprio:** eu tenho o domínio **grupogabba.com.br**. Me guie, passo a passo e pelo celular, para o site do GitHub Pages abrir em **equipe.grupogabba.com.br**, para os links ficarem curtos (ex.: `equipe.grupogabba.com.br/salao/?loja=gabba`). Diga onde o domínio precisa ser configurado (Registro.br ou Hostinger) e o que fazer no GitHub. Os links antigos do GitHub precisam continuar funcionando durante a troca.
- **Futuro da Mettra:** deixe preparado para a página de venda e os clientes da Mettra usarem um domínio próprio da Mettra (o `sejamettra.com.br` estava livre em nov/2026), separado do Grupo Gabba. Nesta etapa, só documente como fazer.

**Se você não tiver acesso ao repositório** (ex.: ChatGPT):
- Gere o app completo e pronto para publicar, com front-end e um back-end simples e barato para salvar os dados (sugira a melhor opção, por exemplo Cloudflare Worker + KV ou Google Apps Script + Planilha).
- Explique, passo a passo e pelo celular, como eu publico e ligo tudo.

## 8B. Página de venda (Mettra)

Este app também será vendido pela **Mettra**, minha empresa de soluções (o primeiro produto é o Mettra Go), como **Mettra Checklist**. Anexei o arquivo **venda.html**: é a página de venda aprovada.

- Publique em `mettra/checklist/`, ou onde for melhor junto do site da Mettra. Explique a sugestão.
- Os botões "Quero testar" e "Falar pelo WhatsApp" devem abrir o WhatsApp da Mettra com uma mensagem pronta ("Olá! Quero testar o Mettra Checklist na minha loja."). **Antes, me pergunte qual número usar.**
- Crie uma **loja de demonstração** (`salao/?loja=demo`) com equipe e dados fictícios, que se apaga sozinha todo dia. Adicione na página de venda um botão **"Ver demonstração"** que abre essa loja.
- Deixe o código preparado para outros clientes usarem o mesmo app, cada um com as suas lojas (separadas por um código de cliente), sem misturar dados com o Grupo Gabba. Nesta etapa não precisa ter cobrança nem cadastro automático. Só não deixe nada que impeça isso depois.

## 9. Como entregar

1. Primeiro o plano curto e as perguntas que você tiver.
2. Depois o código completo, sem partes faltando.
3. No final, um roteiro de teste: o que eu faço em 2 celulares para conferir que funciona (marcar tarefa, ronda, "Ajudei" num celular e "Sim, tive ajuda" no outro, trocar o dono de uma tarefa em Ajustes e ver mudar no app da equipe, criar uma pendência num celular e dar baixa no outro).
