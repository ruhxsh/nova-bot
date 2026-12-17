const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const db = require('../lib/db');
const { embed, bar, COLORS } = require('../lib/theme');
const { bi, langOf, L } = require('../lib/i18n');

const TYPES = {
  dragon: ['🐉', 'Dragon', 'تنين'], cat: ['🐱', 'Cat', 'قطة'], dog: ['🐶', 'Dog', 'كلب'], fish: ['🐠', 'Fish', 'سمكة'],
  rabbit: ['🐰', 'Rabbit', 'أرنب'], fox: ['🦊', 'Fox', 'ثعلب'], panda: ['🐼', 'Panda', 'باندا'], penguin: ['🐧', 'Penguin', 'بطريق'],
  owl: ['🦉', 'Owl', 'بومة'], turtle: ['🐢', 'Turtle', 'سلحفاة'], hamster: ['🐹', 'Hamster', 'هامستر'], unicorn: ['🦄', 'Unicorn', 'يونيكورن'],
  wolf: ['🐺', 'Wolf', 'ذئب'], lion: ['🦁', 'Lion', 'أسد'], bear: ['🐻', 'Bear', 'دب'], frog: ['🐸', 'Frog', 'ضفدع'],
  octopus: ['🐙', 'Octopus', 'أخطبوط'], parrot: ['🦜', 'Parrot', 'ببغاء'], tiger: ['🐯', 'Tiger', 'نمر'], monkey: ['🐵', 'Monkey', 'قرد'],
  koala: ['🐨', 'Koala', 'كوالا'], dino: ['🦖', 'Dinosaur', 'ديناصور'], phoenix: ['🔥', 'Phoenix', 'عنقاء'], bat: ['🦇', 'Bat', 'خفاش'], snail: ['🐌', 'Snail', 'حلزون'],
};
const data = bi('pet', 'حيوان', 'Adopt & care for your virtual pet', 'تبنَّ حيوانك الافتراضي واعتنِ به', (b) => b
  .addStringOption((o) => o.setName('type').setDescription('Animal | الحيوان').addChoices(...Object.entries(TYPES).map(([k, v]) => ({ name: `${v[1]} | ${v[2]}`, value: k }))))
  .addStringOption((o) => o.setName('name').setDescription('Pet name | اسم الحيوان').setMaxLength(20)));

