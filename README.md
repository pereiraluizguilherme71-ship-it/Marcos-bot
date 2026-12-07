# Marcos Bot v1.1 — o 6º membro do Panenix 🤖

E aí, mano! Esse é o **Marcos**, o bot do grupo Panenix (Luiz, Anna, Vitória, Pze, Léo + Marcos).

Ele entra no grupo do WhatsApp, responde pergunta, conta piada, faz figurinha, manda áudio e agora faz **figurinha com áudio de vídeo (`!figaudio`)**. Tudo com a personalidade dele: informal, zoeiro, irônico, espontâneo.

> ℹ️ **Sobre o `!figaudio`, falando a real:** figurinha com som de verdade **existe** no WhatsApp — as "sound stickers" nativas chegaram em beta em 24 nov 2026 (WABetaInfo: beta Android 2.26.41.3 anunciou, 2.26.47.1 liberando aos poucos; também no iOS). Elas carregam o áudio junto, mostram um íconezinho de som e tocam quando tu toca nelas (até 10s de áudio pra estática, até 5s pra animada). Mas é lançamento gradual, nem toda conta tem ainda.
>
> O problema é o **Baileys**: a biblioteca que o bot usa (`@whiskeysockets/baileys` 7.1.1) ainda **não sabe mandar** figurinha com som. Verificado no pacote: o `StickerMessage` não tem campo de áudio, e o `audioStickerMessage` existe só como `FutureProofMessage` opaco (campo 134), sem builder nem função pra montar. Uns forks dizem que fazem (ex: `@kaze012/ichigo-baileys` com `sendStickerAudio`, ESM-only e figurinha só estática; `@eduh_dev021/baileys` com `sendAudioSticker`) — mas são experimentais, não verificados num celular de verdade, e trocar de biblioteca exigiria reescrever o bot. Por isso o Marcos usa o **fallback honesto**: manda a **figurinha animada** (primeiros 3s do vídeo) e **logo em seguida o áudio do vídeo** como mensagem de voz. Chega os dois juntos no grupo, mas **não é a mesma coisa** que a figurinha nativa com som — o som aqui chega como áudio separado. Quando o Baileys oficial suportar, dá pra trocar o `!figaudio` pra figurinha nativa de verdade. Vê a seção do `!figaudio` lá embaixo.

> ⚠️ **LÊ O AVISO LÁ EMBAIXO ANTES DE LIGAR COM TEU NÚMERO PRINCIPAL.**
> O Luiz decidiu usar o próprio número. Dá pra fazer, mas tem risco de banimento. Tá tudo explicado no item 8.

---

## O que ele faz

| Comando | O que faz |
|---|---|
| `!ajuda` ou `!menu` | Mostra todos os comandos |
| `!figurinha` | Responde uma foto com isso, ou manda a foto com essa legenda, que ele vira figurinha |
| `!figaudio` | Manda um vídeo com `!figaudio` e ele vira figurinha animada + áudio |
| `!audio <texto>` | Ele lê o texto e manda em áudio (voz). Ex: `!audio fala aí galera, bora zoar` |
| `!piada` | Conta uma piada brasileira (ruim, mas conta) |
| `!pergunta <pergunta>` | Pergunta pra IA dele. Ex: `!pergunta qual o melhor corte de cabelo?` |
| `!marcos <pergunta>` | Mesma coisa que `!pergunta` |
| `!resumo` | Resumo zoado do Panenix |
| `!ping` | Vê se ele tá vivo |
| `!casar @pessoa` | Pede alguém em casamento (a pessoa tem 60s pra responder `!aceitar` ou `!recusar`) |
| `!aceitar` / `!recusar` | Aceita ou recusa um pedido de casamento que fizeram pra tu |
| `!divorcio` | Termina teu casamento (confirma com `!divorcio sim`) |
| `!casal` | Vê com quem tu tá casado(a) — ou com quem `@pessoa` tá casada |
| `!casais` | Lista todos os casais do grupo |
| `!abraco @pessoa` | Dá um abraço em alguém (mais fofo se for teu par) |
| `!beijo @pessoa` | Manda um beijo pra alguém (mais romântico se for teu par) |
| `!bater @pessoa` / `!matar @pessoa` / `!atirar @pessoa` | Zoeira de mentirinha com travesseiro, pistola d'água, piada ruim (sem alvo, sorteia alguém) |
| `!chutar @pessoa` / `!socar @pessoa` / `!tapa @pessoa` | Mais zoeira de mentirinha |
| `!morder @pessoa` / `!empurrar @pessoa` / `!assustar @pessoa` | Mais zoeira de mentirinha |
| `!dancar` / `!chorar` / `!rir` / `!dormir` | Ação sozinho, sem alvo |
| `!ship @pessoa1 @pessoa2` | Compatibilidade de brincadeira do casal (0–100%) |
| `!roleta` | Sorteia alguém do grupo pra ser a vítima da zoeira |

