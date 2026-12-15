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
const AR = { حيوان: 'pet' };

// stats drain over real time (per hour)
const DECAY = { hunger: 5, happy: 3.5, sleep: 2.5 };
function tick(p) {
  const h = (Date.now() - p.updated) / 36e5;
  for (const k of Object.keys(DECAY)) p[k] = Math.max(0, p[k] - DECAY[k] * h);
  p.updated = Date.now();
}
const clamp = (v) => Math.max(0, Math.min(100, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function panel(pet, lang, uid, note) {
  tick(pet); db.save();
  const [em, en, ar] = TYPES[pet.type];
  const avg = (pet.hunger + pet.happy + pet.sleep) / 3;
  const mood = avg >= 70 ? ['😄', L(lang, 'Thriving', 'بأفضل حال')] : avg >= 40 ? ['🙂', L(lang, 'Doing okay', 'بخير')] : avg >= 20 ? ['😟', L(lang, 'Needs you!', 'يحتاجك!')] : ['😭', L(lang, 'Desperate for care!', 'يحتاج رعاية عاجلة!')];
  const warn = [];
  if (pet.hunger < 25) warn.push(L(lang, '🍖 Starving!', '🍖 جائع جداً!'));
  if (pet.happy < 25) warn.push(L(lang, '💔 Lonely!', '💔 وحيد!'));
  if (pet.sleep < 25) warn.push(L(lang, '💤 Exhausted!', '💤 منهك!'));
  const e = embed(`${em} ${pet.name} — ${L(lang, en, ar)}`, `# ${em}  ${mood[0]}\n**${L(lang, 'Mood', 'المزاج')}:** ${mood[1]}   •   **${L(lang, 'Level', 'المستوى')} ${Math.floor(pet.xp / 100) + 1}**   (${pet.xp % 100}/100 XP)${warn.length ? '\n' + warn.join('  ') : ''}${note ? `\n\n> ${note}` : ''}`, avg < 25 ? COLORS.bad : COLORS.navy)
    .addFields(
      { name: L(lang, '🍖 Hunger', '🍖 الشبع'), value: `\`${bar(pet.hunger)}\` **${Math.round(pet.hunger)}%**` },
      { name: L(lang, '💖 Happiness', '💖 السعادة'), value: `\`${bar(pet.happy)}\` **${Math.round(pet.happy)}%**` },
      { name: L(lang, '😴 Sleep', '😴 النوم'), value: `\`${bar(pet.sleep)}\` **${Math.round(pet.sleep)}%**` });
  const id = (a) => `pet:${a}:${uid}:${lang}`;
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(id('feed')).setLabel(L(lang, 'Feed', 'أطعم')).setEmoji('🍖').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(id('play')).setLabel(L(lang, 'Play', 'العب')).setEmoji('🎾').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(id('sleep')).setLabel(L(lang, 'Sleep', 'نوّم')).setEmoji('💤').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(id('cuddle')).setLabel(L(lang, 'Cuddle', 'احتضن')).setEmoji('❤️').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(id('refresh')).setEmoji('🔄').setStyle(ButtonStyle.Secondary));
  return { embeds: [e], components: [row] };
}
function adopt(uid, type, name) {
  const u = db.user(uid);
  u.pet = { type, name: name || TYPES[type][1], hunger: 100, happy: 100, sleep: 100, xp: 0, updated: Date.now() };
  db.save(); return u.pet;
}

module.exports = {
  data, prefix: 'pet:',
  async execute(i) {
    const lang = langOf(i), u = db.user(i.user.id), type = i.options.getString('type'), name = i.options.getString('name');
    if (!u.pet) {
      if (type) { const p = adopt(i.user.id, type, name); return i.reply({ ...panel(p, lang, i.user.id, L(lang, `${p.name} just hatched into your life! 🎉`, `${p.name} انضم إلى حياتك! 🎉`)) }); }
      const menu = new StringSelectMenuBuilder().setCustomId(`pet:adopt:${i.user.id}:${lang}`).setPlaceholder(L(lang, 'Choose your companion…', 'اختر رفيقك…'))
        .addOptions(Object.entries(TYPES).map(([k, v]) => ({ label: L(lang, v[1], v[2]), value: k, emoji: v[0] })));
      return i.reply({ embeds: [embed(L(lang, 'ADOPTION CENTER', 'مركز التبني'), L(lang, 'You have no pet yet. Pick one below!', 'ليس لديك حيوان بعد. اختر واحداً بالأسفل!'))], components: [new ActionRowBuilder().addComponents(menu)] });
    }
    if (name) u.pet.name = name;
    db.save();
    return i.reply(panel(u.pet, lang, i.user.id, name ? L(lang, 'Renamed!', 'تم تغيير الاسم!') : null));
  },
  async component(i) {
    const [, act, uid, lang] = i.customId.split(':');
    if (i.user.id !== uid) return i.reply({ content: L(lang, 'This isn\'t your pet! Use /pet.', 'هذا ليس حيوانك! استخدم /حيوان.'), flags: MessageFlags.Ephemeral });
    if (act === 'adopt') { const p = adopt(uid, i.values[0]); return i.update({ ...panel(p, lang, uid, L(lang, `${p.name} just hatched into your life! 🎉`, `${p.name} انضم إلى حياتك! 🎉`)) }); }
    const p = db.user(uid).pet;
    if (!p) return i.update({ content: 'No pet.', embeds: [], components: [] });
    tick(p);
    let note = null;
    if (act === 'feed') {
      if (p.hunger > 95) note = L(lang, `${p.name} is too full to eat! 🤢`, `${p.name} شبعان جداً! 🤢`);
      else { p.hunger = clamp(p.hunger + 30); p.happy = clamp(p.happy + 3); p.xp += 5; note = pick(L(lang, ['*nom nom nom* 😋', 'Delicious! 🍗', 'Best meal ever!'], ['*ممم* 😋', 'لذيذ! 🍗', 'أفضل وجبة!'])); }
    } else if (act === 'play') {
      if (p.sleep < 10) note = L(lang, `${p.name} is too tired to play… 😴`, `${p.name} متعب جداً للعب… 😴`);
      else if (p.hunger < 10) note = L(lang, `${p.name} is too hungry to play! 🍖`, `${p.name} جائع جداً للعب! 🍖`);
      else { p.happy = clamp(p.happy + 22); p.sleep = clamp(p.sleep - 10); p.hunger = clamp(p.hunger - 8); p.xp += 10; note = pick(L(lang, ['Chased a glowing orb! ✨', 'Played hide & seek! 🙈', 'Zoomed around the room! 💨', 'Won a tug-of-war! 🪢'], ['طارد كرة مضيئة! ✨', 'لعبتم الغميضة! 🙈', 'ركض في الغرفة! 💨', 'ربح في شد الحبل! 🪢'])); }
    } else if (act === 'sleep') {
      if (p.sleep > 90) note = L(lang, `${p.name} isn't sleepy. 👀`, `${p.name} غير نعسان. 👀`);
      else { p.sleep = clamp(p.sleep + 40); p.hunger = clamp(p.hunger - 5); p.xp += 4; note = pick(L(lang, ['Zzz… 💤', 'Snoring softly 🌙', 'Dreaming of treats 🍰'], ['زززز… 💤', 'يشخر بهدوء 🌙', 'يحلم بالحلوى 🍰'])); }
    } else if (act === 'cuddle') { p.happy = clamp(p.happy + 8); p.xp += 2; note = pick(L(lang, ['Purrs happily 💞', 'Nuzzles you 🥰', 'Best friends forever!'], ['سعيد جداً 💞', 'يحتضنك 🥰', 'أصدقاء للأبد!'])); }
    db.save();
    return i.update(panel(p, lang, uid, note));
  },
};
