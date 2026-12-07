// Marcos Bot v1.1 — bot do grupo Panenix no WhatsApp
// Feito com Baileys (@whiskeysockets/baileys). Conecta com QR code ou com
// código de 8 dígitos (pairing code), igual WhatsApp Web / aparelhos conectados.
// NÃO tenta logar sozinho: na primeira vez tu conecta com o WhatsApp do Luiz,
// por QR ou digitando o código de 8 dígitos. Padrão no celular: código (USE_PAIRING_CODE=true).
// Sessão salva na pasta ./auth — não apaga ela, senão pede login de novo.
// Não manda pra ninguém número, senha ou chave. Chave de IA vai no .env.
//
// !figaudio — verdade importante, respeita isso no código e no README:
// Figurinha com som DE VERDADE existe no WhatsApp: as "sound stickers"
// nativas chegaram em beta em 24 nov 2026 (WABetaInfo: beta Android
// 2.26.41.3 anunciou, 2.26.47.1 liberando aos poucos, também no iOS).
// Elas carregam o áudio junto da figurinha, mostram um íconezinho de som
// e tocam quando a pessoa toca nelas. Limites reportados: até 10s de áudio
// pra figurinha estática e até 5s pra animada. Mas é lançamento gradual —
// nem toda conta tem o recurso ainda.
// O problema é o BAILEYS, não o WhatsApp: o @whiskeysockets/baileys 7.1.1
// (que esse bot usa) NÃO sabe mandar figurinha com som. Verificado no
// pacote: o StickerMessage do proto não tem campo de áudio, e o
// audioStickerMessage existe só como FutureProofMessage opaco (campo 134),
// sem builder nem helper pra montar — não há sendStickerAudio no upstream.
// Uns forks afirmam que fazem (ex: @kaze012/ichigo-baileys sendStickerAudio,
// ESM-only, figurinha ESTÁTICA, montando o campo 134 na mão; e
// @eduh_dev021/baileys sendAudioSticker) — mas são experimentais, não
// verificados num celular de verdade, e trocar de biblioteca exigiria
// reescrever o bot. NÃO foi adotado.
// Por isso o !figaudio usa o fallback honesto: manda a figurinha animada
// (primeiros 3s do vídeo) e logo em seguida manda o áudio do vídeo como
// mensagem de voz. No grupo chega os dois juntos: figurinha mexendo + som.
// NÃO é a mesma coisa que a figurinha nativa com som (ela toca ao tocar na
// figurinha; aqui o som chega como áudio separado). Quando o Baileys oficial
// suportar, dá pra trocar o !figaudio pra figurinha nativa de verdade.

require('dotenv').config();
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);
const qrcode = require('qrcode-terminal');
const sharp = require('sharp');
const googleTTS = require('google-tts-api');
const pino = require('pino');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  downloadMediaMessage
} = require('@whiskeysockets/baileys');

const config = require('./config');
const jokes = require('./jokes');
const {
  CouplesStore,
  normalizeJid,
  phoneOf,
  hugLines,
  hugMarriedLines,
  kissLines,
  kissMarriedLines
} = require('./couples');
const {
  actionLines,
  soloLines,
  shipComment,
  botRefusals,
  pickLine,
  renderAction
} = require('./actions');

// Casais do Panenix — salvos em ./data/couples.json.
// No Render grátis o arquivo some quando o serviço reinicia (sem disco
// persistente), então os casais resetam — tá avisado no README.
const couples = new CouplesStore({
  dataPath: path.join(__dirname, 'data', 'couples.json')
});

const logger = pino({ level: 'silent' });
const PREFIX = config.prefix || '!';
const AUTH_DIR = path.join(__dirname, 'auth');

// ---------- utilidades ----------

function getText(msg) {
  const m = msg.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    ''
  );
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function splitText(text, max = 180) {
  // Google TTS não aceita texto muito longo de uma vez. Divide em pedaços.
  const words = text.split(' ');
  const chunks = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > max) {
      if (current) chunks.push(current.trim());
      current = word;
    } else {
      current = (current + ' ' + word).trim();
    }
  }
  if (current) chunks.push(current.trim());
  return chunks.slice(0, 5); // no máximo 5 áudios por comando, pra não floodar o grupo
}

async function reply(sock, msg, text) {
  const jid = msg.key.remoteJid;
  await sock.sendMessage(jid, { text }, { quoted: msg });
}

// ---------- casamento: quem mandou, quem foi marcado ----------

// Em grupo o remetente é msg.key.participant; no privado é remoteJid.
function getSenderJid(msg) {
  return normalizeJid(msg.key.participant || msg.key.remoteJid);
}

function getBotJid(sock) {
  return sock && sock.user && sock.user.id ? normalizeJid(sock.user.id) : null;
}

// Marcações (@pessoa) vêm em contextInfo.mentionedJid.
// Se não vier menção (ex: a pessoa digitou o número), tenta ler dígitos do argumento.
function getMentionedJid(msg, args) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  const mentioned = ctx?.mentionedJid;
  if (Array.isArray(mentioned) && mentioned.length > 0) {
    return normalizeJid(mentioned[0]);
  }
  const quotedParticipant = ctx?.participant;
  // Responder uma mensagem de alguém com !casar também vale como alvo.
  if (quotedParticipant && args.length === 0) {
    return normalizeJid(quotedParticipant);
  }
  const raw = (args[0] || '').replace(/\D/g, '');
  if (raw.length >= 10) return raw + '@s.whatsapp.net';
  return null;
}

// Todas as menções (@pessoa1 @pessoa2) — usado pelo !ship.
function getAllMentionedJids(msg) {
  const ctx = msg.message?.extendedTextMessage?.contextInfo;
  const mentioned = ctx?.mentionedJid;
  if (Array.isArray(mentioned)) return mentioned.map(normalizeJid).filter(Boolean);
  return [];
}

// Participantes do grupo (pra sortear vítima no !bater sem alvo e no !roleta).
async function getGroupParticipants(sock, jid) {
  try {
    const meta = await sock.groupMetadata(jid);
    return (meta?.participants || []).map((p) => normalizeJid(p.id)).filter(Boolean);
  } catch (_) {
    return [];
  }
}

