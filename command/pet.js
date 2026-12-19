const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, AttachmentBuilder, MessageFlags } = require('discord.js');
const db = require('../lib/db');
const { embed, bar, COLORS } = require('../lib/theme');
const { bi, langOf, L } = require('../lib/i18n');
const sprite = require('../lib/sprite');

const TYPES = {
  dragon: ['🐉', 'Dragon', 'تنين'], cat: ['🐱', 'Cat', 'قطة'], dog: ['🐶', 'Dog', 'كلب'], fish: ['🐠', 'Fish', 'سمكة'],
  rabbit: ['🐰', 'Rabbit', 'أرنب'], fox: ['🦊', 'Fox', 'ثعلب'], panda: ['🐼', 'Panda', 'باندا'], penguin: ['🐧', 'Penguin', 'بطريق'],
  owl: ['🦉', 'Owl', 'بومة'], turtle: ['🐢', 'Turtle', 'سلحفاة'], hamster: ['🐹', 'Hamster', 'هامستر'], unicorn: ['🦄', 'Unicorn', 'يونيكورن'],
  wolf: ['🐺', 'Wolf', 'ذئب'], lion: ['🦁', 'Lion', 'أسد'], bear: ['🐻', 'Bear', 'دب'], frog: ['🐸', 'Frog', 'ضفدع'],
  octopus: ['🐙', 'Octopus', 'أخطبوط'], parrot: ['🦜', 'Parrot', 'ببغاء'], tiger: ['🐯', 'Tiger', 'نمر'], monkey: ['🐵', 'Monkey', 'قرد'],
  koala: ['🐨', 'Koala', 'كوالا'], dino: ['🦖', 'Dinosaur', 'ديناصور'], phoenix: ['🔥', 'Phoenix', 'عنقاء'], bat: ['🦇', 'Bat', 'خفاش'], snail: ['🐌', 'Snail', 'حلزون'],
};
const petCmd = bi('pet', 'حيوان', 'Adopt a pet or start over', 'تبنَّ حيواناً أو ابدأ من جديد', (b) => b
  .addSubcommand((s) => s.setName('adopt').setDescription('Browse the animals and adopt your pet | تصفّح الحيوانات وتبنَّ حيوانك'))
  .addSubcommand((s) => s.setName('refresh').setDescription('Start over with a new pet | ابدأ من جديد بحيوان جديد')));
const myCmd = bi('mypet', 'حيواني', 'Open your pet and play with it', 'افتح حيوانك والعب معه', (b) => b
  .addStringOption((o) => o.setName('name').setDescription('Rename your pet | غيّر اسم حيوانك').setMaxLength(20)));
const data = [...petCmd, ...myCmd];

// ---------- customization catalog ----------
const LABELS = {
  color: { default: ['Natural', 'طبيعي'], cyan: ['Plasma Cyan', 'سماوي'], violet: ['Neon Violet', 'بنفسجي'], orange: ['Solar Orange', 'برتقالي'], crimson: ['Crimson', 'قرمزي'], mint: ['Mint', 'نعناعي'], gold: ['Gold', 'ذهبي'], snow: ['Snow', 'ثلجي'], shadow: ['Shadow', 'ظلّي'] },
  hat: { none: ['None', 'بدون'], cap: ['Cap', 'قبعة بيسبول'], headphones: ['Headphones', 'سماعات'], halo: ['Halo', 'هالة'], wizard: ['Wizard Hat', 'قبعة ساحر'], crown: ['Crown', 'تاج'], antenna: ['Antenna', 'هوائي'] },
  face: { none: ['None', 'بدون'], shades: ['Shades', 'نظارة شمس'], visor: ['Cyber Visor', 'نظارة سايبر'], monocle: ['Monocle', 'عدسة'] },
  neck: { none: ['None', 'بدون'], bow: ['Bow Tie', 'ربطة'], scarf: ['Scarf', 'وشاح'], collar: ['Neon Collar', 'طوق نيون'], cape: ['Hero Cape', 'عباءة بطل'] },
  bg: { grid: ['Neon Grid', 'شبكة نيون'], space: ['Deep Space', 'فضاء'], sunset: ['Synthwave', 'غروب'], matrix: ['Matrix', 'ماتريكس'], city: ['Neon City', 'مدينة'] },
};
const SLOTS = { color: ['🎨 Color', '🎨 اللون'], hat: ['🎩 Hat', '🎩 القبعة'], face: ['👓 Face', '👓 الوجه'], neck: ['🧣 Outfit', '🧣 الزي'], bg: ['🌌 Background', '🌌 الخلفية'] };

