// Casamento do Marcos — igual a Lolita do Discord, adaptado pro Panenix.
// Regras: !casar @pessoa -> o outro responde !aceitar ou !recusar em 60s.
// !divorcio pede confirmação (!divorcio sim). !casal / !casais mostram quem tá casado.
// !abraco e !beijo são zoeira de grupo, sem nada explícito.
// Os casais ficam salvos em ./data/couples.json (só {a, b, since}).
// Aviso honesto: no Render grátis não tem disco persistente, então se o
// serviço reiniciar ou fizer redeploy, o arquivo some e os casais resetam.
// Num futuro dá pra trocar por um banquinho de verdade (ex: SQLite / Postgres).
// Propostas pendentes ficam só na memória — se o bot reiniciar, somem também.

const fs = require('fs');
const path = require('path');

const DEFAULT_DATA_PATH = path.join(__dirname, 'data', 'couples.json');
const PROPOSAL_TIMEOUT_MS = 60 * 1000; // 60 segundos pra responder !aceitar / !recusar
const DIVORCE_TIMEOUT_MS = 60 * 1000; // 60 segundos pra confirmar com !divorcio sim

function normalizeJid(jid) {
  if (!jid || typeof jid !== 'string') return null;
  // Baileys às vezes vem com sufixo de aparelho, tipo "5561...:12@s.whatsapp.net".
  // Tira o ":12" e garante o domínio.
  const base = jid.split(':')[0].trim();
  if (!base) return null;
  return base.includes('@') ? base : base + '@s.whatsapp.net';
}

function phoneOf(jid) {
  const n = normalizeJid(jid);
  if (!n) return '';
  return n.split('@')[0];
}

// Como o WhatsApp mostra o nome da pessoa quando ela é mencionada,
// o bot manda as mensagens com mentions=[jid] e o texto com @telefone.
// O app troca o @número pelo nome do contato na hora de mostrar.

class CouplesStore {
  constructor(options = {}) {
    this.dataPath = options.dataPath || DEFAULT_DATA_PATH;
    this.proposalTimeoutMs = options.proposalTimeoutMs || PROPOSAL_TIMEOUT_MS;
    this.divorceTimeoutMs = options.divorceTimeoutMs || DIVORCE_TIMEOUT_MS;
    // Chamado quando uma proposta expira sem resposta: onExpire(proposal)
    // O index.js liga isso pra avisar no grupo. Sem callback, só some.
    this.onExpire = options.onExpire || null;
    this.couples = this.load();
    // Chave: targetJid + '|' + groupJid -> { proposer, target, groupJid, expiresAt, timeout }
    this.pending = new Map();
    // Chave: senderJid -> { partner, groupJid, expiresAt, timeout }
    this.pendingDivorce = new Map();
  }