// Alvo de uma ação de zoeira: menção primeiro, depois resposta a uma
// mensagem, depois número digitado. Sem nada disso, sorteia alguém do
// grupo (que não seja quem mandou nem o bot). Devolve null se não der.
async function resolveActionTarget(sock, msg, args) {
  const mentioned = getMentionedJid(msg, args);
  if (mentioned) return mentioned;
  const jid = msg.key.remoteJid;
  const sender = getSenderJid(msg);
  const botJid = getBotJid(sock);
  const parts = await getGroupParticipants(sock, jid);
  const pool = parts.filter((p) => p !== sender && p !== botJid);
  if (pool.length > 0) return pickRandom(pool);
  return null;
}

// "@5561999999999" — o WhatsApp troca pelo nome do contato quando vai com mentions.
function mentionTag(jid) {
  return '@' + phoneOf(jid);
}

function fillTemplate(template, a, b) {
  return template.split('{a}').join(mentionTag(a)).split('{b}').join(mentionTag(b));
}

function formatDateBR(iso) {
  try {
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch (_) {
    return iso;
  }
}

// ---------- IA (!pergunta / !marcos) ----------

async function askAI(question) {
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();

  // Sem chave, não inventa: avisa com zoeira e explica como arrumar.
  if (!groqKey && !openaiKey) {
    return (
      'mds, mano, meu cérebro de IA tá offline akakakka\n\n' +
      'O Luiz ainda não colocou a chave da Groq no .env. É de graça, rapidinho:\n' +
      '1. Entra em console.groq.com/keys e cria uma chave\n' +
      '2. Coloca GROQ_API_KEY=sua_chave no arquivo .env\n' +
      '3. Reinicia o bot com npm start\n\n' +
      'Enquanto isso eu só sei contar piada e fazer figurinha. Tenta !piada aí.'
    );
  }

  const useGroq = Boolean(groqKey);
  const url = useGroq
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://api.openai.com/v1/chat/completions';
  const model = useGroq ? config.groqModel : config.openaiModel;
  const apiKey = useGroq ? groqKey : openaiKey;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        temperature: 0.9,
        max_tokens: 300,
        messages: [
          { role: 'system', content: config.personality },
          { role: 'user', content: question }
        ]
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.log('[Marcos] Erro da IA:', res.status, errText.slice(0, 200));
      return 'slk, minha IA bugou agora, mano. Tenta de novo daqui a pouco que eu já volto. Se continuar, o Luiz vê a chave no .env.';
    }

    const data = await res.json();
    const answer = data?.choices?.[0]?.message?.content?.trim();
    if (!answer) return 'Mano, perguntei pra IA e ela ficou muda. Tenta de novo aí.';
    return answer;
  } catch (e) {
    console.log('[Marcos] Erro ao chamar IA:', e.message);
    return 'Mds, deu erro na minha IA, mano. Internet caiu ou a chave tá errada. Tenta !piada enquanto isso.';
  }
}

// ---------- figurinha ----------

async function getImageBuffer(sock, msg) {
  const m = msg.message || {};

  // 1) A própria mensagem é uma imagem (com a legenda !figurinha)
  if (m.imageMessage) {
    return await downloadMediaMessage(
      msg,
      'buffer',
      {},
      { logger, reuploadRequest: sock.updateMediaMessage }
    );
  }

  // 2) Respondeu uma imagem com !figurinha
  const ctx = m.extendedTextMessage?.contextInfo;
  const quoted = ctx?.quotedMessage;
  if (quoted?.imageMessage) {
    const quotedMsg = {
      key: {
        remoteJid: msg.key.remoteJid,
        fromMe: false,
        id: ctx.stanzaId || msg.key.id,
        participant: ctx.participant || undefined
      },
      message: quoted
    };
    return await downloadMediaMessage(
      quotedMsg,
      'buffer',
      {},
      { logger, reuploadRequest: sock.updateMediaMessage }
    );
  }

  return null;
}

async function handleSticker(sock, msg) {
  const jid = msg.key.remoteJid;
  const buffer = await getImageBuffer(sock, msg).catch((e) => {
    console.log('[Marcos] Erro ao baixar imagem:', e.message);
    return null;
  });

  if (!buffer) {
    await reply(
      sock,
      msg,
      'Mano, pra virar figurinha tem que ter foto, né akakakka\n\n' +
      'Faz assim: responde uma foto com !figurinha, ou manda a foto com a legenda !figurinha.'
    );
    return;
  }

  try {
    const webp = await sharp(buffer)
      .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp()
      .toBuffer();
    await sock.sendMessage(jid, { sticker: webp }, { quoted: msg });
  } catch (e) {
    console.log('[Marcos] Erro ao converter figurinha:', e.message);
    await reply(sock, msg, 'Slk, não consegui converter essa imagem em figurinha, mano. Tenta outra foto aí.');
  }
}

// ---------- !figaudio: vídeo vira figurinha animada + áudio ----------
// Fallback honesto (vê o comentário no topo do arquivo): a figurinha nativa
// com som existe no WhatsApp desde nov/2026, mas o Baileys 7.1.1 não sabe
// mandar uma. Então o bot manda figurinha animada + áudio do vídeo como
// mensagem de voz, logo em seguida. Não é a figurinha nativa com som —
// o som aqui chega como áudio separado, e o bot não finge que é igual.
// Precisa do ffmpeg instalado no sistema (não é pacote npm): no Render ele
// já vem incluído (docs do Render: ffmpeg disponível em build e runtime);
// no Termux é `pkg install ffmpeg`, no PC baixa em ffmpeg.org. Sem ffmpeg,
// esse comando não funciona — o bot avisa isso em português, não quebra.

const MAX_FIGAUDIO_STICKER_SECONDS = 3; // figurinha animada: só os primeiros 3s
const MAX_FIGAUDIO_AUDIO_SECONDS = 10; // áudio: até os primeiros 10s
const MAX_STICKER_BYTES = 500 * 1024; // WhatsApp pede figurinha com menos de 500KB

