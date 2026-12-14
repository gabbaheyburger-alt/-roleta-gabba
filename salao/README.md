# Checklist do Salão · guia pelo celular

O PR é para revisão. O site e o Worker em produção continuam como estavam. Os endereços abaixo são os caminhos planejados para a versão publicada.

## Onde abrir

Use a base `https://gabbaheyburger-alt.github.io/-roleta-gabba/` e o caminho da loja.

| Destino | Caminho |
| --- | --- |
| Gabba Hey Burger | `salao/?loja=gabba` |
| Uau! Pastelaria | `salao/?loja=uau` |
| Feijuca do Gabba | `salao/?loja=feijuca` |
| Painel e ajustes do Gabba | `salao/?loja=gabba#painel` e `salao/?loja=gabba#ajustes` |
| Impressão dos três QR codes | `salao/qr.html` |
| Demonstração pública | `salao/?loja=demo` |
| Página comercial | `mettra/checklist/` |

No iPhone, abra o endereço da loja no Safari, toque em Compartilhar, depois em Adicionar à Tela de Início. Confira o nome **Checklist Salão**. Para imprimir, abra a página dos QR codes e toque em Imprimir. Confira o nome da loja ao escanear cada código.

A equipe usa o link direto. Quem conhece ou adivinha outro endereço consegue abrir a área de equipe daquela loja. O PIN protege o painel, os ajustes, as pendências vencidas e o diário privado. Compartilhe os links internamente, mantenha os QR codes ao alcance da equipe e evite dados sensíveis nos campos públicos. Volte para Equipe para sair da gestão. Ao abrir outra loja, digite o PIN dela.

Uau! e Feijuca começam sem pessoas. Em Ajustes, cadastre a equipe e confira as tarefas e prazos. A Feijuca permite registrar o checklist aos sábados e domingos. Ao criar uma loja, toque em Abrir e copie o endereço até antes de `#ajustes` para a equipe.

## Conferência em dois celulares

Faça este ensaio numa versão de teste isolada, sem usar dados reais. Para repetir com os nomes abaixo, use o Gabba de teste. Na demonstração, Lia faz a recepção, Caio é garçom e Bia cobre folgas. O PIN público da demo é 1234. Ela reinicia à meia-noite de Fortaleza.

1. Abra a mesma loja nos dois aparelhos. Em A, toque em Natasha e em Abertura. Em B, abra Natasha também. Marque o computador em A. Aguarde até quatro segundos com as telas abertas e confira a marca em B. Recarregue B e confirme que continua lá.
2. Em B, volte, escolha Jessica e abra Abertura. Em A, toque em **Ajudei** nas mesas. Em B, confira nome e horário e toque em **Sim, tive ajuda**. Em A, confira a confirmação. Em B, toque em mudar e teste Não.
3. Em B, abra Durante, registre uma ronda e confira o horário da próxima. Marque uma falta com motivo e observação. Envie com uma tarefa em branco e confira o aviso. No Painel, confira a ronda, o envio e os itens esquecidos.
4. Em A, abra Ajustes com o PIN. Em Tarefas, mude **Quem faz** no computador para Garçom. Em B, confira a tarefa em Jessica e a ausência em Natasha. Restaure a função original.
5. Em A, registre uma pendência de crédito para Mesa 4. Em B, pesquise Mesa 4 e dê baixa. Em A, abra Resolvidas recentemente e confira quem resolveu.
6. Em A, escreva um recado privado. Em B, confira que a equipe não vê o texto. Entre no Painel, marque como lido, abra Lidos e desfaça. Repita com um recado para toda a equipe.
7. Escolha a função de Jessy em A e confira em B. Abra Uau! em B e confira que os dados do Gabba não aparecem. Abra o caminho sem loja e confira o aviso de link incompleto.

### Como interpretar o painel

A semana vai de segunda a domingo. O painel usa o último envio de cada pessoa por turno e guarda os reenvios no histórico. Falta e tarefa em branco reduzem o percentual. A nota é a média dos percentuais dividida por dez, com desconto de 0,4 por envio atrasado, limitada a zero. O gráfico usa a média por dia. Sem escala cadastrada, um dia sem envio fica cinza e a nota sem envios aparece como traço. Rondas por dia considera os dias com atividade. As abas seguem os prazos definidos na loja, inicialmente 17h e 23h, inclusive no fim de semana. Os registros mudam de dia à meia-noite de Fortaleza.

## Publicação futura e Hub