  load() {
    try {
      if (!fs.existsSync(this.dataPath)) return [];
      const raw = fs.readFileSync(this.dataPath, 'utf8');
      const data = JSON.parse(raw || '[]');
      if (!Array.isArray(data)) return [];
      return data.filter(
        (c) => c && normalizeJid(c.a) && normalizeJid(c.b) && c.a !== c.b
      ).map((c) => ({ a: normalizeJid(c.a), b: normalizeJid(c.b), since: c.since || new Date().toISOString() }));
    } catch (e) {
      console.log('[Marcos] Não consegui ler couples.json, começando com lista vazia:', e.message);
      return [];
    }
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.dataPath), { recursive: true });
      fs.writeFileSync(this.dataPath, JSON.stringify(this.couples, null, 2), 'utf8');
    } catch (e) {
      console.log('[Marcos] Não consegui salvar couples.json:', e.message);
    }
  }

  findMarriage(jid) {
    const n = normalizeJid(jid);
    if (!n) return null;
    return this.couples.find((c) => c.a === n || c.b === n) || null;
  }

  isMarried(jid) {
    return Boolean(this.findMarriage(jid));
  }

  getPartner(jid) {
    const m = this.findMarriage(jid);
    if (!m) return null;
    const n = normalizeJid(jid);
    return m.a === n ? m.b : m.a;
  }

  areMarriedToEachOther(a, b) {
    const m = this.findMarriage(a);
    if (!m) return false;
    const na = normalizeJid(a);
    const nb = normalizeJid(b);
    return (m.a === na && m.b === nb) || (m.a === nb && m.b === na);
  }

  listCouples() {
    return this.couples.slice();
  }

  propose({ proposer, target, groupJid, botJid }) {
    const p = normalizeJid(proposer);
    const t = normalizeJid(target);
    const g = groupJid || null;
    const bot = botJid ? normalizeJid(botJid) : null;

    if (!t) return { ok: false, code: 'no_target' };
    if (p === t) return { ok: false, code: 'self' };
    if (bot && t === bot) return { ok: false, code: 'bot' };
    if (this.isMarried(p)) {
      return { ok: false, code: 'proposer_married', partner: this.getPartner(p) };
    }
    if (this.isMarried(t)) {
      return { ok: false, code: 'target_married', partner: this.getPartner(t) };
    }
    const pendingKey = t + '|' + (g || '');
    if (this.pending.has(pendingKey)) {
      return { ok: false, code: 'target_pending', existing: this.pending.get(pendingKey) };
    }
    // O proponente já tem um pedido pendente pra outra pessoa? Bloqueia, senão vira bagunça.
    for (const pending of this.pending.values()) {
      if (pending.proposer === p) {
        return { ok: false, code: 'proposer_pending', existing: pending };
      }
    }

    const proposal = { proposer: p, target: t, groupJid: g, expiresAt: Date.now() + this.proposalTimeoutMs };
    proposal.timeout = setTimeout(() => {
      this.pending.delete(pendingKey);
      if (typeof this.onExpire === 'function') {
        try { this.onExpire({ proposer: p, target: t, groupJid: g }); } catch (_) { /* tanto faz */ }
      }
    }, this.proposalTimeoutMs);
    // Não segura o processo aberto só por causa do timer.
    if (proposal.timeout.unref) proposal.timeout.unref();
    this.pending.set(pendingKey, proposal);
    return { ok: true, proposal };
  }

  accept({ target, groupJid }) {
    const t = normalizeJid(target);
    const g = groupJid || null;
    const key = t + '|' + (g || '');
    let proposal = this.pending.get(key);
    // Se o grupo não bater (ex: resposta no privado), aceita qualquer pendente dessa pessoa.
    if (!proposal) {
      for (const p of this.pending.values()) {
        if (p.target === t) { proposal = p; break; }
      }
    }
    if (!proposal) return { ok: false, code: 'no_proposal' };
    clearTimeout(proposal.timeout);
    this.pending.delete(proposal.target + '|' + (proposal.groupJid || ''));
    const couple = { a: proposal.proposer, b: proposal.target, since: new Date().toISOString() };
    this.couples.push(couple);
    this.save();
    return { ok: true, couple };
  }

  decline({ target, groupJid }) {
    const t = normalizeJid(target);
    const g = groupJid || null;
    const key = t + '|' + (g || '');
    let proposal = this.pending.get(key);
    if (!proposal) {
      for (const p of this.pending.values()) {
        if (p.target === t) { proposal = p; break; }
      }
    }
    if (!proposal) return { ok: false, code: 'no_proposal' };
    clearTimeout(proposal.timeout);
    this.pending.delete(proposal.target + '|' + (proposal.groupJid || ''));
    return { ok: true, proposal };
  }

  // !divorcio: primeira vez pede confirmação, segunda (com !divorcio sim) confirma.
  requestDivorce({ sender, groupJid, confirmed }) {
    const s = normalizeJid(sender);
    const marriage = this.findMarriage(s);
    if (!marriage) return { ok: false, code: 'not_married' };
    const partner = marriage.a === s ? marriage.b : marriage.a;

    if (!confirmed) {
      // Já tinha um pedido de confirmação aberto? Só relembra, não cria outro.
      if (this.pendingDivorce.has(s)) {
        return { ok: true, needsConfirm: true, partner, alreadyAsked: true };
      }
      const entry = { partner, groupJid: groupJid || null, expiresAt: Date.now() + this.divorceTimeoutMs };
      entry.timeout = setTimeout(() => this.pendingDivorce.delete(s), this.divorceTimeoutMs);
      if (entry.timeout.unref) entry.timeout.unref();
      this.pendingDivorce.set(s, entry);
      return { ok: true, needsConfirm: true, partner };
    }

    // Confirmado: pode ser com pedido aberto ou direto (!divorcio sim de primeira).
    const pending = this.pendingDivorce.get(s);
    if (pending) {
      clearTimeout(pending.timeout);
      this.pendingDivorce.delete(s);
    }
    this.couples = this.couples.filter(
      (c) => !((c.a === s && c.b === partner) || (c.a === partner && c.b === s))
    );
    this.save();
    return { ok: true, confirmed: true, partner, marriage };
  }
}

// Frases de abraço e beijo — PG, zoeira de grupo. {a} e {b} viram @número.
// O index.js troca {a}/{b} pelo @telefone e manda com mentions pra aparecer o nome.
const hugLines = [
  '{a} deu um abraço apertado em {b}. Que cena linda, mano, tô até emocionado (mentira).',
  '{a} abraçou {b} daquele jeito de filme. Alguém tira print, por favor.',
  'Abraço coletivo? Não, só {a} abraçando {b} mesmo. O resto do grupo só assistindo, como sempre.',
  '{a} chegou chegando e abraçou {b}. Se fosse cobrança, já tinha fugido, né?',
  '{a} deu aquele abraço de "saudade, mano" em {b}. Bonito, bonito. Agora volta pro assunto do grupo.'
];

const hugMarriedLines = [
  '{a} deu um abraço em {b}, que é o amor da vida dele(a). Casal oficial do Panenix, respeita.',
  'Olha o casal {a} e {b} se abraçando. O grupo inteiro é testemunha desse amor, tá registrado.',
  '{a} abraçou {b} com carinho de casado(a). Que fofo, mano, até eu, um bot, senti.'
];

const kissLines = [
  '{a} mandou um beijo pra {b}. Calma, galera, é beijo de grupo, de respeito. 😘',
  '{a} deu um beijo em {b} e o grupo inteiro fez "ooown". Mentira, o grupo fez "eca, sai daí".',
  'Beijo de {a} em {b} registrado nos anais do Panenix. Não tem volta, tá no histórico.',
  '{a} mandou um beijinho pra {b}. Que romântico, mano, tô passando mal de tanta fofura.'
];

const kissMarriedLines = [
  '{a} deu um beijo em {b}, o amor da vida dele(a). Casal oficial, pode beijar à vontade que ninguém reclama (reclama sim).',
  'Olha o casal {a} e {b} se beijando no meio do grupo. Que romântico, mano, arruma um quarto... brincadeira, pode continuar.',
  '{a} beijou {b} daquele jeito de casal de novela. O Panenix aprova esse romance.'
];

module.exports = {
  CouplesStore,
  normalizeJid,
  phoneOf,
  hugLines,
  hugMarriedLines,
  kissLines,
  kissMarriedLines,
  PROPOSAL_TIMEOUT_MS,
  DIVORCE_TIMEOUT_MS
};