async function probeVideo(filePath) {
  // Retorna { duration: number|null, hasAudio: boolean }. Se o ffprobe
  // falhar, devolve null/false e o bot continua com os padrões (3s / 10s).
  try {
    const { stdout: durOut } = await execFileAsync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration',
      '-of', 'csv=p=0', filePath
    ], { timeout: 15000 });
    const duration = parseFloat((durOut || '').trim());
    const { stdout: streamsOut } = await execFileAsync('ffprobe', [
      '-v', 'error', '-show_entries', 'stream=codec_type',
      '-of', 'csv=p=0', filePath
    ], { timeout: 15000 });
    const hasAudio = (streamsOut || '').split('\n').some((line) => line.trim() === 'audio');
    return { duration: Number.isFinite(duration) ? duration : null, hasAudio };
  } catch (e) {
    // Se o ffprobe falhar, não dá pra saber se tem áudio — tenta extrair
    // mesmo assim (se não tiver áudio, a extração sai vazia e o bot avisa).
    console.log('[Marcos] ffprobe falhou (tenta extrair o áudio mesmo assim):', e.message);
    return { duration: null, hasAudio: true };
  }
}

async function convertVideoToSticker(inputPath, outputPath, fps = 10, quality = 75) {
  // Vídeo -> WebP animado 512x512, sem áudio, em loop. fps baixo e qualidade
  // menor ajudam a caber nos 500KB. Se ficar grande, o bot tenta de novo menor.
  await execFileAsync('ffmpeg', [
    '-y', '-i', inputPath,
    '-t', String(MAX_FIGAUDIO_STICKER_SECONDS),
    '-vf', 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,fps=' + fps,
    '-an',
    '-c:v', 'libwebp',
    '-loop', '0',
    '-pix_fmt', 'yuva420p',
    '-quality', String(quality),
    outputPath
  ], { timeout: 60000 });
}

async function extractAudio(inputPath, outputPath) {
  // Vídeo -> OGG/Opus (o formato de áudio de voz do WhatsApp), até 10s.
  await execFileAsync('ffmpeg', [
    '-y', '-i', inputPath,
    '-t', String(MAX_FIGAUDIO_AUDIO_SECONDS),
    '-vn',
    '-c:a', 'libopus',
    '-b:a', '64k',
    outputPath
  ], { timeout: 60000 });
}

async function getVideoBuffer(sock, msg) {
  const m = msg.message || {};

  // 1) A própria mensagem é um vídeo (com a legenda !figaudio)
  if (m.videoMessage) {
    return await downloadMediaMessage(
      msg,
      'buffer',
      {},
      { logger, reuploadRequest: sock.updateMediaMessage }
    );
  }

  // 2) Respondeu um vídeo com !figaudio
  const ctx = m.extendedTextMessage?.contextInfo;
  const quoted = ctx?.quotedMessage;
  if (quoted?.videoMessage) {
    const quotedMsg = {
      key: {
        remoteJid: msg.key.remoteJid,
        fromMe: false,
        id: ctx.stanzaId || msg.key.id,
        participant: ctx.participant || undefined
      },
      message: quoted
    };
    return await downloadMediaMessage(
      quotedMsg,
      'buffer',
      {},
      { logger, reuploadRequest: sock.updateMediaMessage }
    );
  }

  return null;
}

async function handleFigAudio(sock, msg) {
  const jid = msg.key.remoteJid;

  const buffer = await getVideoBuffer(sock, msg).catch((e) => {
    console.log('[Marcos] Erro ao baixar vídeo:', e.message);
    return null;
  });

  if (!buffer) {
    await reply(
      sock,
      msg,
      'Mano, pra virar figurinha com áudio tem que ter vídeo, né akakakka\n\n' +
      'Faz assim: responde um vídeo com !figaudio, ou manda o vídeo com a legenda !figaudio. Vídeo curtinho, até uns 10 segundinhos, que fica top.'
    );
    return;
  }

  // Vídeo muito grande: nem tenta converter, avisa direto.
  if (buffer.length > 16 * 1024 * 1024) {
    await reply(sock, msg, 'Slk, esse vídeo tá muito grande, mano (mais de 16MB). Manda um vídeo mais curtinho, até 10 segundos, que eu faço na hora.');
    return;
  }

  let tmpDir = null;
  try {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'marcos-figaudio-'));
    const inputPath = path.join(tmpDir, 'video.mp4');
    const stickerPath = path.join(tmpDir, 'sticker.webp');
    const audioPath = path.join(tmpDir, 'audio.ogg');
    fs.writeFileSync(inputPath, buffer);

    const { duration, hasAudio } = await probeVideo(inputPath);
    const trimmedNote = duration && duration > MAX_FIGAUDIO_AUDIO_SECONDS
      ? ` (cortei, o vídeo tinha ${Math.round(duration)}s — peguei só os primeiros 3s pra figurinha e 10s de áudio)`
      : '';

    // 1) Figurinha animada — tenta caber em 500KB, diminuindo se precisar.
    let stickerBuf = null;
    const attempts = [
      { fps: 10, quality: 75 },
      { fps: 8, quality: 50 },
      { fps: 6, quality: 40 }
    ];
    for (const attempt of attempts) {
      try {
        await convertVideoToSticker(inputPath, stickerPath, attempt.fps, attempt.quality);
        const buf = fs.readFileSync(stickerPath);
        if (buf.length > 0 && buf.length <= MAX_STICKER_BYTES) {
          stickerBuf = buf;
          break;
        }
        // Grande demais: tenta a próxima, mais leve. Guarda a última mesmo assim.
        stickerBuf = buf;
        console.log('[Marcos] Figurinha ficou grande:', buf.length, 'bytes, tentando mais leve...');
      } catch (e) {
        console.log('[Marcos] Tentativa de figurinha falhou:', e.message);
      }
    }

    if (!stickerBuf || stickerBuf.length === 0) {
      await reply(sock, msg, 'Mds, não consegui transformar esse vídeo em figurinha, mano. Tenta outro vídeo, de preferência curtinho e com menos de 10 segundos.');
      return;
    }

    // 2) Figurinha primeiro, áudio logo depois — chegam juntos no grupo.
    await sock.sendMessage(jid, { sticker: stickerBuf }, { quoted: msg });

    if (!hasAudio) {
      await reply(
        sock,
        msg,
        'A figurinha animada tá aí, mano! Só que esse vídeo não tinha som, então não tinha áudio pra mandar junto.' + trimmedNote
      );
      return;
    }

    try {
      await extractAudio(inputPath, audioPath);
      const audioBuf = fs.readFileSync(audioPath);
      if (audioBuf.length > 0) {
        await sock.sendMessage(
          jid,
          { audio: audioBuf, mimetype: 'audio/ogg; codecs=opus', ptt: true },
          { quoted: msg }
        );
        if (trimmedNote) {
          await reply(sock, msg, 'Pronto, mano! Figurinha animada + áudio do vídeo.' + trimmedNote);
        }
      } else {
        await reply(sock, msg, 'A figurinha tá aí! O áudio veio vazio, mano — o vídeo deve ter som muito baixinho ou sem faixa de áudio de verdade.');
      }
    } catch (e) {
      console.log('[Marcos] Erro ao extrair áudio:', e.message);
      await reply(sock, msg, 'A figurinha animada tá aí, mano! Só o áudio que não saiu dessa vez — tenta de novo ou manda outro vídeo.');
    }
  } catch (e) {
    console.log('[Marcos] Erro no !figaudio:', e.message);
    const isFfmpegMissing = /ffmpeg/i.test(e.message) || e.code === 'ENOENT';
    await reply(
      sock,
      msg,
      isFfmpegMissing
        ? 'Mano, tá faltando o ffmpeg aqui onde o bot tá rodando, sem ele eu não consigo fazer figurinha de vídeo. No Render ele já vem incluído — se deu esse erro lá, fala com o Luiz. Se for no celular com Termux, roda: pkg install ffmpeg — e depois liga o bot de novo.'
        : 'Slk, deu erro pra fazer tua figurinha com áudio, mano. Tenta de novo com um vídeo mais curtinho, até 10 segundinhos.'
    );
  } finally {
    // Limpa os arquivos temporários do vídeo.
    if (tmpDir) {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) { /* tanto faz */ }
    }
  }
}