// ---------- pet state ----------
const DECAY = { hunger: 5, happy: 3.5, sleep: 2.5, bond: 0.4 };
const clamp = (v) => Math.max(0, Math.min(100, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
function fix(p) {
  if (!p) return p;
  p.look ??= {}; for (const [k, v] of Object.entries({ color: 'default', hat: 'none', face: 'none', neck: 'none', bg: 'grid' })) p.look[k] ??= v;
  p.owned ??= []; p.coins ??= 30; p.bond ??= 0; p.xp ??= 0;
  return p;
}
function tick(p) {
  fix(p);
  const h = (Date.now() - p.updated) / 36e5;
  for (const k of Object.keys(DECAY)) p[k] = Math.max(0, p[k] - DECAY[k] * h);
  p.updated = Date.now();
}
function gain(p, d) {
  const before = Math.floor(p.xp / 100);
  for (const k of ['hunger', 'happy', 'sleep', 'bond']) if (d[k]) p[k] = clamp(p[k] + d[k]);
  p.xp += d.xp || 0; p.coins += d.coins || 0;
  const up = Math.floor(p.xp / 100) > before; if (up) p.coins += 20;
  return up;
}
function adopt(uid, type, name) {
  const u = db.user(uid);
  u.pet = fix({ type, name: name || TYPES[type][1], hunger: 100, happy: 100, sleep: 100, bond: 0, xp: 0, coins: 30, updated: Date.now() });
  db.save(); return u.pet;
}
const moodOf = (p) => (p.sleep < 25 ? 'sleep' : Math.min(p.hunger, p.happy, p.sleep) < 30 ? 'sad' : (p.hunger + p.happy + p.sleep) / 3 >= 75 ? 'happy' : 'neutral');
function img(p, mood) {
  const name = `pet_${Date.now()}.png`;
  return { file: new AttachmentBuilder(sprite.render({ type: p.type, look: p.look, mood: mood || moodOf(p) }), { name }), url: `attachment://${name}` };
}
const upd = (v) => ({ ...v, attachments: [] });

// ---------- HUD ----------
const E = '\u001b';
const col = (v) => (v >= 60 ? 36 : v >= 30 ? 33 : 31);
const line = (label, v) => `${E}[1;37m${label.padEnd(7)}${E}[0m ${E}[1;${col(v)}m${bar(v, 12)} ${String(Math.round(v)).padStart(3)}%${E}[0m`;
const rule = `${E}[0;30m────────────────────────────${E}[0m\n`;

function main(p, lang, uid, note, busy = false) {
  tick(p); db.save();
  const [, en, ar] = TYPES[p.type], lvl = Math.floor(p.xp / 100) + 1, xp = p.xp % 100;
  const min = Math.min(p.hunger, p.happy, p.sleep);
  const [status, sc] = min >= 60 ? ['OPTIMAL', 32] : min >= 30 ? ['STABLE', 36] : min >= 15 ? ['WARNING', 33] : ['CRITICAL', 31];
  const hud = '```ansi\n' + `${E}[1;34m◤ NEURAL LINK ▸ ${en.toUpperCase()}-${String(lvl).padStart(2, '0')} ◢${E}[0m\n` + rule +
    `${line('HUNGER', p.hunger)}\n${line('JOY', p.happy)}\n${line('ENERGY', p.sleep)}\n${line('BOND', p.bond)}\n` + rule +
    `${E}[1;34mLVL ${String(lvl).padStart(2, '0')}${E}[0m ${E}[1;36m${bar(xp, 12)}${E}[0m ${E}[0;37m${xp}/100 XP${E}[0m\n` +
    `${E}[1;33mCOINS ${p.coins}${E}[0m   ${E}[1;37mSTATUS${E}[0m ▸ ${E}[1;${sc}m${status}${E}[0m` + '\n```';
  const warn = [];
  if (p.hunger < 25) warn.push(L(lang, '🍖 Needs fuel!', '🍖 يحتاج طعاماً!'));
  if (p.happy < 25) warn.push(L(lang, '💔 Lonely!', '💔 وحيد!'));
  if (p.sleep < 25) warn.push(L(lang, '🔋 Low energy!', '🔋 طاقة منخفضة!'));
  const im = img(p);
  const e = embed(L(lang, 'COMPANION CORE', 'نواة الرفيق'), `**${p.name}** · ${L(lang, en, ar)} · ${L(lang, 'Level', 'المستوى')} **${lvl}**\n${hud}${warn.length ? warn.join('  ') + '\n' : ''}${note ? `> ${note}` : ''}`, min < 15 ? COLORS.bad : COLORS.navy).setImage(im.url);
  const id = (a) => `pet:${a}:${uid}:${lang}`, st = (u) => (u ? ButtonStyle.Danger : ButtonStyle.Secondary);
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(id('feed')).setLabel(L(lang, 'FEED', 'تغذية')).setEmoji('🧬').setStyle(st(p.hunger < 25)).setDisabled(busy),
    new ButtonBuilder().setCustomId(id('play')).setLabel(L(lang, 'PLAY', 'لعب')).setEmoji('⚡').setStyle(st(p.happy < 25)).setDisabled(busy),
    new ButtonBuilder().setCustomId(id('sleep')).setLabel(L(lang, 'RECHARGE', 'شحن')).setEmoji('🔋').setStyle(st(p.sleep < 25)).setDisabled(busy),
    new ButtonBuilder().setCustomId(id('cuddle')).setLabel(L(lang, 'BOND', 'ارتباط')).setEmoji('💠').setStyle(ButtonStyle.Secondary).setDisabled(busy),
    new ButtonBuilder().setCustomId(id('refresh')).setEmoji('🔄').setStyle(ButtonStyle.Secondary).setDisabled(busy));
  const row2 = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(id('style')).setLabel(L(lang, 'STYLE LAB', 'مختبر الستايل')).setEmoji('🎨').setStyle(ButtonStyle.Secondary));
  return { embeds: [e], files: [im.file], components: [row, row2] };
}

