// Ações de zoeira do Marcos — roleplay igual aos bots que o pessoal usa
// no Discord (Lolita, Mudae, MarriageBot) e nos bots de zoeira do WhatsApp.
// Tudo de BRINCADEIRA, PG, sem violência de verdade: travesseiro, chinelo,
// pistola d'água, Nerf, confete, piada ruim, banana, cócegas.
// {a} = quem fez a ação, {b} = a vítima. O index.js troca {a} e {b} pelo
// @telefone com mentions, pra aparecer o nome da pessoa no grupo.
// NUNCA coloca nada gráfico aqui: sem sangue, sem faca, sem arma de verdade,
// sem "morreu de verdade". O !matar é sempre morte de desenho animado.

const lastIndex = {};

// Sorteia uma frase sem repetir a mesma duas vezes seguidas (quando der).
function pickLine(key, list) {
  if (!Array.isArray(list) || list.length === 0) return '';
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && lastIndex[key] === i) {
    i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  }
  lastIndex[key] = i;
  return list[i];
}

// Troca {a} e {b} pelos textos já prontos (ex: @telefone). Se não tiver
// vítima, {b} some — mas as frases solo só usam {a}, então tá safe.
function renderAction(template, aTag, bTag) {
  return String(template || '')
    .split('{a}').join(aTag || '')
    .split('{b}').join(bTag || '');
}

// Quando alguém tenta bater / matar / atirar NO BOT.
const botRefusals = [
  'Tenta de novo, eu sou o Marcos, não morro não. Sou bot, mano, não tenho corpo pra tu bater. 🤖',
  'Opa, em mim não, mano. Eu sou o Marcos, eu sou imortal (e sem corpo). Escolhe alguém humano do grupo aí.',
  'Akakakka tu tentou me acertar? Eu desvio de tudo, mano, sou feito de código. Tenta com outra pessoa.'
];

// Ações com alvo: {a} faz, {b} recebe. Tudo leve, de desenho animado.
const actionLines = {
  bater: [
    '{a} deu uma travesseirada em {b}. Foi tão forte que o travesseiro voou, mano.',
    '{a} bateu em {b} com um chinelo. Chinelo voador, clássico brasileiro. 🩴',
    '{a} deu um tapinha de almofada em {b}. Doeu só no orgulho, relaxa.',
    '{a} bateu em {b} com uma bexiga d\'água. Molhou tudo, o grupo inteiro riu.',
    '{a} acertou {b} com um rolo de papel higiênico. Arma mortal? Não. Engraçado? Muito.',
    '{a} deu um cascudo de mentirinha em {b}. Cascudo de amigo, sem maldade.'
  ],
  matar: [
    '{a} matou {b} com uma piada tão ruim que {b} morreu de vergonha alheia. F no chat.',
    '{a} matou {b} de cócegas. {b} riu tanto que caiu da cadeira. Descanse em paz, guerreiro(a) da zoeira.',
    '{a} derrotou {b} numa batalha de travesseiro. {b} caiu no sofá e não levantou mais (de preguiça).',
    '{a} matou {b} com uma pistola d\'água. {b} ficou todo(a) molhado(a) e foi de base. 💦',
    '{a} fez {b} tropeçar numa casca de banana. {b} voou, o grupo riu, e foi assim que acabou. 🍌',
    '{a} matou {b} de tédio contando uma história de 2 horas. {b} dormiu e não acordou mais (só no outro dia).'
  ],
  atirar: [
    '{a} atirou em {b} com uma pistola d\'água. Jato certeiro, {b} ficou encharcado(a). 💦',
    '{a} atirou confete em {b}. Era festa, mano, {b} ficou todo(a) colorido(a). 🎉',
    '{a} deu um tiro de Nerf em {b}. Dardinho de espuma, doeu só o orgulho.',
    '{a} atirou uma bexiga d\'água em {b} e acertou em cheio. Molhou até o celular.',
    '{a} atirou bolinha de papel em {b}. Precisão de sniper de papel, mano.'
  ],
  chutar: [
    '{a} chutou {b} de leve, que nem chute de criança no parquinho. {b} fingiu que doeu muito.',
    '{a} deu um chute de chinelo em {b}. Chinelo voou, {b} desviou por pouco.',
    '{a} chutou uma bolinha de meia em {b}. Foi o chute mais inofensivo da história do grupo.',
    '{a} tentou chutar {b} e errou feio, quase caiu. O grupo riu mais do tombo que do chute.'
  ],
  socar: [
    '{a} deu um soco de travesseiro em {b}. Soco fofinho, doeu só na almofada.',
    '{a} socou {b} com uma luva de pelúcia. Que soco mortal, mano, tô com medo (mentira).',
    '{a} deu um soquinho de leve em {b}. Foi tão leve que {b} nem sentiu, só riu.',
    '{a} desafiou {b} pra luta de travesseiro e ganhou. Soco de campeão, {b} caiu no sofá.'
  ],
  tapa: [
    '{a} deu um tapa de chinelo em {b}. Tapa clássico, ecoou no grupo inteiro. 🩴',
    '{a} deu um tapinha de leve em {b}. Nem doeu, foi só pra zoar mesmo.',
    '{a} deu um tapa de almofada em {b}. Almofada voadora, ninguém esperava.',
    '{a} tentou dar um tapa em {b} e {b} desviou no estilo Matrix. Que cena, mano.'
  ],
  morder: [
    '{a} mordeu {b} de mentirinha, que nem vampiro de festa junina. Só zoeira, sem machucar ninguém. 🧛',
    '{a} deu uma mordidinha no braço de {b}. Foi de leve, mano, nem marcou.',
    '{a} fingiu que ia morder {b} e {b} saiu correndo. Cena de desenho animado, total.',
    '{a} mordeu {b} que nem cachorrinho brincando. {b} riu e devolveu a mordida (de mentira).'
  ],
  empurrar: [
    '{a} empurrou {b} do sofá. {b} caiu no tapete, levantou rindo.',
    '{a} empurrou {b} pra dentro da piscina de bolinhas. {b} sumiu nas bolinhas, mano.',
    '{a} deu um empurrãozinho de leve em {b}. Foi tão leve que {b} nem saiu do lugar.',
    '{a} empurrou {b} na fila do lanche. {b} fingiu que caiu e o grupo inteiro riu.'
  ],
  assustar: [
    '{a} assustou {b} gritando "BU!" do nada. {b} pulou da cadeira, mano. 😱',
    '{a} colocou uma máscara de papelão e assustou {b}. Máscara mais assustadora do mundo (mentira, era feia só).',
    '{a} se escondeu atrás da porta e assustou {b} quando passou. {b} quase infartou de susto (de mentirinha).',
    '{a} assustou {b} com um barulho de peido de mentira. {b} riu tanto que esqueceu o susto.'
  ]
};