// ---------- áudio (TTS grátis) ----------

async function handleAudio(sock, msg, text) {
  const jid = msg.key.remoteJid;

  if (!text) {
    await reply(sock, msg, 'Mano, manda o texto junto, tipo assim:\n!audio fala aí galera do Panenix, bora zoar');
    return;
  }

  const chunks = splitText(text);
  try {
    for (const chunk of chunks) {
      const url = googleTTS.getAudioUrl(chunk, {
        lang: 'pt-BR',
        slow: false,
        host: 'https://translate.google.com'
      });
      const res = await fetch(url);
      if (!res.ok) throw new Error('TTS respondeu ' + res.status);
      const arrayBuf = await res.arrayBuffer();
      const audioBuf = Buffer.from(arrayBuf);
      await sock.sendMessage(
        jid,
        { audio: audioBuf, mimetype: 'audio/mpeg', ptt: true },
        { quoted: msg }
      );
    }
  } catch (e) {
    console.log('[Marcos] Erro no TTS:', e.message);
    await reply(sock, msg, 'Mds, não consegui gerar o áudio agora, mano. Tenta de novo com um texto mais curto.');
  }
}

// ---------- zoeira: bater, matar, atirar e o resto do roleplay ----------
// Tudo de brincadeira, PG: travesseiro, chinelo, pistola d'água, Nerf,
// confete, piada ruim, banana. O !matar é morte de desenho animado, nunca
// violência de verdade. As frases ficam em actions.js.

async function handleAction(sock, msg, key, args) {
  const jid = msg.key.remoteJid;
  const sender = getSenderJid(msg);
  const botJid = getBotJid(sock);
  const target = await resolveActionTarget(sock, msg, args);

  if (!target) {
    await reply(sock, msg, `Mano, ação em quem? Faz assim: ${PREFIX}${key} @Anna — marca a pessoa, ou responde a mensagem dela com ${PREFIX}${key}.`);
    return;
  }
  if (botJid && target === botJid) {
    await reply(sock, msg, pickRandom(botRefusals));
    return;
  }

  const line = pickLine(key, actionLines[key]);
  const text = renderAction(line, mentionTag(sender), mentionTag(target));
  await sock.sendMessage(jid, { text, mentions: [sender, target] }, { quoted: msg });
}

async function handleSoloAction(sock, msg, key) {
  const jid = msg.key.remoteJid;
  const sender = getSenderJid(msg);
  const line = pickLine(key, soloLines[key]);
  const text = renderAction(line, mentionTag(sender), mentionTag(sender));
  await sock.sendMessage(jid, { text, mentions: [sender] }, { quoted: msg });
}

async function handleShip(sock, msg) {
  const jid = msg.key.remoteJid;
  const sender = getSenderJid(msg);
  const botJid = getBotJid(sock);
  const mentioned = getAllMentionedJids(msg);

  let a;
  let b;
  if (mentioned.length >= 2) {
    [a, b] = mentioned;
  } else if (mentioned.length === 1) {
    a = sender;
    b = mentioned[0];
  } else {
    // Sem menção: tenta a pessoa da mensagem respondida, senão sorteia alguém.
    const quoted = getMentionedJid(msg, []);
    if (quoted) {
      a = sender;
      b = quoted;
    } else {
      const parts = await getGroupParticipants(sock, jid);
      const pool = parts.filter((p) => p !== sender && p !== botJid);
      if (pool.length === 0) {
        await reply(sock, msg, `Mano, pra shippar tem que marcar alguém, né? Faz assim: ${PREFIX}ship @Anna @Léo — ou ${PREFIX}ship @Anna que eu shippo tu com ela.`);
        return;
      }
      a = sender;
      b = pickRandom(pool);
    }
  }

  if ((botJid && (a === botJid || b === botJid))) {
    await reply(sock, msg, 'Ship comigo? Mano, eu sou um bot, eu nem tenho coração. Shippa com alguém humano do grupo aí.');
    return;
  }
  if (a === b) {
    await sock.sendMessage(jid, {
      text: `💘 Ship do ${config.groupName}: ${mentionTag(a)} + ${mentionTag(a)} = 100%!\n\nAmor próprio, mano. Tu se ama, e tá certo.`,
      mentions: [a]
    }, { quoted: msg });
    return;
  }

  const pct = Math.floor(Math.random() * 101);
  await sock.sendMessage(jid, {
    text: `💘 Ship do ${config.groupName}: ${mentionTag(a)} + ${mentionTag(b)} = ${pct}%\n\n${shipComment(pct)}`,
    mentions: [a, b]
  }, { quoted: msg });
}