// ---------- style lab ----------
function style(p, lang, uid, note, page = 'main') {
  tick(p);
  const lbl = (s) => L(lang, ...LABELS[s][p.look[s]]);
  const hud = '```ansi\n' + `${E}[1;34m◤ STYLE LAB ▸ ${p.name.toUpperCase()} ◢${E}[0m\n` + rule +
    `${E}[1;37mCOLOR  ${E}[0m ${lbl('color')}\n${E}[1;37mHAT    ${E}[0m ${lbl('hat')}\n${E}[1;37mFACE   ${E}[0m ${lbl('face')}\n${E}[1;37mOUTFIT ${E}[0m ${lbl('neck')}\n${E}[1;37mBACKDROP${E}[0m ${lbl('bg')}\n` + rule +
    `${E}[1;33mCOINS ${p.coins}${E}[0m` + '\n```';
  const im = img(p, 'happy');
  const e = embed(L(lang, 'STYLE LAB', 'مختبر الستايل'), `${hud}${L(lang, 'Pick items below. 🔒 items cost coins — win mini-games to earn them!', 'اختر من القوائم. العناصر 🔒 تحتاج عملات — اربح الألعاب لتجمعها!')}${note ? `\n> ${note}` : ''}`).setImage(im.url);
  const menu = (slot) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`pet:sel:${uid}:${lang}:${slot}`).setPlaceholder(L(lang, ...SLOTS[slot]))
    .addOptions(Object.keys(LABELS[slot]).map((k) => {
      const price = sprite.ITEMS[slot][k], owned = price === 0 || p.owned.includes(`${slot}:${k}`);
      return { label: L(lang, ...LABELS[slot][k]), value: k, description: owned ? L(lang, '✅ Owned', '✅ مملوك') : `🔒 ${price} ${L(lang, 'coins', 'عملة')}`, default: p.look[slot] === k };
    })));
  const btn = (a, label, emoji, s = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(`pet:${a}:${uid}:${lang}`).setLabel(label).setEmoji(emoji).setStyle(s);
  const rows = page === 'bg'
    ? [menu('bg'), new ActionRowBuilder().addComponents(btn('style', L(lang, 'STYLE', 'الستايل'), '🎨'), btn('back', L(lang, 'BACK', 'رجوع'), '◀️'))]
    : [menu('color'), menu('hat'), menu('face'), menu('neck'), new ActionRowBuilder().addComponents(btn('bgpage', L(lang, 'BACKDROP', 'الخلفية'), '🌌'), btn('back', L(lang, 'BACK', 'رجوع'), '◀️'))];
  return { embeds: [e], files: [im.file], components: rows };
}