## O `!figaudio` — figurinha animada + áudio de um vídeo

```
Anna: [manda um vídeo no grupo com a legenda !figaudio]
Marcos: [manda a figurinha animada do vídeo]
Marcos: [manda logo depois o áudio do vídeo, como mensagem de voz]
```

Também funciona respondendo um vídeo que alguém já mandou:
```
Luiz: !figaudio (respondendo o vídeo da Anna)
Marcos: [figurinha animada + áudio]
```

**Como funciona, sem enrolação:**
- A figurinha nativa com som existe no WhatsApp desde nov/2026 (beta, liberando aos poucos), mas o Baileys 7.1.1 — a biblioteca do bot — ainda não sabe mandar uma. Não é o Marcos que não quer, é a biblioteca que não tem a função.
- Por isso o bot manda **dois** negócios juntos: 1) a figurinha animada com os **primeiros 3 segundos** do vídeo, em 512x512 e com menos de 500KB; 2) o **áudio do vídeo** (até os primeiros 10 segundos) em OGG/Opus, como mensagem de voz. No grupo chega os dois juntos, mas não é igual à figurinha nativa: na nativa o som toca quando tu toca na figurinha; aqui o som chega como áudio separado, logo depois da figurinha.
- Se o vídeo for mais longo que 10s, ele corta: 3s pra figurinha, 10s de áudio, e avisa no grupo que cortou.
- Se o vídeo não tiver som, ele manda só a figurinha e avisa que o vídeo não tinha som.
- Vídeo muito grande (mais de 16MB) ele nem tenta — manda um vídeo curtinho, até 10 segundinhos, que fica top.

**O que precisa:** o `ffmpeg` tem que estar instalado onde o bot roda. No **Render ele já vem incluído** — a própria documentação do Render (render.com/docs/native-environments) lista o `ffmpeg` como disponível tanto no build quanto em runtime, nos runtimes nativos (Debian 12). Não precisa de comando extra nem de build especial: é só `npm install` no Build Command. Sem ffmpeg, o `!figaudio` não funciona — o bot avisa isso no grupo, não quebra. O resto dos comandos funciona normal sem ffmpeg.

Exemplo no grupo:
```
Luiz: !figurinha (respondendo uma foto)
Marcos: [manda a figurinha]

Anna: !audio fala aí, Marcos, quem é o mais bonito do grupo?
Marcos: [manda áudio lendo o texto]

Pze: !pergunta o que eu faço no fim de semana em Ceilândia?
Marcos: responde com a IA, zoando um pouco
```

---

## Casamento igual a Lolita do Discord 💍

É o sistema de casal do Panenix, igual ao bot Lolita do Discord: pede em casamento, a pessoa aceita ou recusa, casa, pode divorciar e tem as ações de casal (abraço e beijo). Tudo em português, com a zoeira do Marcos.

**Como casa:**
```
Luiz: !casar @Anna
Marcos: 💍 EITA, PEDIDO DE CASAMENTO! @Luiz pediu @Anna em casamento!
        @Anna, responde aí em até 60 segundos:
        ✅ !aceitar — pra casar
        ❌ !recusar — pra deixar o(a) coitado(a) no vácuo

Anna: !aceitar
Marcos: 💍💍 CASAMENTO! @Luiz e @Anna estão oficialmente CASADOS! 🎉
```

Se a Anna mandar `!recusar`, o Marcos anuncia a rejeição com humor, sem mágoa. Se ninguém responder em 60 segundos, o pedido expira e o Marcos avisa no grupo que deixou no vácuo.

**Regras:**
- Tem que marcar a pessoa (`!casar @Anna`) ou responder uma mensagem dela com `!casar`.
- Não dá pra casar com tu mesmo, nem com o Marcos (ele é um bot, mano).
- Quem já tá casado não pode pedir outra pessoa em casamento — primeiro tem que se divorciar.
- A pessoa pedida também não pode já estar casada.
- Só vale um pedido por vez pra mesma pessoa.