async function handleRoleta(sock, msg) {
  const jid = msg.key.remoteJid;
  const botJid = getBotJid(sock);
  const parts = await getGroupParticipants(sock, jid);
  const pool = parts.filter((p) => p !== botJid);
  if (pool.length === 0) {
    await reply(sock, msg, `Mano, não consegui ver quem tá no grupo pra sortear. Manda o ${PREFIX}roleta lá no Panenix que funciona.`);
    return;
  }
  const chosen = pickRandom(pool);
  await sock.sendMessage(jid, {
    text: `🎡 ROLETA DO ${config.groupName.toUpperCase()}!\n\nA vítima (ou o herói) da zoeira de hoje é... ${mentionTag(chosen)}!\n\nGrupo, escolham o castigo de brincadeira: um ${PREFIX}bater, um ${PREFIX}beijo ou um ${PREFIX}ship com alguém?`,
    mentions: [chosen]
  }, { quoted: msg });
}

// ---------- comandos ----------

function helpText() {
  return (
    `E aí, galera do ${config.groupName}! Eu sou o ${config.botName}, o 6º membro do grupo akakakka\n\n` +
    `Comandos (começa tudo com ${PREFIX}):\n\n` +
    `${PREFIX}ajuda — mostra essa lista aqui\n` +
    `${PREFIX}figurinha — responde uma foto com isso, ou manda a foto com essa legenda, que eu transformo em figurinha\n` +
    `${PREFIX}figaudio — manda um vídeo com !figaudio e ele vira figurinha animada + áudio\n` +
    `${PREFIX}audio <texto> — eu leio o texto e mando em áudio. Ex: ${PREFIX}audio fala aí, mano\n` +
    `${PREFIX}piada — eu conto uma piada (ruim, mas conto)\n` +
    `${PREFIX}pergunta <pergunta> — pergunta qualquer coisa pra minha IA. Ex: ${PREFIX}pergunta qual o melhor corte de cabelo?\n` +
    `${PREFIX}marcos <pergunta> — é a mesma coisa que !pergunta\n` +
    `${PREFIX}resumo — resumo zoado do ${config.groupName}\n` +
    `${PREFIX}ping — só pra ver se eu tô vivo\n\n` +
    `Casamento (igual a Lolita do Discord):\n` +
    `${PREFIX}casar @pessoa — pede alguém em casamento (a pessoa tem 60s pra responder)\n` +
    `${PREFIX}aceitar — aceita um pedido de casamento que fizeram pra tu\n` +
    `${PREFIX}recusar — recusa um pedido de casamento que fizeram pra tu\n` +
    `${PREFIX}divorcio — termina teu casamento (pede confirmação com ${PREFIX}divorcio sim)\n` +
    `${PREFIX}casal — vê com quem tu tá casado(a), ou com quem @pessoa tá casada\n` +
    `${PREFIX}casais — lista todos os casais do grupo\n` +
    `${PREFIX}abraco @pessoa — dá um abraço em alguém (mais fofo se for teu par)\n` +
    `${PREFIX}beijo @pessoa — manda um beijo pra alguém (mais romântico se for teu par)\n\n` +
    `Zoeira (estilo Lolita / bots de Discord, tudo de brincadeira):\n` +
    `${PREFIX}bater @pessoa, ${PREFIX}matar @pessoa, ${PREFIX}atirar @pessoa — zoeira de mentirinha (sem alvo eu sorteio alguém)\n` +
    `${PREFIX}chutar @pessoa, ${PREFIX}socar @pessoa, ${PREFIX}tapa @pessoa, ${PREFIX}morder @pessoa, ${PREFIX}empurrar @pessoa, ${PREFIX}assustar @pessoa\n` +
    `${PREFIX}dancar, ${PREFIX}chorar, ${PREFIX}rir, ${PREFIX}dormir — só tu, sem alvo\n` +
    `${PREFIX}ship @pessoa1 @pessoa2 — compatibilidade de brincadeira do casal (ou ${PREFIX}ship @pessoa pra shippar tu com ela)\n` +
    `${PREFIX}roleta — sorteia alguém do grupo pra ser a vítima da zoeira\n\n` +
    `Dono: ${config.ownerName}. Se eu sumir, cobra ele.`
  );
}