// Ações sozinho, sem alvo: só {a}.
const soloLines = {
  dancar: [
    '{a} começou a dançar no meio do grupo. Que passinho é esse, mano? Alguém filma.',
    '{a} tá dançando igual ninguém tá olhando. Só que todo mundo tá olhando, mano. 💃',
    '{a} puxou uma dancinha e o grupo inteiro entrou no ritmo. Virou festa do nada.',
    '{a} dançou tanto que cansou e sentou. Respeita o fôlego, mano.'
  ],
  chorar: [
    '{a} tá chorando de rir, mano. Não é tristeza não, é que a zoeira tá forte demais. 😭',
    '{a} chorou de tanto rir do grupo. Lágrimas de alegria, tá liberado.',
    '{a} fingiu que tava chorando pra ganhar pena do grupo. Ninguém caiu, mano.'
  ],
  rir: [
    '{a} tá rindo alto, mano. Akakakaka ecoou no grupo inteiro.',
    '{a} riu tanto que doeu a barriga. É, a piada era boa mesmo.',
    '{a} começou a rir do nada e contagiou o grupo inteiro. Ninguém sabe do que, mas tá todo mundo rindo.'
  ],
  dormir: [
    '{a} dormiu no meio da conversa. Acorda, mano, o grupo tá pegando fogo (de zoeira). 😴',
    '{a} capotou no sofá e tá roncando. Alguém cobre ele(a) com um cobertor aí.',
    '{a} foi dormir e deixou o grupo no vácuo. Boa noite, dorme com os anjinhos e com o Wi-Fi ligado.'
  ]
};

// !ship — compatibilidade de brincadeira. Porcentagem aleatória + comentário
// por faixa. É só zoeira, não é teste de verdade, tá?
function shipComment(pct) {
  if (pct >= 100) return '100%?! Casal perfeito, mano, já pode casar. Manda um !casar aí que eu mesmo faço a cerimônia. 💍';
  if (pct >= 81) return 'Quase perfeito, mano. O grupo aprova esse casal, tá liberado o romance.';
  if (pct >= 51) return 'Deu mais da metade, mano. Tem futuro, só precisa de um empurrãozinho (e talvez de um !casar).';
  if (pct >= 21) return 'Meio a meio, mano. Pode dar certo... ou pode virar só amizade mesmo. O tempo dirá.';
  return 'Slk, deu baixo, mano. Melhor continuar só na amizade (ou tenta de novo, a sorte muda). 😅';
}

module.exports = {
  actionLines,
  soloLines,
  shipComment,
  botRefusals,
  pickLine,
  renderAction
};