// ---------- mini-games ----------
const games = new Map();
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const SYM = [['▲', ButtonStyle.Danger], ['●', ButtonStyle.Success], ['■', ButtonStyle.Primary], ['◆', ButtonStyle.Secondary]];
const RPS = ['🪨', '📄', '✂️'];
const ICONS = ['🔋', '⚡', '🔌', '💡', '🧲', '🌀'];
const winLine = (b, m) => LINES.find((l) => l.every((i) => b[i] === m));
function petMove(b) {
  const free = b.map((v, i) => (v ? null : i)).filter((v) => v !== null);
  const need = (m) => { for (const l of LINES) { const v = l.map((i) => b[i]); if (v.filter((x) => x === m).length === 2 && v.includes(0)) return l[v.indexOf(0)]; } return null; };
  if (Math.random() < 0.3) return pick(free);
  return need(2) ?? need(1) ?? (b[4] === 0 ? 4 : null) ?? pick(free);
}
const INIT = {
  seq: () => ({ seq: Array.from({ length: 4 }, () => Math.floor(Math.random() * 4)), step: 0, phase: 'show' }),
  ttt: () => ({ b: Array(9).fill(0) }),
  mem: () => ({ cards: [...ICONS, ...ICONS].sort(() => Math.random() - 0.5), matched: Array(12).fill(false), first: null, moves: 0, pend: null, lock: false }),
  rps: () => ({ p: 0, c: 0, log: '' }),
};
const MOVE = {
  seq(st, k) {
    if (st.phase !== 'input') return;
    if (k !== st.seq[st.step]) { st.result = 'lose'; return; }
    st.step++; if (st.step >= st.seq.length) st.result = 'win';
  },
  ttt(st, a) {
    if (st.b[a]) return; st.b[a] = 1;
    let w = winLine(st.b, 1); if (w) { st.result = 'win'; st.line = w; return; }
    if (st.b.every(Boolean)) { st.result = 'draw'; return; }
    st.b[petMove(st.b)] = 2;
    w = winLine(st.b, 2); if (w) { st.result = 'lose'; st.line = w; return; }
    if (st.b.every(Boolean)) st.result = 'draw';
  },
  mem(st, a) {
    if (st.lock || st.matched[a] || st.first === a) return;
    if (st.first === null) { st.first = a; return; }
    st.moves++; const f = st.first;
    if (st.cards[f] === st.cards[a]) { st.matched[f] = st.matched[a] = true; st.first = null; if (st.matched.every(Boolean)) st.result = 'win'; }
    else { st.pend = [f, a]; st.lock = true; }
  },
  rps(st, m) {
    const c = Math.floor(Math.random() * 3);
    if (c === m) st.log = `${RPS[m]} vs ${RPS[c]} → TIE`;
    else if ((m + 2) % 3 === c) { st.p++; st.log = `${RPS[m]} vs ${RPS[c]} → +1 YOU`; } else { st.c++; st.log = `${RPS[m]} vs ${RPS[c]} → +1 PET`; }
    if (st.p >= 2) st.result = 'win'; else if (st.c >= 2) st.result = 'lose';
  },
};
const TITLES = { seq: ['NUTRIENT SEQUENCE', 'تسلسل التغذية'], ttt: ['HOLO TIC-TAC-TOE', 'إكس أو هولوغرام'], mem: ['DATA CORE MATCH', 'مطابقة خلايا الطاقة'], rps: ['SYNC DUEL', 'مبارزة التزامن'] };
const START_NOTE = { seq: ['Memorize the nutrient code, then repeat it!', 'احفظ رمز الغذاء ثم كرّره!'], ttt: ['Get three in a row to beat your pet!', 'كوّن ثلاثة في صف لتهزم رفيقك!'], mem: ['Flip two cards at a time and match all the energy-cell pairs. Fewer moves = bonus coins!', 'اقلب بطاقتين في كل مرة وطابق كل أزواج خلايا الطاقة. حركات أقل = عملات إضافية!'], rps: ['Best of 3. First to 2 wins!', 'الأفضل من 3. أول من يفوز مرتين!'] };