**Divórcio:**
```
Luiz: !divorcio
Marcos: Tem certeza que quer se divorciar de @Anna? Manda !divorcio sim em até 60 segundos.
Luiz: !divorcio sim
Marcos: 💔 DIVÓRCIO! @Luiz e @Anna não são mais um casal. Agora os dois tão solteiros de novo.
```

**Ver os casais:**
```
Luiz: !casal
Marcos: 💍 @Luiz tá casado(a) com @Anna desde 07/12/2026.

Luiz: !casais
Marcos: 💍 Casais do Panenix:
        1. @Luiz ❤️ @Anna — desde 07/12/2026
```

**Abraço e beijo:**
```
Luiz: !abraco @Anna
Marcos: @Luiz deu um abraço em @Anna, que é o amor da vida dele. Casal oficial, respeita.

Pze: !beijo @Léo
Marcos: @Pze mandou um beijo pra @Léo. Calma, galera, é beijo de grupo, de respeito. 😘
```

Se os dois forem casados um com o outro, o Marcos solta uma frase extra de casal. Se não forem, é só zoeira de amigo. Tudo leve, nada explícito — é grupo de amigos, né?

**Onde fica salvo:** os casais ficam em `data/couples.json` (só nome de quem casou com quem e a data). O arquivo tá no `.gitignore`, então não vai pro GitHub.

> ⚠️ **Limite do Render grátis:** no plano grátis não tem disco persistente, então quando o serviço reinicia ou faz redeploy, o arquivo `data/couples.json` some e **os casais resetam** (todo mundo volta a ser solteiro). É a mesma limitação da sessão de login (`./auth`). Pra resolver de vez, precisaria de um disco persistente (plano pago) ou de um banquinho de verdade (ex: SQLite num disco, ou Postgres grátis) — isso fica pra uma próxima versão, se o Luiz quiser.

---

## Comandos de zoeira (roleplay igual aos bots do Discord) 🎭

É o pack de ações de brincadeira, igual aos bots que o pessoal usa no Discord (Lolita, Mudae, MarriageBot) e nos bots de zoeira do WhatsApp. Tudo de mentirinha, PG, sem violência de verdade: travesseiro, chinelo, pistola d'água, Nerf, confete, piada ruim, banana, cócegas. O `!matar` é morte de desenho animado — ninguém sai machucado, tá?

**Como marca o alvo:** marca a pessoa na mensagem (`!bater @Anna`), ou responde a mensagem dela com o comando (`!bater` respondendo a Anna). Se tu mandar sem alvo, o Marcos sorteia alguém do grupo na hora. Se tentar acertar o próprio Marcos, ele zoa de volta ("tenta de novo, eu sou o Marcos, não morro não").

```
Luiz: !bater @Pze
Marcos: @Luiz deu uma travesseirada em @Pze. Foi tão forte que o travesseiro voou, mano.

Anna: !matar @Léo
Marcos: @Anna matou @Léo com uma piada tão ruim que @Léo morreu de vergonha alheia. F no chat.

Pze: !atirar @Vitória
Marcos: @Pze atirou em @Vitória com uma pistola d'água. Jato certeiro, @Vitória ficou encharcada. 💦

Vitória: !ship @Luiz @Anna
Marcos: 💘 Ship do Panenix: @Luiz + @Anna = 87%
        Quase perfeito, mano. O grupo aprova esse casal, tá liberado o romance.

Léo: !roleta
Marcos: 🎡 ROLETA DO PANENIX! A vítima (ou o herói) da zoeira de hoje é... @Pze!
```

**Lista completa:**
- Com alvo: `!bater`, `!matar`, `!atirar`, `!chutar`, `!socar`, `!tapa`, `!morder`, `!empurrar`, `!assustar` — sempre `@pessoa` (ou responde a mensagem dela).
- Sozinho, sem alvo: `!dancar`, `!chorar`, `!rir`, `!dormir` — é só tu fazendo a cena.
- `!ship @pessoa1 @pessoa2` — compatibilidade de brincadeira de 0 a 100% com comentário. Com uma pessoa só (`!ship @Anna`), ele shippa tu com ela.
- `!roleta` (ou `!sorteio`) — sorteia um membro do grupo pra ser a vítima da zoeira do dia.