O momento previsto para atualizar o Worker é **depois da aprovação, em uma janela combinada, antes de liberar os links e QR codes**. A versão do servidor precisa estar disponível antes de direcionar a equipe ao novo app. Como o Pages pode publicar a mudança do checklist antigo logo após a mesclagem, a preparação do servidor deve usar a página de cópia da versão aprovada em prévia controlada antes da troca, ou uma publicação separada do servidor. Nenhum passo de produção faz parte deste PR.

- O serviço continua sendo `gabba-assistente`. A página `assistente/copiar.html` reúne os três arquivos em um único código para o editor da Cloudflare. O vínculo existente `PONTO` com `PontoDB` e SQLite precisa ser preservado. O salão usa instâncias próprias com prefixo `salao:`.
- O PIN real é um segredo de quatro dígitos chamado `SALAO_PIN`. Uma loja pode ter um segredo próprio, como `SALAO_PIN_UAU`. Sem segredo, a gestão das lojas reais permanece bloqueada. Não envie o PIN pelo GitHub. Cinco erros seguidos bloqueiam novas tentativas por 15 minutos.
- A integração do Hub está em [hub.sql](hub.sql), pronta para o banco D1 do Hub em `-gabba-estoqueGPT`. Ela acrescenta Checklist do Salão e Painel do Salão com endereços por unidade, sem substituir links existentes nem conceder acessos individuais. A aplicação futura depende de autorização separada. Depois, conferir as permissões no Hub e os destinos nas três lojas.
- Os atalhos antigos do salão preservam a consulta da URL. Sem loja, aparece o aviso de link incompleto. Os formulários históricos continuam na planilha antiga. A cozinha mantém seu fluxo.

## Domínio equipe.grupogabba.com.br

1. Pelo navegador do celular, entre no Registro.br, toque em grupogabba.com.br e consulte **Servidores DNS**. Se forem do Registro.br, abra Configurar zona DNS e use o modo avançado. Se forem da Hostinger, abra o hPanel, Domínios, Gerenciar, DNS/Nameservers. Para outro provedor, use a zona DNS desse provedor. Preserve os servidores atuais, os registros de e-mail e o site principal.
2. Antes da troca, verifique o domínio na conta do GitHub em Settings → Pages → Add a domain. Copie o TXT indicado pelo GitHub para a zona DNS e confirme em Verify. No celular, use a opção de site para computador se algum menu estiver oculto.
3. Em uma janela de manutenção, no repositório **-roleta-gabba**, abra Settings → Pages → Custom domain. Informe `equipe.grupogabba.com.br` e salve. Na zona DNS crie um CNAME chamado `equipe`, destino `gabbaheyburger-alt.github.io`, TTL automático. O destino não leva https nem o nome do repositório. Se já existir um registro para equipe, confira para que serve antes de substituí-lo.
4. Aguarde o GitHub confirmar o DNS e emitir o certificado. Ative Enforce HTTPS. Pode levar até 24 horas. Confira `https://equipe.grupogabba.com.br/salao/?loja=gabba`, os três QR codes antigos e os links do ponto e da cozinha, inclusive os que terminam em `#painel`.
5. O domínio personalizado afeta **todo o site**. O Pages normalmente redireciona o endereço antigo. Mantenha o repositório, os caminhos e as duas origens aceitas pelo Worker. Só distribua links curtos depois de validar o redirecionamento com a loja correta. Se for indispensável evitar qualquer intervalo de DNS ou certificado, use um segundo site para o subdomínio e mantenha o Pages atual intacto durante a transição. Se a troca direta falhar, remova o CNAME do DNS e desfaça o domínio personalizado no Pages.

## Mettra

A pasta `mettra/checklist/` mantém a página aprovada junto dos produtos da marca e facilita levá-la a um site próprio depois. Os botões usam o WhatsApp da Mettra com a mensagem de teste. Para um domínio futuro, verifique a disponibilidade e o registro de `sejamettra.com.br`, publique o conteúdo de `mettra/` em outro site e aponte o botão de demonstração para o endereço absoluto do app. Configure HTTPS, autorize a origem do app no Worker e use um domínio independente do Grupo Gabba.

O servidor aceita hoje apenas o grupo e a demo. Para admitir um cliente, provisione um código permitido no servidor, lista inicial de lojas e segredos próprios, usando uma instância SQLite separada por código. Use `?cliente=codigo&loja=unidade`. Antes de compartilhar dados reais de terceiros, adote links não previsíveis ou autenticação. Não há cobrança nem cadastro automático.

## Verificação local

Com Node 24, execute `node --test tests/salao.test.mjs`. Os testes usam SQLite em memória, sem acesso ao serviço real.