function settle(g, p, lang) {
  const r = g.st.result; let d, text;
  if (g.kind === 'seq') { if (r === 'win') { d = { hunger: 45, happy: 4, xp: 10, coins: 10 }; text = L(lang, 'Nutrients delivered! 😋', 'تم توصيل الغذاء! 😋'); } else text = L(lang, 'Wrong code. Nothing delivered — try again!', 'رمز خاطئ. لم يصل الغذاء — حاول مجدداً!'); }
  if (g.kind === 'ttt') {
    if (r === 'win') { d = { happy: 30, sleep: -8, hunger: -6, bond: 4, xp: 14, coins: 12 }; text = L(lang, 'You won! Best playtime ever! 🎉', 'فزت! أفضل وقت لعب! 🎉'); }
    else if (r === 'draw') { d = { happy: 14, sleep: -4, bond: 2, xp: 6, coins: 4 }; text = L(lang, 'A draw. Fun anyway!', 'تعادل. ممتع على أي حال!'); }
    else { d = { happy: 6, bond: 1, xp: 3 }; text = L(lang, 'Your pet won this round! 😼', 'فاز رفيقك هذه الجولة! 😼'); }
  }
  if (g.kind === 'mem') { if (r === 'win') { d = { sleep: 55, hunger: -5, xp: 10, coins: 10 + (g.st.moves <= 9 ? 5 : 0) }; text = L(lang, `All cells matched in ${g.st.moves} moves! 🔋`, `تمت مطابقة كل الخلايا في ${g.st.moves} حركة! 🔋`); } }
  if (g.kind === 'rps') {
    if (r === 'win') { d = { happy: 18, bond: 10, xp: 10, coins: 8 }; text = L(lang, 'Sync duel won! Bond strengthened 💠', 'فزت بالمبارزة! تقوّى الارتباط 💠'); }
    else { d = { happy: 6, bond: 3, xp: 3 }; text = L(lang, 'Lost the duel, but you bonded 💞', 'خسرت المبارزة، لكنكما اقتربتما 💞'); }
  }
  if (!d) return text;
  const up = gain(p, d); db.save();
  return `${text}\n+${d.xp || 0} XP · +${d.coins || 0} 🪙${up ? L(lang, '\n🆙 **LEVEL UP!** +20 🪙', '\n🆙 **ترقية مستوى!** +20 🪙') : ''}`;
}