As frases ficam no arquivo `actions.js` — pra adicionar uma frase nova, é só colocar uma linha nova entre aspas na lista do comando, igual às piadas no `jokes.js`. O Marcos evita repetir a mesma frase duas vezes seguidas quando dá.

---

## 1) O que tu precisa — tudo pelo celular, sem PC

O Luiz não tem PC, então o caminho padrão é **nuvem grátis pelo navegador do celular** (Render, plano grátis — vê o passo a passo completo no item 7). Tu faz tudo no Chrome do teu Android: cria conta, sobe os arquivos, configura e lê o código de login nos logs. Não precisa instalar nada no celular.

- Um celular Android com Chrome e com o WhatsApp do Luiz (com internet)
- Uma conta no GitHub (grátis, cria pelo navegador do celular) — é onde os arquivos do bot ficam guardados pra nuvem puxar
- Uma conta no Render (grátis, cria pelo navegador do celular)
- **ffmpeg** — obrigatório pro `!figaudio`. No Render ele **já vem incluído** (a documentação do Render lista o `ffmpeg` como disponível em build e em runtime nos runtimes nativos). Não precisa instalar nada.
- (Opcional, pra IA funcionar) uma chave grátis da Groq — vê o item 3

> 📱 **Alternativa que o Luiz não quis:** rodar o bot direto no celular com o app Termux (ele vira um mini-computador dentro do Android). Funciona, mas o bot só fica online enquanto o Termux tiver aberto e o celular ligado, e gasta bateria. Por isso o padrão aqui é a nuvem grátis. Se um dia tu quiser tentar o Termux mesmo assim, os comandos são `pkg install nodejs git ffmpeg`, depois `npm install` e `npm start` dentro da pasta do bot — o login por código de 8 dígitos funciona igual.

---

## 2) Subir os arquivos pro GitHub (tudo pelo Chrome do celular)

O Render puxa o código do GitHub, então primeiro tu guarda os arquivos lá. Dá pra fazer tudo no navegador do celular, sem PC e sem instalar nada:

1. Descompacta o `marcos-bot.zip` no celular (o gerenciador de arquivos do Android abre ZIP, ou usa o app Files do Google).
2. Entra em https://github.com pelo Chrome, cria uma conta se não tiver (é grátis), e cria um repositório novo (botão **New**, nome tipo `marcos-bot`, deixa como **Public** ou **Private**, tanto faz).
3. Dentro do repositório, toca em **Add file > Upload files** e seleciona todos os arquivos da pasta `marcos-bot` (index.js, config.js, jokes.js, package.json, .env.example, .gitignore, render.yaml e README.md).
4. **NÃO** sobe a pasta `auth` (ela nem vem no ZIP) e **NÃO** cria arquivo `.env` no GitHub — o `.env` tem segredo e o `.gitignore` já bloqueia ele. A chave e o número vão nas variáveis do Render, no item 7.

Pronto, o código tá guardado. Quem instala as dependências (`npm install`) é o Render, na hora do deploy — tu não precisa rodar nada no celular.

---

## 3) As variáveis: número, código de login e a chave da IA

No Render, essas coisas não vão em arquivo — vão em **Environment Variables** no painel do serviço (vê o item 7). Mas pra tu saber o que é cada uma:

| Variável | O que é |
|---|---|
| `USE_PAIRING_CODE` | `true` — login com código de 8 dígitos, feito pro celular. Só põe `false` se quiser voltar pro QR code. |
| `PHONE_NUMBER` | Teu número do WhatsApp com DDI + DDD, só dígitos, sem `+` nem espaço. Ex: `5561999999999` (exemplo — coloca o TEU número). É o número que o Marcos vai usar. |
| `GROQ_API_KEY` | (Opcional) Chave grátis da Groq pra IA do `!pergunta` funcionar. Cria em https://console.groq.com/keys — conta com e-mail / Google, vai em API Keys, cria uma. É grátis e sobra pra um grupo de 6 pessoas. |

O bot funciona sem a chave da Groq — figurinha, `!figaudio`, áudio, piada e resumo funcionam sem nada. Só o `!pergunta` é que precisa dela. Sem a chave, o `!pergunta` responde avisando que falta a chave e como colocar — ele não quebra.

> Nunca manda a chave nem o número pra ninguém em print de tela, e nunca publica o `.env`. É como se fosse senha.