async function handleCommand(sock, msg, command, args, fullText) {
  const jid = msg.key.remoteJid;

  switch (command) {
    case 'ajuda':
    case 'menu':
    case 'help':
      await reply(sock, msg, helpText());
      break;

    case 'ping':
      await reply(sock, msg, 'Tô vivo, mano. E tu, tá vivo ou só lendo o grupo? akakakka');
      break;

    case 'figurinha':
    case 'sticker':
      await handleSticker(sock, msg);
      break;

    case 'figaudio':
      await handleFigAudio(sock, msg);
      break;

    case 'audio':
      await handleAudio(sock, msg, args.join(' ').trim());
      break;

    case 'piada':
      await reply(sock, msg, pickRandom(jokes));
      break;

    case 'pergunta':
    case 'marcos': {
      const question = args.join(' ').trim();
      if (!question) {
        await reply(sock, msg, `Mano, pergunta alguma coisa, né? Tipo assim:\n${PREFIX}pergunta quem é o mais bonito do ${config.groupName}?`);
        break;
      }
      // Avisa que tá pensando, pra não parecer que travou
      await sock.sendMessage(jid, { text: 'Calma aí, mano, deixa eu pensar...' }, { quoted: msg }).catch(() => {});
      const answer = await askAI(question);
      await reply(sock, msg, answer);
      break;
    }

    case 'resumo':
      await reply(sock, msg, pickRandom(config.resumoLines));
      break;

    // ---------- casamento (igual a Lolita do Discord) ----------
    case 'casar': {
      if (!jid.endsWith('@g.us')) {
        await reply(sock, msg, 'Mano, casamento é coisa de grupo, né? Manda o !casar lá no Panenix, marcando a pessoa.');
        break;
      }
      const sender = getSenderJid(msg);
      const target = getMentionedJid(msg, args);
      const result = couples.propose({ proposer: sender, target, groupJid: jid, botJid: getBotJid(sock) });
      if (!result.ok) {
        if (result.code === 'no_target') {
          await reply(sock, msg, 'Mano, pra casar tem que marcar alguém, né? Faz assim: !casar @Anna (marca a pessoa na mensagem).');
        } else if (result.code === 'self') {
          await reply(sock, msg, 'Akakakka tu não pode casar com tu mesmo, mano. Escolhe alguém do grupo aí.');
        } else if (result.code === 'bot') {
          await reply(sock, msg, 'Mds, tu quer casar COMIGO? Eu sou um bot, mano, eu nem tenho corpo. Escolhe alguém humano do grupo.');
        } else if (result.code === 'proposer_married') {
          await reply(sock, msg, `Slk, mano, tu já tá casado(a) com ${mentionTag(result.partner)}! Quer casar com quantas pessoas? Primeiro resolve o !divorcio aí.`);
        } else if (result.code === 'target_married') {
          await reply(sock, msg, `Ih, mano, ${mentionTag(target)} já tá casado(a) com ${mentionTag(result.partner)}. Tu chegou tarde, tenta outra pessoa.`);
        } else if (result.code === 'target_pending') {
          await reply(sock, msg, `${mentionTag(target)} já tem um pedido de casamento esperando resposta, mano. Deixa a pessoa responder primeiro.`);
        } else if (result.code === 'proposer_pending') {
          await reply(sock, msg, `Mano, tu já fez um pedido e tá esperando resposta de ${mentionTag(result.existing.target)}. Resolve aquele primeiro.`);
        }
        break;
      }
      await sock.sendMessage(jid, {
        text:
          `💍 EITA, PEDIDO DE CASAMENTO NO ${config.groupName.toUpperCase()}!\n\n` +
          `${mentionTag(sender)} pediu ${mentionTag(target)} em casamento!\n\n` +
          `${mentionTag(target)}, responde aí em até 60 segundos:\n` +
          `✅ ${PREFIX}aceitar — pra casar\n` +
          `❌ ${PREFIX}recusar — pra deixar o(a) coitado(a) no vácuo`,
        mentions: [sender, target]
      }, { quoted: msg });
      break;
    }

    case 'aceitar': {
      const sender = getSenderJid(msg);
      const result = couples.accept({ target: sender, groupJid: jid });
      if (!result.ok) {
        await reply(sock, msg, 'Mano, não tem nenhum pedido de casamento pra tu responder. Ninguém te pediu em casamento (ainda). Manda um !casar pra alguém que tu gosta.');
        break;
      }
      const { a, b } = result.couple;
      await sock.sendMessage(jid, {
        text:
          `💍💍 CASAMENTO NO ${config.groupName.toUpperCase()}! 💍💍\n\n` +
          `${mentionTag(a)} e ${mentionTag(b)} estão oficialmente CASADOS! 🎉\n` +
          `Que o grupo abençoe esse casal. Que dure mais que o carregador do Luiz.\n` +
          `Usem ${PREFIX}casal pra ver desde quando, e ${PREFIX}beijo pra comemorar.`,
        mentions: [a, b]
      }, { quoted: msg });
      break;
    }

    case 'recusar': {
      const sender = getSenderJid(msg);
      const result = couples.decline({ target: sender, groupJid: jid });
      if (!result.ok) {
        await reply(sock, msg, 'Mano, não tem nenhum pedido de casamento pra tu recusar. Tá tudo tranquilo por aqui.');
        break;
      }
      await sock.sendMessage(jid, {
        text:
          `💔 ${mentionTag(result.proposal.proposer)} foi REJEITADO(A) por ${mentionTag(result.proposal.target)}...\n\n` +
          `F mano, o coração do(a) coitado(a) tá em pedaços. Mas sem mágoa, tá? O grupo segue unido. Quem sabe numa próxima, ${mentionTag(result.proposal.proposer)}.`,
        mentions: [result.proposal.proposer, result.proposal.target]
      }, { quoted: msg });
      break;
    }

    case 'divorcio': {
      const sender = getSenderJid(msg);
      const confirmed = (args[0] || '').toLowerCase() === 'sim';
      const result = couples.requestDivorce({ sender, groupJid: jid, confirmed });
      if (!result.ok) {
        await reply(sock, msg, 'Mano, tu nem tá casado(a). Não tem casamento pra terminar, pode ficar tranquilo(a) e solteiro(a).');
        break;
      }
      if (result.needsConfirm) {
        await reply(
          sock,
          msg,
          result.alreadyAsked
            ? `Mano, eu já te perguntei: tem certeza que quer se divorciar de ${mentionTag(result.partner)}? Se for pra valer, manda ${PREFIX}divorcio sim.`
            : `Eita, mano, tem certeza que quer se divorciar de ${mentionTag(result.partner)}? 💔\n\nSe for pra valer mesmo, manda ${PREFIX}divorcio sim em até 60 segundos.`
        );
        break;
      }
      await sock.sendMessage(jid, {
        text:
          `💔 DIVÓRCIO NO ${config.groupName.toUpperCase()}!\n\n` +
          `${mentionTag(sender)} e ${mentionTag(result.partner)} não são mais um casal.\n` +
          `O amor acabou, o grupo continua. Agora os dois tão solteiros de novo — quem quiser, é só mandar um ${PREFIX}casar.`,
        mentions: [sender, result.partner]
      }, { quoted: msg });
      break;
    }

    case 'casal':
    case 'parceiro':
    case 'parceira': {
      const sender = getSenderJid(msg);
      const who = getMentionedJid(msg, args) || sender;
      const marriage = couples.findMarriage(who);
      if (!marriage) {
        const text = who === sender
          ? 'Tu tá solteiro(a), mano, livre, leve e solto(a). Se quiser casar, manda um !casar @pessoa aí.'
          : `${mentionTag(who)} tá solteiro(a), mano. Livre no mercado do Panenix.`;
        await sock.sendMessage(jid, { text, mentions: [who] }, { quoted: msg });
        break;
      }
      const partner = marriage.a === who ? marriage.b : marriage.a;
      await sock.sendMessage(jid, {
        text: `💍 ${mentionTag(who)} tá casado(a) com ${mentionTag(partner)} desde ${formatDateBR(marriage.since)}. Casal oficial do ${config.groupName}, respeita.`,
        mentions: [who, partner]
      }, { quoted: msg });
      break;
    }

    case 'casais': {
      const list = couples.listCouples();
      if (list.length === 0) {
        await reply(sock, msg, `Ninguém tá casado no ${config.groupName} ainda, mano. Tá todo mundo solteiro. Quem vai ser o primeiro casal? Manda um !casar @pessoa aí.`);
        break;
      }
      const lines = list.map((c, i) => `${i + 1}. ${mentionTag(c.a)} ❤️ ${mentionTag(c.b)} — desde ${formatDateBR(c.since)}`);
      const mentions = list.flatMap((c) => [c.a, c.b]);
      await sock.sendMessage(jid, {
        text: `💍 Casais do ${config.groupName}:\n\n${lines.join('\n')}\n\nTotal: ${list.length} casal(is). Que amor, mano.`,
        mentions
      }, { quoted: msg });
      break;
    }

    case 'abraco':
    case 'abraço': {
      const sender = getSenderJid(msg);
      const target = getMentionedJid(msg, args);
      if (!target) {
        await reply(sock, msg, `Mano, abraço em quem? Faz assim: ${PREFIX}abraco @Anna.`);
        break;
      }
      if (target === sender) {
        await reply(sock, msg, 'Auto-abraço, mano? Tudo bem, tu merece um abraço mesmo. 🤗');
        break;
      }
      const botJid = getBotJid(sock);
      if (botJid && target === botJid) {
        await reply(sock, msg, 'Opa, abraço pra mim? Valeu, mano, eu retribuo: 🤗🤖');
        break;
      }
      const married = couples.areMarriedToEachOther(sender, target);
      const line = pickRandom(married ? hugMarriedLines : hugLines);
      await sock.sendMessage(jid, { text: fillTemplate(line, sender, target), mentions: [sender, target] }, { quoted: msg });
      break;
    }

    case 'beijo': {
      const sender = getSenderJid(msg);
      const target = getMentionedJid(msg, args);
      if (!target) {
        await reply(sock, msg, `Mano, beijo em quem? Faz assim: ${PREFIX}beijo @Anna.`);
        break;
      }
      if (target === sender) {
        await reply(sock, msg, 'Beijo em tu mesmo? Isso é autoestima, mano, respeito. 😘');
        break;
      }
      const botJid = getBotJid(sock);
      if (botJid && target === botJid) {
        await reply(sock, msg, 'Beijo pra mim? Mano, eu sou um bot, eu nem tenho boca. Mas valeu o carinho. 😘🤖');
        break;
      }
      const married = couples.areMarriedToEachOther(sender, target);
      const line = pickRandom(married ? kissMarriedLines : kissLines);
      await sock.sendMessage(jid, { text: fillTemplate(line, sender, target), mentions: [sender, target] }, { quoted: msg });
      break;
    }

    // ---------- zoeira: roleplay de brincadeira ----------
    case 'bater':
    case 'matar':
    case 'atirar':
    case 'chutar':
    case 'socar':
    case 'tapa':
    case 'morder':
    case 'empurrar':
    case 'assustar':
      await handleAction(sock, msg, command, args);
      break;

    case 'dancar':
    case 'dançar':
    case 'chorar':
    case 'rir':
    case 'dormir':
      await handleSoloAction(sock, msg, command === 'dançar' ? 'dancar' : command);
      break;

    case 'ship':
      await handleShip(sock, msg);
      break;

    case 'roleta':
    case 'sorteio':
      await handleRoleta(sock, msg);
      break;

    default:
      // Comando desconhecido: não floodar o grupo. Só avisa de leve.
      await reply(sock, msg, `Mano, não conheço esse comando não. Manda ${PREFIX}ajuda que eu te mostro o que eu sei fazer.`);
      break;
  }
}