function gameView(g, p, lang, uid) {
  const st = g.st, ended = !!st.result, id = (a) => `pet:gm:${uid}:${lang}:${a}`;
  const btn = (a, label, emoji, s, dis) => { const b = new ButtonBuilder().setCustomId(id(a)).setStyle(s).setDisabled(!!dis); if (label) b.setLabel(label); if (emoji) b.setEmoji(emoji); return b; };
  const tail = ended
    ? new ButtonBuilder().setCustomId(`pet:back:${uid}:${lang}`).setLabel(L(lang, 'CONTINUE', 'متابعة')).setEmoji('▶️').setStyle(ButtonStyle.Success)
    : new ButtonBuilder().setCustomId(`pet:back:${uid}:${lang}:x`).setLabel(L(lang, 'ABORT', 'إنهاء')).setEmoji('✖️').setStyle(ButtonStyle.Danger);
  let body = '', rows = [];
  if (g.kind === 'seq') {
    const codes = st.seq.map((k) => SYM[k][0]).join('  ');
    body = st.phase === 'show' ? `${E}[1;36m${codes}${E}[0m\n${E}[0;37m${L(lang, 'MEMORIZE THE CODE…', 'احفظ الرمز…')}${E}[0m`
      : ended ? `${E}[1;36m${codes}${E}[0m` : `${E}[1;36m${bar((st.step / st.seq.length) * 100, 4)} ${st.step}/${st.seq.length}${E}[0m`;
    rows = [new ActionRowBuilder().addComponents(...SYM.map(([s, style], k) => btn(k, s, null, style, st.phase !== 'input' || ended)), tail)];
  } else if (g.kind === 'ttt') {
    body = `${E}[1;37mYOU ❌   ${p.name.toUpperCase()} ⭕${E}[0m`;
    for (let r = 0; r < 3; r++) rows.push(new ActionRowBuilder().addComponents(...[0, 1, 2].map((c) => {
      const i = r * 3 + c, v = st.b[i], inLine = st.line?.includes(i);
      return btn(i, null, v === 1 ? '❌' : v === 2 ? '⭕' : '▫️', inLine ? ButtonStyle.Success : v === 1 ? ButtonStyle.Primary : v === 2 ? ButtonStyle.Danger : ButtonStyle.Secondary, v || ended);
    })));
    rows.push(new ActionRowBuilder().addComponents(tail));
  } else if (g.kind === 'mem') {
    const matchedPairs = st.matched.filter(Boolean).length / 2;
    body = `${E}[1;36mMOVES ${st.moves}${E}[0m   ${E}[1;33mPAIRS ${matchedPairs}/6${E}[0m`;
    for (let r = 0; r < 3; r++) rows.push(new ActionRowBuilder().addComponents(...[0, 1, 2, 3].map((c) => {
      const i = r * 4 + c, up = st.matched[i] || st.first === i || st.pend?.includes(i) || ended;
      return btn(i, null, up ? st.cards[i] : '❔', st.matched[i] ? ButtonStyle.Success : up ? (st.pend ? ButtonStyle.Danger : ButtonStyle.Primary) : ButtonStyle.Secondary, st.matched[i] || ended || st.lock);
    })));
    rows.push(new ActionRowBuilder().addComponents(tail));
  } else {
    body = `${E}[1;37mYOU ${st.p}  ▸  ${st.c} ${p.name.toUpperCase()}${E}[0m${st.log ? `\n${E}[0;37m${st.log}${E}[0m` : ''}`;
    rows = [new ActionRowBuilder().addComponents(...RPS.map((em, k) => btn(k, ['ROCK', 'PAPER', 'SCISSORS'][k], em, ButtonStyle.Secondary, ended)), tail)];
  }
  const mood = st.result === 'win' ? 'cheer' : st.result === 'lose' ? 'sad' : ended ? 'happy' : moodOf(p);
  const im = img(p, mood);
  const result = ended ? `\n\n${g.endNote || ''}` : `\n> ${L(lang, ...START_NOTE[g.kind])}`;
  const e = embed(L(lang, ...TITLES[g.kind]), '```ansi\n' + `${E}[1;34m◤ MISSION ▸ ${TITLES[g.kind][0]} ◢${E}[0m\n` + rule + `${body}\n` + '```' + result, st.result === 'win' ? COLORS.cyan : COLORS.navy).setImage(im.url);
  return { embeds: [e], files: [im.file], components: rows };
}

// ---------- commands ----------
const adoptView = (uid, lang, type) => {
  const t = TYPES[type];
  const hud = '```ansi\n' + `${E}[1;34m◤ COMPANION SCAN${t ? ` ▸ ${t[1].toUpperCase()}` : ''} ◢${E}[0m\n` +
    (t ? `${E}[1;37mSPECIES${E}[0m ${L(lang, t[1], t[2])} ${t[0]}\n${E}[0;37m${L(lang, 'Customizable: color, outfit, backdrop', 'قابل للتخصيص: اللون والزي والخلفية')}${E}[0m`
      : `${E}[0;37m${L(lang, 'No unit selected. Open the list to preview.', 'لم يتم اختيار وحدة. افتح القائمة للمعاينة.')}${E}[0m`) + '\n```';
  const e = embed(L(lang, 'COMPANION LAB', 'مختبر الرفقاء'), `${hud}${L(lang, '⬇️ Open the dropdown to preview an animal, then press **Pick Pet**.', '⬇️ افتح القائمة لمعاينة حيوان، ثم اضغط **اختيار الحيوان**.')}`);
  const menu = new StringSelectMenuBuilder().setCustomId(`pet:preview:${uid}:${lang}`).setPlaceholder(L(lang, '🐾 Browse animals…', '🐾 تصفّح الحيوانات…'))
    .addOptions(Object.entries(TYPES).map(([k, v]) => ({ label: L(lang, v[1], v[2]), value: k, emoji: v[0], default: k === type })));
  const pick = new ButtonBuilder().setCustomId(`pet:pick:${uid}:${lang}:${type || 'none'}`).setLabel(L(lang, 'PICK PET', 'اختيار الحيوان')).setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(!t);
  const out = { embeds: [e], components: [new ActionRowBuilder().addComponents(menu), new ActionRowBuilder().addComponents(pick)] };
  if (t) {
    const name = `pet_${Date.now()}.png`;
    out.files = [new AttachmentBuilder(sprite.render({ type, look: {}, mood: 'happy' }), { name })];
    e.setImage(`attachment://${name}`);
  }
  return out;
};
const hatch = (lang, p) => L(lang, `⚡ Link established. ${p.name} is online!`, `⚡ تم الاتصال. ${p.name} متصل!`);
const eph = { flags: MessageFlags.Ephemeral };

module.exports = {
  data, prefix: 'pet:',
  async execute(i) {
    const lang = langOf(i), u = db.user(i.user.id), uid = i.user.id;
    const isMy = i.commandName === 'mypet' || i.commandName === 'حيواني';

    if (isMy) {
      if (!u.pet) return i.reply({ content: L(lang, 'You don\'t have a pet yet. Use `/pet adopt` to get one!', 'ليس لديك حيوان بعد. استخدم `/حيوان adopt` لتحصل على واحد!'), ...eph });
      fix(u.pet);
      const name = i.options.getString('name');
      if (name) u.pet.name = name;
      db.save();
      return i.reply(main(u.pet, lang, uid, name ? L(lang, '✏️ Designation updated.', '✏️ تم تحديث الاسم.') : null));
    }

    const sub = i.options.getSubcommand();
    if (sub === 'adopt') {
      if (u.pet) return i.reply({ content: L(lang, `You already have **${u.pet.name}**! Use \`/mypet\` to play with it, or \`/pet refresh\` to start over.`, `لديك **${u.pet.name}** بالفعل! استخدم \`/حيواني\` للعب معه، أو \`/حيوان refresh\` للبدء من جديد.`), ...eph });
      return i.reply(adoptView(uid, lang, null));
    }
    if (sub === 'refresh') {
      if (!u.pet) return i.reply({ content: L(lang, 'You don\'t have a pet yet. Use `/pet adopt` first.', 'ليس لديك حيوان بعد. استخدم `/حيوان adopt` أولاً.'), ...eph });
      fix(u.pet);
      const lvl = Math.floor(u.pet.xp / 100) + 1;
      return i.reply({
        embeds: [embed(L(lang, 'START OVER?', 'البدء من جديد؟'), L(lang,
          `This will **permanently delete ${u.pet.name}** (Level ${lvl}, ${u.pet.coins} 🪙, and all outfits you bought) so you can adopt a new pet.\n\nThis can't be undone.`,
          `سيتم **حذف ${u.pet.name} نهائياً** (المستوى ${lvl}، ${u.pet.coins} 🪙، وكل ما اشتريته) لتتبنى حيواناً جديداً.\n\nلا يمكن التراجع عن ذلك.`), COLORS.bad)],
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`pet:rfyes:${uid}:${lang}`).setLabel(L(lang, 'DELETE & START OVER', 'احذف وابدأ من جديد')).setEmoji('♻️').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId(`pet:rfno:${uid}:${lang}`).setLabel(L(lang, 'KEEP MY PET', 'احتفظ بحيواني')).setEmoji('💠').setStyle(ButtonStyle.Secondary))],
      });
    }
  },

  async component(i) {
    const [, act, uid, lang, arg] = i.customId.split(':');
    if (i.user.id !== uid) return i.reply({ content: L(lang, 'Access denied: this isn\'t your companion. Use /pet.', 'مرفوض: هذا ليس رفيقك. استخدم /حيوان.'), flags: MessageFlags.Ephemeral });
    if (act === 'adopt' || act === 'preview') { // dropdown: preview the chosen animal
      const have = db.user(uid).pet; if (have) return i.update(upd(main(fix(have), lang, uid)));
      return i.update(upd(adoptView(uid, lang, i.values[0])));
    }
    if (act === 'pick') { // button: adopt the previewed animal
      const have = db.user(uid).pet; if (have) return i.update(upd(main(fix(have), lang, uid)));
      if (!TYPES[arg]) return i.update(upd(adoptView(uid, lang, null)));
      const p = adopt(uid, arg);
      return i.update(upd(main(p, lang, uid, hatch(lang, p))));
    }
    if (act === 'rfno') return i.update({ content: '', embeds: [embed(L(lang, 'CANCELLED', 'تم الإلغاء'), L(lang, 'Your pet is safe. 💠 Use `/mypet` to keep playing.', 'حيوانك بأمان. 💠 استخدم `/حيواني` لمتابعة اللعب.'))], components: [] });
    if (act === 'rfyes') {
      const u = db.user(uid); u.pet = null; db.save();
      return i.update({ content: '', ...upd(adoptView(uid, lang, null)) });
    }
    const p = fix(db.user(uid).pet);
    if (!p) return i.update({ content: 'No companion linked.', embeds: [], components: [], attachments: [] });
    tick(p);
    const mid = i.message.id;

    if (act === 'refresh') return i.update(upd(main(p, lang, uid)));
    if (act === 'style') return i.update(upd(style(p, lang, uid, null, 'main')));
    if (act === 'bgpage') return i.update(upd(style(p, lang, uid, null, 'bg')));
    if (act === 'back') { const g = games.get(mid); games.delete(mid); return i.update(upd(main(p, lang, uid, arg === 'x' ? L(lang, 'Mission aborted.', 'تم إنهاء المهمة.') : g?.endNote || null))); }

    if (act === 'sel') {
      const slot = arg, id = i.values[0], price = sprite.ITEMS[slot]?.[id], key = `${slot}:${id}`;
      if (price === undefined) return i.update(upd(style(p, lang, uid, null, slot === 'bg' ? 'bg' : 'main')));
      let note = null, ok = price === 0 || p.owned.includes(key);
      if (!ok) {
        if (p.coins >= price) { p.coins -= price; p.owned.push(key); ok = true; note = L(lang, `🛒 Purchased for ${price} 🪙`, `🛒 تم الشراء بـ ${price} 🪙`); }
        else note = L(lang, `❌ Not enough coins (${price} needed). Win mini-games to earn more!`, `❌ عملات غير كافية (تحتاج ${price}). اربح الألعاب لتجمع المزيد!`);
      }
      if (ok) p.look[slot] = id;
      db.save();
      return i.update(upd(style(p, lang, uid, note, slot === 'bg' ? 'bg' : 'main')));
    }

    if (act === 'gm') {
      const g = games.get(mid);
      if (!g || g.uid !== uid) return i.update(upd(main(p, lang, uid, L(lang, 'Mission expired.', 'انتهت المهمة.'))));
      if (g.st.result || g.st.lock) return i.deferUpdate();
      MOVE[g.kind](g.st, +arg);
      if (g.st.result) g.endNote = settle(g, p, lang);
      await i.update(upd(gameView(g, p, lang, uid)));
      if (g.st.pend) { // wrong pair: show both cards for a moment, then flip them back
        await sleepMs(1100);
        g.st.pend = null; g.st.lock = false; g.st.first = null;
        if (games.get(mid) === g) await i.editReply(upd(gameView(g, p, lang, uid))).catch(() => {});
      }
      return;
    }

    // start a mini-game from the main panel
    const kind = { feed: 'seq', play: 'ttt', sleep: 'mem', cuddle: 'rps' }[act];
    if (!kind) return;
    let blocked = null;
    if (act === 'feed' && p.hunger > 90) blocked = L(lang, `${p.name}'s tank is full. 🤢`, `${p.name} شبعان تماماً. 🤢`);
    if (act === 'play' && p.sleep < 10) blocked = L(lang, `${p.name} is out of energy… recharge first! 🔋`, `${p.name} بلا طاقة… اشحنه أولاً! 🔋`);
    if (act === 'play' && p.hunger < 10) blocked = L(lang, `${p.name} needs fuel before playing! 🍖`, `${p.name} يحتاج طعاماً قبل اللعب! 🍖`);
    if (act === 'sleep' && p.sleep > 85) blocked = L(lang, `${p.name}'s battery is already full. 👀`, `${p.name} طاقته ممتلئة. 👀`);
    if (blocked) return i.update(upd(main(p, lang, uid, blocked)));
    const g = { kind, uid, st: INIT[kind]() };
    games.set(mid, g); setTimeout(() => games.delete(mid), 15 * 60 * 1000);
    await i.update(upd(gameView(g, p, lang, uid)));
    if (kind === 'seq') {
      await sleepMs(3500);
      if (games.get(mid) === g && g.st.phase === 'show') { g.st.phase = 'input'; await i.editReply(upd(gameView(g, fix(db.user(uid).pet), lang, uid))).catch(() => {}); }
    }
  },
};