Se tu quiser usar OpenAI no lugar da Groq, coloca `OPENAI_API_KEY=` nas variáveis. Mas OpenAI é paga, a Groq já resolve.

---

## 4) Ligar e logar com o código de 8 dígitos (primeira vez)

Nada de escanear QR na própria tela do celular — o padrão do Marcos é **código de pareamento**, que é o jeito feito pra quem só tem celular:

1. Quando o bot liga a primeira vez (no Render, vê os **Logs** do serviço), aparece no log uma linha assim:
```
Teu código de 8 dígitos pra logar o Marcos: 1234-5678
```
2. No celular, abre o WhatsApp e vai em:
**WhatsApp > três pontinhos > Aparelhos conectados > Conectar um aparelho > Conectar com número de telefone > digita o código de 8 dígitos**

3. Pronto, o Marcos conecta. Vai aparecer no log:
```
[Marcos] Conectado! Tô online no Panenix. Manda !ajuda no grupo pra testar.
```

A sessão fica salva na pasta `./auth` dentro do serviço. **Não apaga ela**, senão vai pedir o código de novo. Também não manda a pasta `./auth` pra ninguém — ela é o login do bot.

Se o código expirar (ele expira rápido), é só reiniciar o serviço no Render (**Manual Deploy > Deploy latest commit**, ou **Restart**) que aparece um código novo.

**Quer voltar pro QR code?** Põe `USE_PAIRING_CODE=false` nas variáveis do Render e reinicia. Aí aparece um QR nos logs — mas pra escanear tu vai precisar de outro celular ou computador apontando a câmera pra tela, por isso o código é o padrão.

---

## 5) Colocar o Marcos no grupo Panenix

O Marcos usa o número do Luiz, então ele já é "o Luiz" no WhatsApp. Pra ele entrar no grupo:

1. No grupo Panenix, adiciona o número do Luiz — se o grupo já é com o número dele, ele já tá lá. Nesse caso não precisa adicionar nada, o bot já vai ouvir o grupo.
2. Se tu for usar um número separado depois (vê o item 8), adiciona esse número novo no grupo como participante normal.

Testa no grupo:
```
!ajuda
!ping
!piada
```

Se ele responder, tá tudo certo, mano.

> Dica: testa primeiro no privado com ele mesmo ou num grupo de teste só tu, antes de soltar no Panenix. O bot também responde no privado (tá liberado no `config.js` com `allowPrivateTesting: true`).

---

## 6) Mudar a personalidade e os comandos

- **Personalidade, nome e grupo:** abre o `config.js` e muda o texto. Lá tem o `personality`, que é o que a IA usa pra responder.
- **Piadas novas:** abre o `jokes.js` e coloca uma linha nova entre aspas.
- **Frases do `!resumo`:** abre o `config.js`, na parte `resumoLines`.
- **Trocar o prefixo `!`:** muda o `prefix` no `config.js` pra `.` ou `/`, por exemplo.
- **Só responder em grupo (não no privado):** no `config.js`, muda `allowPrivateTesting` pra `false`.

Depois de mudar qualquer arquivo, para o bot (`Ctrl + C`) e liga de novo com `npm start`.

---

## 7) Deixar ele online de graça (Render) — tudo pelo Chrome do celular

Esse é o caminho padrão do Marcos, porque o Luiz não tem PC e não quer Termux. Tu faz tudo no navegador do Android, e depois o bot fica rodando na nuvem, online mesmo com teu celular desligado.

**Passo 1 — GitHub (onde fica o código)**
Já feito no item 2: os arquivos subidos no teu repositório no GitHub, sem `auth` e sem `.env`.

**Passo 2 — Conta no Render**
1. No Chrome do celular, entra em https://render.com e cria uma conta (pode entrar com a conta do GitHub, é o mais fácil — toca em **Sign up with GitHub** e autoriza).
2. Não precisa de cartão de crédito pro plano grátis.

**Passo 3 — Criar o serviço**
1. No painel do Render, toca em **New + > Web Service**.
2. Conecta teu repositório `marcos-bot` (se pedir, autoriza o Render a ver teus repositórios do GitHub).
3. Preenche assim:
   - **Name:** `marcos-bot`
   - **Runtime / Environment:** Node
   - **Region:** qualquer uma (a mais perto é Ohio / Oregon, tanto faz)
   - **Branch:** `main`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** **Free** (750 horas grátis por mês — dá pro mês todo)