// stats drain over real time (per hour)
const DECAY = { hunger: 5, happy: 3.5, sleep: 2.5 };
function tick(p) {
  const h = (Date.now() - p.updated) / 36e5;
  for (const k of Object.keys(DECAY)) p[k] = Math.max(0, p[k] - DECAY[k] * h);
  p.updated = Date.now();
}
const clamp = (v) => Math.max(0, Math.min(100, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- HUD rendering ----------
const E = '\u001b';
const col = (v) => (v >= 60 ? 36 : v >= 30 ? 33 : 31); // cyan / amber / red
const line = (label, v) => `${E}[1;37m${label.padEnd(7)}${E}[0m ${E}[1;${col(v)}m${bar(v, 12)} ${String(Math.round(v)).padStart(3)}%${E}[0m`;

function panel(pet, lang, uid, note, busy = false) {
  tick(pet); db.save();
  const [em, en, ar] = TYPES[pet.type];
  const lvl = Math.floor(pet.xp / 100) + 1, xp = pet.xp % 100;
  const min = Math.min(pet.hunger, pet.happy, pet.sleep);
  const [status, sc] = min >= 60 ? ['OPTIMAL', 32] : min >= 30 ? ['STABLE', 36] : min >= 15 ? ['WARNING', 33] : ['CRITICAL', 31];
  const hud = '```ansi\n' +
    `${E}[1;34m◤ NEURAL LINK ▸ ${en.toUpperCase()}-${String(lvl).padStart(2, '0')} ◢${E}[0m\n` +
    `${E}[0;30m────────────────────────────${E}[0m\n` +
    `${line('HUNGER', pet.hunger)}\n${line('JOY', pet.happy)}\n${line('ENERGY', pet.sleep)}\n` +
    `${E}[0;30m────────────────────────────${E}[0m\n` +
    `${E}[1;34mLVL ${String(lvl).padStart(2, '0')}${E}[0m ${E}[1;36m${bar(xp, 12)}${E}[0m ${E}[0;37m${xp}/100 XP${E}[0m\n` +
    `${E}[1;37mSTATUS${E}[0m ▸ ${E}[1;${sc}m${status}${E}[0m` +
    '\n```';
  const warn = [];
  if (pet.hunger < 25) warn.push(L(lang, '🍖 Needs fuel!', '🍖 يحتاج طعاماً!'));
  if (pet.happy < 25) warn.push(L(lang, '💔 Lonely!', '💔 وحيد!'));
  if (pet.sleep < 25) warn.push(L(lang, '🔋 Low energy!', '🔋 طاقة منخفضة!'));
  const desc = `# ${em}\n**${pet.name}** · ${L(lang, en, ar)} · ${L(lang, 'Level', 'المستوى')} **${lvl}**\n${hud}` +
    (warn.length ? warn.join('  ') + '\n' : '') +
    (note ? `> ${note}` : '');
  const e = embed(L(lang, 'COMPANION CORE', 'نواة الرفيق'), desc, min < 15 ? COLORS.bad : COLORS.navy);

  const id = (a) => `pet:${a}:${uid}:${lang}`;
  const st = (urgent) => (urgent ? ButtonStyle.Danger : ButtonStyle.Secondary); // red = needs attention
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(id('feed')).setLabel(L(lang, 'FEED', 'تغذية')).setEmoji('🧬').setStyle(st(pet.hunger < 25)).setDisabled(busy),
    new ButtonBuilder().setCustomId(id('play')).setLabel(L(lang, 'PLAY', 'لعب')).setEmoji('⚡').setStyle(st(pet.happy < 25)).setDisabled(busy),
    new ButtonBuilder().setCustomId(id('sleep')).setLabel(L(lang, 'RECHARGE', 'شحن')).setEmoji('🔋').setStyle(st(pet.sleep < 25)).setDisabled(busy),
    new ButtonBuilder().setCustomId(id('cuddle')).setLabel(L(lang, 'BOND', 'ارتباط')).setEmoji('💠').setStyle(ButtonStyle.Secondary).setDisabled(busy),
    new ButtonBuilder().setCustomId(id('refresh')).setEmoji('🔄').setStyle(ButtonStyle.Secondary).setDisabled(busy));
  return { embeds: [e], components: [row] };
}
function adopt(uid, type, name) {
  const u = db.user(uid);
  u.pet = { type, name: name || TYPES[type][1], hunger: 100, happy: 100, sleep: 100, xp: 0, updated: Date.now() };
  db.save(); return u.pet;
}
const hatch = (lang, p) => L(lang, `⚡ Link established. ${p.name} is online!`, `⚡ تم الاتصال. ${p.name} متصل!`);

module.exports = {
  data, prefix: 'pet:',
  async execute(i) {
    const lang = langOf(i), u = db.user(i.user.id), type = i.options.getString('type'), name = i.options.getString('name');
    if (!u.pet) {
      if (type) { const p = adopt(i.user.id, type, name); return i.reply(panel(p, lang, i.user.id, hatch(lang, p))); }
      const menu = new StringSelectMenuBuilder().setCustomId(`pet:adopt:${i.user.id}:${lang}`).setPlaceholder(L(lang, 'Select a companion…', 'اختر رفيقك…'))
        .addOptions(Object.entries(TYPES).map(([k, v]) => ({ label: L(lang, v[1], v[2]), value: k, emoji: v[0] })));
      return i.reply({ embeds: [embed(L(lang, 'COMPANION LAB', 'مختبر الرفقاء'), '```ansi\n' + `${E}[1;34m◤ SELECT A COMPANION ◢${E}[0m\n${E}[0;37mNo link detected. Choose a unit to initialize.${E}[0m` + '\n```')], components: [new ActionRowBuilder().addComponents(menu)] });
    }
    if (name) u.pet.name = name;
    db.save();
    return i.reply(panel(u.pet, lang, i.user.id, name ? L(lang, '✏️ Designation updated.', '✏️ تم تحديث الاسم.') : null));
  },

  async component(i) {
    const [, act, uid, lang] = i.customId.split(':');
    if (i.user.id !== uid) return i.reply({ content: L(lang, 'Access denied: this isn\'t your companion. Use /pet.', 'مرفوض: هذا ليس رفيقك. استخدم /حيوان.'), flags: MessageFlags.Ephemeral });
    if (act === 'adopt') { const p = adopt(uid, i.values[0]); return i.update(panel(p, lang, uid, hatch(lang, p))); }
    const p = db.user(uid).pet;
    if (!p) return i.update({ content: 'No companion linked.', embeds: [], components: [] });
    tick(p);
    let note = null, acted = true;
    if (act === 'feed') {
      if (p.hunger > 95) { note = L(lang, `${p.name}'s tank is full. 🤢`, `${p.name} شبعان تماماً. 🤢`); acted = false; }
      else { p.hunger = clamp(p.hunger + 30); p.happy = clamp(p.happy + 3); p.xp += 5; note = pick(L(lang, ['Nutrients absorbed. 😋', 'Fuel cells restored! 🍗', 'Best meal in the sector!'], ['تم امتصاص الغذاء. 😋', 'تم تعبئة الطاقة! 🍗', 'أفضل وجبة!'])); }
    } else if (act === 'play') {
      if (p.sleep < 10) { note = L(lang, `${p.name} is out of energy… 😴`, `${p.name} بلا طاقة… 😴`); acted = false; }
      else if (p.hunger < 10) { note = L(lang, `${p.name} needs fuel before playing! 🍖`, `${p.name} يحتاج طعاماً قبل اللعب! 🍖`); acted = false; }
      else { p.happy = clamp(p.happy + 22); p.sleep = clamp(p.sleep - 10); p.hunger = clamp(p.hunger - 8); p.xp += 10; note = pick(L(lang, ['Chased a plasma orb! ✨', 'Won a hologram duel! 🎮', 'Zoomed through the grid! 💨', 'Won a zero-gravity tug-of-war! 🪢'], ['طارد كرة بلازما! ✨', 'فاز في مبارزة هولوغرام! 🎮', 'انطلق عبر الشبكة! 💨', 'فاز في شد حبل بلا جاذبية! 🪢'])); }
    } else if (act === 'sleep') {
      if (p.sleep > 90) { note = L(lang, `${p.name}'s battery is already full. 👀`, `${p.name} طاقته ممتلئة. 👀`); acted = false; }
      else { p.sleep = clamp(p.sleep + 40); p.hunger = clamp(p.hunger - 5); p.xp += 4; note = pick(L(lang, ['Recharging… 🔋', 'Entering sleep mode 🌙', 'Dreaming in binary 💤'], ['جارٍ الشحن… 🔋', 'دخل وضع النوم 🌙', 'يحلم بالأكواد 💤'])); }
    } else if (act === 'cuddle') { p.happy = clamp(p.happy + 8); p.xp += 2; note = pick(L(lang, ['Bond strengthened 💞', 'Emotional sync complete 🥰', 'Best friends, upgraded!'], ['تقوّى الارتباط 💞', 'اكتملت المزامنة العاطفية 🥰', 'أصدقاء للأبد!'])); }
    db.save();

    if (act === 'refresh' || !acted) return i.update(panel(p, lang, uid, note));
    // short "processing" frame before the result, for the sci-fi feel
    await i.update(panel(p, lang, uid, L(lang, '`▰▰▱▱▱` ⚡ PROCESSING…', '`▰▰▱▱▱` ⚡ جارٍ المعالجة…'), true));
    await sleep(700);
    return i.editReply(panel(p, lang, uid, note));
  },
};