// ---------- conexão ----------

async function startBot() {
  if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    browser: ['Marcos Bot', 'Chrome', '1.0.0']
    // Baileys v7 não tem mais printQRInTerminal.
    // O QR vem no evento connection.update e a gente imprime com qrcode-terminal.
  });

  sock.ev.on('creds.update', saveCreds);

  // Pedido de casamento expirou (60s sem resposta): avisa no grupo.
  couples.onExpire = async (proposal) => {
    try {
      await sock.sendMessage(proposal.groupJid, {
        text:
          `⏰ O pedido de casamento de ${mentionTag(proposal.proposer)} pra ${mentionTag(proposal.target)} expirou, mano.\n\n` +
          `60 segundos e nada de resposta... ${mentionTag(proposal.target)} deixou no vácuo. Se quiser tentar de novo, manda ${PREFIX}casar de novo.`,
        mentions: [proposal.proposer, proposal.target]
      });
    } catch (e) {
      console.log('[Marcos] Erro ao avisar expiração de pedido:', e.message);
    }
  };

  // Login pelo celular: código de 8 dígitos (pairing code) é o padrão,
  // porque no celular não dá pra escanear o QR da própria tela.
  // USE_PAIRING_CODE=true (padrão) + PHONE_NUMBER no .env, ex: 5561999999999
  // (só dígitos, com DDI + DDD — coloca o TEU número no .env, nunca aqui).
  // USE_PAIRING_CODE=false volta pro QR code de sempre.
  const usePairingCode = (process.env.USE_PAIRING_CODE || 'true').toLowerCase() !== 'false';
  const phoneNumber = (process.env.PHONE_NUMBER || '').replace(/\D/g, '');
  let pairingRequested = false;

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr && !sock.authState.creds.registered && !pairingRequested) {
      if (usePairingCode) {
        if (!phoneNumber) {
          console.log('\n========== MARCOS BOT ==========');
          console.log('Tá faltando o PHONE_NUMBER no .env, mano.');
          console.log('Coloca teu número com DDI + DDD, só dígitos, tipo: PHONE_NUMBER=5561999999999');
          console.log('Ou põe USE_PAIRING_CODE=false pra voltar pro QR code.');
          console.log('Enquanto isso, vou mostrar o QR mesmo assim.');
          console.log('================================\n');
          qrcode.generate(qr, { small: true });
          pairingRequested = true; // não pede de novo nessa tentativa
          return;
        }
        pairingRequested = true;
        try {
          const code = await sock.requestPairingCode(phoneNumber);
          console.log('\n========== MARCOS BOT ==========');
          console.log('Teu código de 8 dígitos pra logar o Marcos: ' + code);
          console.log('No celular, abre o WhatsApp e vai em:');
          console.log('WhatsApp > Aparelhos conectados > Conectar um aparelho');
          console.log('> Conectar com número de telefone > digita esse código');
          console.log('O código expira rápido — se expirar, aperta Ctrl + C e roda npm start de novo.');
          console.log('================================\n');
        } catch (e) {
          console.log('[Marcos] Erro ao pedir código de pareamento:', e.message);
          console.log('[Marcos] Mostrando o QR como plano B — escaneia com outro celular ou põe USE_PAIRING_CODE=false.');
          qrcode.generate(qr, { small: true });
        }
        return;
      }

      // Modo QR (USE_PAIRING_CODE=false)
      console.log('\n========== MARCOS BOT ==========');
      console.log('Escaneia esse QR com o WhatsApp do Luiz:');
      console.log('WhatsApp > aparelho conectado / dispositivos vinculados > vincular aparelho');
      console.log('================================\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log(`[Marcos] Conectado! Tô online no ${config.groupName}. Manda ${PREFIX}ajuda no grupo pra testar.`);
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;
      console.log('[Marcos] Conexão fechou. Código:', statusCode, loggedOut ? '(deslogado)' : '');

      if (loggedOut) {
        console.log('[Marcos] Sessão deslogada. Apaga a pasta ./auth e conecta de novo com npm start (código de 8 dígitos ou QR).');
        console.log('[Marcos] Se foi banimento, lê o AVISO no README.md antes de tentar de novo.');
        return;
      }

      // Reconecta sozinho depois de 5 segundos (queda de internet, reinício do WhatsApp, etc.)
      console.log('[Marcos] Tentando reconectar em 5 segundos...');
      setTimeout(() => startBot(), 5000);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      try {
        if (!msg.message) continue;
        if (msg.key.remoteJid === 'status@broadcast') continue; // ignora status
        if (msg.key.fromMe) continue; // ignora as próprias mensagens do bot

        const jid = msg.key.remoteJid;
        const isGroup = jid.endsWith('@g.us');

        // Só responde em grupo. No privado só responde se allowPrivateTesting estiver true.
        if (!isGroup && !config.allowPrivateTesting) continue;
        if (!isGroup && jid.endsWith('@newsletter')) continue;

        const text = getText(msg).trim();
        if (!text.startsWith(PREFIX)) continue;

        const parts = text.slice(PREFIX.length).trim().split(/\s+/);
        const command = (parts[0] || '').toLowerCase();
        const args = parts.slice(1);
        if (!command) continue;

        console.log(`[Marcos] Comando: ${PREFIX}${command} | de: ${msg.key.participant || jid} | grupo: ${isGroup}`);
        await handleCommand(sock, msg, command, args, text);
      } catch (e) {
        console.log('[Marcos] Erro ao processar mensagem:', e.message);
      }
    }
  });

  return sock;
}