4. Em **Environment Variables**, adiciona:
   - `USE_PAIRING_CODE` = `true`
   - `PHONE_NUMBER` = teu número com DDI + DDD, só dígitos (ex: `5561999999999` — coloca o TEU número)
   - `GROQ_API_KEY` = tua chave grátis da Groq (só se quiser a IA do `!pergunta`; pode deixar pra depois)
5. Toca em **Create Web Service**. O Render vai baixar o código, rodar o `npm install` e ligar o bot. Demora uns 2 a 4 minutos na primeira vez.

> Atalho: o projeto já tem um arquivo `render.yaml` (Blueprint). No Render tu também pode ir em **New > Blueprint**, conectar o repositório, e ele já cria o serviço com Build/Start configurados — aí tu só preenche o `PHONE_NUMBER` e a chave quando ele pedir.

**Passo 4 — Pegar o código de 8 dígitos nos logs**
1. Quando o deploy terminar, abre a aba **Logs** do serviço no Render.
2. Procura a linha:
```
Teu código de 8 dígitos pra logar o Marcos: 1234-5678
```
3. No WhatsApp do Luiz: **três pontinhos > Aparelhos conectados > Conectar um aparelho > Conectar com número de telefone > digita o código**.
4. No log aparece `[Marcos] Conectado!`. Pronto, ele tá online.

**Passo 5 — Manter ele acordado (importante no grátis)**
- O plano grátis do Render **dorme depois de 15 minutos sem visita** na URL do serviço, e demora ~1 minuto pra acordar quando alguém abre a URL. Um bot de WhatsApp não recebe visita sozinho, então ele pode dormir.
- Pra isso o bot já tem um servidorzinho de saúde: quando roda no Render ele responde na URL do serviço com "Marcos tá vivo". Aí tu usa um monitor grátis (ex: https://uptimerobot.com, conta grátis) criando um monitor HTTP pra URL do teu serviço (tipo `https://marcos-bot.onrender.com`), pingando de 5 em 5 minutos. Cada ping acorda o serviço e ele não dorme.
- Sem o monitor, ele dorme e só acorda quando alguém abrir a URL dele ou quando tu reiniciar o serviço — e o grupo vai achar que ele sumiu. Com o monitor, ele fica online direto.

**Limites do grátis, falando a real:**
- **750 horas por mês** por workspace — dá pra um serviço o mês todo, mas se passar, os serviços grátis param até o mês seguinte.
- **Sem disco persistente no grátis:** os arquivos que o bot escreve enquanto roda (a pasta `./auth`, que é o login) **somem quando o serviço reinicia ou faz redeploy**. Na prática: se o Render reiniciar o serviço, o Marcos desloga e tu vai ter que digitar um código novo de 8 dígitos (vê o passo 4 de novo — leva 1 minuto). É chato, mas é a limitação do grátis. Pra resolver de vez, o Render cobra disco persistente e plano pago (a partir de $7/mês, sem dormir) — ou tu usa um VPS baratinho / celular deixado ligado.
- **512 MB de RAM e CPU compartilhada no grátis** — sobra pra um grupo de 6 pessoas e vídeo curtinho, mas não exagera em vídeo gigante.
- O `ffmpeg` já vem incluído no Render (a documentação oficial lista `ffmpeg` como disponível em build e em runtime nos runtimes nativos, Debian 12). Verificado na doc do Render em 7 dez 2026 — não precisa de comando extra nem de Docker. O `ffprobe` vem junto no mesmo pacote do `ffmpeg` no Debian, então o bot consegue ver a duração do vídeo. Se um dia o `ffprobe` sumir, o bot continua funcionando com os padrões (3s de figurinha, 10s de áudio) — ele só não saberia a duração exata.

---

## 8) ⚠️ AVISO IMPORTANTE — risco de banimento (lê com calma, mano)

O Marcos usa o **Baileys**, que é uma biblioteca **não-oficial** do WhatsApp. Ele finge ser o WhatsApp Web.

Isso quer dizer:

- **O WhatsApp pode banir o número usado pelo bot.** Pode ser ban temporário ou permanente.
- O risco é maior se o bot mandar muita mensagem, floodar o grupo, ou se alguém denunciar.
- Um grupo de 6 pessoas, com uso normal (alguns comandos por dia), tem risco **menor**, mas o risco **nunca é zero**.

**Como o Luiz decidiu usar o próprio número pessoal, o risco é dele e ele tá ciente:**

- Se o número for banido, tu perde o acesso ao teu WhatsApp pessoal naquele número: conversas, grupos, contatos e a prospecção das barbearias.
- Faz backup das conversas antes de ligar o bot: WhatsApp > Configurações > Conversas > Backup.
- Não usa o bot pra spam, pra mandar mensagem em massa, nem pra prospectar barbearia. O Marcos é só pro grupo Panenix.

**Se for banido, o que fazer:**

1. Não tenta logar de novo na hora várias vezes — espera.
2. Abre o WhatsApp normal e vê se aparece a opção de pedir revisão / recorrer do banimento.
3. Se for ban temporário, espera o prazo e não liga o bot de novo nesse número.
4. Se for permanente, tu vai precisar de outro número pra recuperar o WhatsApp.

**Como trocar pra um chip separado depois (recomendado):**

1. Compra um chip pré-pago baratinho, só pro Marcos.
2. No Render, muda a variável `PHONE_NUMBER` pro número novo e apaga a sessão antiga (reinicia o serviço com redeploy — sem disco persistente no grátis, a pasta `./auth` some sozinha no redeploy; se tiver rodando local, apaga a pasta `./auth`).
3. Pega o código novo de 8 dígitos nos logs e digita no WhatsApp do número novo (**Aparelhos conectados > Conectar com número de telefone**).
4. Adiciona esse número novo no grupo Panenix.
5. Pronto, teu número pessoal fica livre e seguro, e se o bot for banido, só o chip do bot cai.

> Se tu puder, faz isso desde o começo: chip separado = teu número safe. Usar o próprio é mais prático, mas é o que tem mais risco.

---

## Arquivos do projeto

```
marcos-bot/
├── index.js         # o bot todo: conexão, comandos, figurinha, !figaudio, áudio, IA, casamento e zoeira
├── couples.js       # sistema de casamento: pedidos, casais, divórcio, abraço e beijo
├── actions.js       # pack de zoeira: !bater, !matar, !atirar, !ship, !roleta e as frases de cada ação
├── data/
│   ├── couples.json          # casais salvos (criado pelo bot; NÃO vai pro GitHub)
│   └── couples.example.json  # exemplo do formato do arquivo
├── config.js        # nome, prefixo, grupo, personalidade e frases do !resumo
├── jokes.js         # piadas do !piada
├── package.json     # dependências e o comando npm start
├── render.yaml      # Blueprint do Render — cria o serviço já configurado
├── .env.example     # exemplo de variáveis — USE_PAIRING_CODE, PHONE_NUMBER, chaves de IA
├── .gitignore       # bloqueia auth, node_modules, .env e data/couples.json de ir pro GitHub
└── README.md        # esse arquivo aqui
```

## Limitações da v1.1

- **O `!figaudio` NÃO é a figurinha nativa com som.** A figurinha com som de verdade existe no WhatsApp desde nov/2026 (beta, liberando aos poucos), mas o Baileys 7.1.1 não sabe mandar uma — o bot manda figurinha animada + áudio separado, logo depois. Quando o Baileys oficial suportar, dá pra trocar. Vê o topo deste README.
- Figurinha animada do `!figaudio`: só os primeiros 3s do vídeo (pra caber em 500KB). Áudio: até os primeiros 10s. Vídeo maior que 16MB ele nem tenta.
- Áudio do `!audio` é gerado pelo Google TTS grátis — a voz é de robô, não é voz do Marcos de verdade. Texto muito longo é dividido em até 5 áudios.
- `!pergunta` precisa de internet e da chave da Groq / OpenAI. Sem chave, ele avisa e não quebra.
- No plano grátis do Render ele dorme depois de 15 min sem visita (usa o monitor de uptime do item 7 pra manter acordado) e a pasta `./auth` some quando o serviço reinicia — aí precisa digitar um código novo de 8 dígitos. É a limitação do grátis.
- **Os casais do `!casar` também resetam quando o serviço reinicia no Render grátis**, porque o `data/couples.json` some junto com a sessão. Se o grupo curtir o casamento, vale pensar num banquinho de verdade numa próxima versão.
- Não é bot oficial do WhatsApp. Vê o item 8.

---

Feito pro Luiz, pro Panenix, com o Marcos sendo o 6º membro. Bora zoar o grupo, mano. 🤖