// ---------- servidorzinho de saúde (só no Render / nuvem) ----------
// O Render (plano grátis) desliga o serviço depois de 15 min sem visita e
// só acorda quando alguém abre a URL dele. Pra ele ter uma URL pra abrir
// (e pra um monitor grátis tipo UptimeRobot pingar de 5 em 5 min e manter
// ele acordado), o bot sobe um servidor HTTP bem simples — mas SÓ quando
// a variável PORT existe, que é o que o Render sempre define. No celular
// ou no PC, sem PORT, não liga nada e o bot funciona igual.
if (process.env.PORT) {
  const http = require('http');
  const port = Number(process.env.PORT) || 3000;
  http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Marcos tá vivo, mano. 🤖\n');
  }).listen(port, () => {
    console.log(`[Marcos] Servidor de saúde ouvindo na porta ${port} (pra nuvem não me desligar).`);
  });
}

console.log('========== MARCOS BOT v1.1 ==========');
console.log(`Bot: ${config.botName} | Grupo: ${config.groupName} | Prefixo: ${PREFIX}`);
console.log('Login padrão: código de 8 dígitos (USE_PAIRING_CODE=true). Pra QR, põe USE_PAIRING_CODE=false no .env.');
console.log('Se for a primeira vez, vai aparecer o código de 8 dígitos aqui embaixo.');
console.log('====================================');
startBot().catch((e) => {
  console.log('[Marcos] Erro fatal ao iniciar:', e.message);
  console.log('Tenta de novo com npm start. Se continuar, apaga a pasta ./auth e conecta de novo.');
  process.exit(1);
});
