const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { embed, hud, COLORS } = require('../lib/theme');
const { bi, langOf, L } = require('../lib/i18n');

const D = (o) => o.setName('rounds').setDescription('Rounds 1-10 | عدد الجولات').setMinValue(1).setMaxValue(10);
const data = bi('game', 'لعبة', 'Play a game', 'العب لعبة', (b) => b
  .addSubcommand((s) => s.setName('hangman').setDescription('Hangman | المشنقة'))
  .addSubcommand((s) => s.setName('flag').setDescription('Guess the flag | خمّن العلم').addIntegerOption(D))
  .addSubcommand((s) => s.setName('place').setDescription('Guess the place | خمّن المكان').addIntegerOption(D))
  .addSubcommand((s) => s.setName('logo').setDescription('Guess the logo | خمّن الشعار').addIntegerOption(D))
  .addSubcommand((s) => s.setName('mines').setDescription('Mines | الألغام').addIntegerOption((o) => o.setName('mines').setDescription('Number of mines 1-10 | عدد الألغام').setMinValue(1).setMaxValue(10))));

const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u064B-\u0652\u0640\u0300-\u036f]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}]/gu, '');

// ================= DATA =================
const FLAGS = ['sa|Saudi Arabia|السعودية|ksa', 'eg|Egypt|مصر', 'ae|United Arab Emirates|الإمارات|uae', 'kw|Kuwait|الكويت', 'qa|Qatar|قطر', 'om|Oman|عمان', 'jo|Jordan|الأردن', 'lb|Lebanon|لبنان', 'iq|Iraq|العراق', 'sy|Syria|سوريا', 'ps|Palestine|فلسطين', 'ma|Morocco|المغرب', 'dz|Algeria|الجزائر', 'tn|Tunisia|تونس', 'ly|Libya|ليبيا', 'sd|Sudan|السودان', 'ye|Yemen|اليمن', 'bh|Bahrain|البحرين', 'tr|Turkey|تركيا|turkiye', 'us|United States|الولايات المتحدة|امريكا|usa|america', 'gb|United Kingdom|بريطانيا|uk|england|المملكة المتحدة', 'fr|France|فرنسا', 'de|Germany|المانيا', 'it|Italy|ايطاليا', 'es|Spain|اسبانيا', 'pt|Portugal|البرتغال', 'br|Brazil|البرازيل', 'ar|Argentina|الارجنتين', 'jp|Japan|اليابان', 'kr|South Korea|كوريا الجنوبية|korea|كوريا', 'cn|China|الصين', 'in|India|الهند', 'ru|Russia|روسيا', 'ca|Canada|كندا', 'au|Australia|استراليا', 'mx|Mexico|المكسيك', 'nl|Netherlands|هولندا|holland', 'se|Sweden|السويد', 'ch|Switzerland|سويسرا', 'za|South Africa|جنوب افريقيا', 'ng|Nigeria|نيجيريا', 'pk|Pakistan|باكستان', 'id|Indonesia|اندونيسيا', 'my|Malaysia|ماليزيا', 'gr|Greece|اليونان', 'no|Norway|النرويج', 'pl|Poland|بولندا', 'ua|Ukraine|اوكرانيا'].map((s) => { const [code, en, ar, ...al] = s.split('|'); return { code, en, ar, answers: [en, ar, ...al] }; });

const PLACES = [
  { en: 'An iron lattice tower on the Champ de Mars, finished in 1889.', ar: 'برج حديدي شبكي أُنشئ عام 1889.', a: ['paris', 'france', 'باريس', 'فرنسا'] },
  { en: 'Ancient tombs built for pharaohs, the last standing wonder of the ancient world.', ar: 'مقابر قديمة بُنيت للفراعنة، آخر عجائب الدنيا القديمة الباقية.', a: ['egypt', 'giza', 'cairo', 'مصر', 'الجيزة', 'القاهرة'] },
  { en: 'A huge oval amphitheatre where gladiators once fought.', ar: 'مدرج بيضاوي ضخم كان يقاتل فيه المصارعون.', a: ['rome', 'italy', 'روما', 'ايطاليا'] },
  { en: 'A white marble mausoleum built by an emperor for his wife.', ar: 'ضريح من الرخام الأبيض بناه إمبراطور لزوجته.', a: ['india', 'agra', 'الهند', 'اجرا'] },
  { en: 'The tallest building in the world, in a desert city.', ar: 'أطول مبنى في العالم، في مدينة صحراوية.', a: ['dubai', 'uae', 'united arab emirates', 'دبي', 'الامارات'] },
  { en: 'A 15th-century Inca citadel high in the Andes.', ar: 'قلعة من حضارة الإنكا على ارتفاع شاهق في الأنديز.', a: ['peru', 'بيرو', 'machu picchu', 'ماتشو بيتشو'] },
  { en: 'A copper statue gifted by France, welcoming ships to the harbour.', ar: 'تمثال نحاسي أهدته فرنسا يستقبل السفن في الميناء.', a: ['new york', 'usa', 'united states', 'نيويورك', 'امريكا'] },
  { en: 'A famous clock tower beside the Thames.', ar: 'برج ساعة شهير بجانب نهر التايمز.', a: ['london', 'uk', 'england', 'britain', 'لندن', 'بريطانيا'] },
  { en: 'A huge ancient wall built to protect against northern invasions.', ar: 'سور قديم ضخم بُني للحماية من الغزوات الشمالية.', a: ['china', 'الصين'] },
  { en: 'The "Rose City" carved into pink sandstone cliffs.', ar: '"المدينة الوردية" المنحوتة في الصخر الرملي.', a: ['jordan', 'petra', 'الاردن', 'البتراء'] },
  { en: 'A former cathedral-mosque-museum with a massive dome, straddling two continents.', ar: 'مبنى ضخم بقبة عملاقة كان كنيسة ثم مسجداً ثم متحفاً، في مدينة بين قارتين.', a: ['istanbul', 'turkey', 'اسطنبول', 'تركيا'] },
  { en: 'A sail-shaped performing arts house on a harbour.', ar: 'دار أوبرا بشكل أشرعة على ميناء.', a: ['sydney', 'australia', 'سيدني', 'استراليا'] },
  { en: 'A giant statue of Jesus with open arms above a Brazilian city.', ar: 'تمثال ضخم مفتوح الذراعين يطل على مدينة برازيلية.', a: ['rio', 'rio de janeiro', 'brazil', 'ريو', 'البرازيل'] },
  { en: 'A moorish palace-fortress on a hill in Andalusia.', ar: 'قصر وقلعة أندلسية على تلة في الأندلس.', a: ['granada', 'spain', 'غرناطة', 'اسبانيا'] },
  { en: 'A sacred snow-capped volcano, perfectly cone-shaped.', ar: 'بركان مقدس مكلل بالثلوج على شكل مخروط مثالي.', a: ['japan', 'اليابان', 'fuji', 'فوجي'] },
];
const LOGOS = ['nike.com|Nike|نايك|نايكي', 'apple.com|Apple|ابل|آبل', 'google.com|Google|جوجل|قوقل', 'amazon.com|Amazon|امازون', 'netflix.com|Netflix|نتفلكس|نيتفلكس', 'spotify.com|Spotify|سبوتيفاي', 'youtube.com|YouTube|يوتيوب', 'x.com|X|Twitter|تويتر|اكس', 'facebook.com|Facebook|فيسبوك', 'instagram.com|Instagram|انستقرام|انستغرام', 'whatsapp.com|WhatsApp|واتساب|واتس اب', 'microsoft.com|Microsoft|مايكروسوفت', 'tesla.com|Tesla|تسلا', 'starbucks.com|Starbucks|ستاربكس', 'adidas.com|Adidas|اديداس|أديداس', 'samsung.com|Samsung|سامسونج|سامسونغ', 'discord.com|Discord|ديسكورد', 'github.com|GitHub|جيتهب', 'snapchat.com|Snapchat|سناب شات|سناب', 'pepsi.com|Pepsi|بيبسي', 'coca-cola.com|Coca Cola|كوكاكولا|كوكا كولا', 'ikea.com|IKEA|ايكيا', 'playstation.com|PlayStation|بلايستيشن|بلاي ستيشن', 'mcdonalds.com|McDonalds|ماكدونالدز|ماك'].map((s) => { const [d, en, ...al] = s.split('|'); return { domain: d, answers: [en, ...al] }; });

const WORDS = {
  en: ['javascript', 'galaxy', 'astronaut', 'keyboard', 'universe', 'hologram', 'satellite', 'dragon', 'pyramid', 'volcano', 'elephant', 'telescope', 'algorithm', 'submarine', 'lightning', 'chocolate', 'mountain', 'butterfly', 'library', 'rainbow'],
  ar: ['مكتبة', 'طائرة', 'صحراء', 'حاسوب', 'مدرسة', 'فراشة', 'قمر', 'سفينة', 'نخلة', 'كهرباء', 'مطار', 'برتقال', 'شلال', 'جمل', 'قلعة', 'سحابة', 'مستشفى', 'مهندس', 'هاتف', 'بركان'],
};

// ================= generic quiz engine =================
async function quiz(i, lang, title, pool, makeEmbed) {
  const rounds = i.options.getInteger('rounds') || 5, picks = shuffle(pool).slice(0, rounds), scores = new Map();
  await i.reply({ embeds: [embed(title, hud(L(lang, '◤ INITIALIZING ◢', '◤ جارٍ التهيئة ◢'), 34) + L(lang, `**${rounds}** rounds · 25s each · type your answer in chat!`, `**${rounds}** جولات · 25 ثانية لكل جولة · اكتب إجابتك في الشات!`))] });
  for (let n = 0; n < picks.length; n++) {
    const q = picks[n], ans = q.answers.map(norm);
    await i.channel.send({ embeds: [makeEmbed(q, n + 1, picks.length)] });
    const got = await i.channel.awaitMessages({ filter: (m) => !m.author.bot && ans.includes(norm(m.content)), max: 1, time: 25000 });
    const w = got.first();
    if (w) { scores.set(w.author.id, (scores.get(w.author.id) || 0) + 1); w.react('✅').catch(() => {}); await i.channel.send({ embeds: [embed(null, L(lang, `🎯 ${w.author} got it! Answer: **${q.answers[0]}**`, `🎯 ${w.author} أصاب! الإجابة: **${q.answers[0]}**`), COLORS.ok)] }); }
    else await i.channel.send({ embeds: [embed(null, L(lang, `⌛ Time's up! Answer: **${q.answers[0]}**`, `⌛ انتهى الوقت! الإجابة: **${q.answers[0]}**`), COLORS.bad)] });
  }
  const board = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([id, s], k) => `${['🥇', '🥈', '🥉'][k] || '▫️'} <@${id}> — **${s}**`).join('\n') || L(lang, 'Nobody scored.', 'لم يسجل أحد نقاطاً.');
  return i.channel.send({ embeds: [embed(L(lang, 'FINAL SCOREBOARD', 'لوحة النتائج النهائية'), board)] });
}

// ================= hangman =================
const draw = (w) => ['  +---+', '  |   |', `  ${w > 0 ? 'O' : ' '}   |`, ` ${w > 2 ? '/' : ' '}${w > 1 ? '|' : ' '}${w > 3 ? '\\' : ' '}  |`, ` ${w > 4 ? '/' : ' '} ${w > 5 ? '\\' : ' '}   |`, '      |', '========='].join('\n');
async function hangman(i, lang) {
  const word = norm(WORDS[lang][Math.floor(Math.random() * WORDS[lang].length)]), guessed = new Set(), wrong = new Set();
  const render = (state) => {
    const shown = [...word].map((c) => (guessed.has(c) || state ? c : '_')).join(' ');
    return embed(L(lang, 'HANGMAN', 'المشنقة'), '```\n' + draw(wrong.size) + '\n```' + hud(shown, 36) + `${L(lang, 'Wrong', 'خاطئة')}: ${[...wrong].join(' ') || '—'}  (${wrong.size}/6)\n${state === 'win' ? L(lang, '🏆 **Solved!**', '🏆 **تم الحل!**') : state === 'lose' ? L(lang, `💀 **Game over!** The word was **${word}**`, `💀 **انتهت اللعبة!** الكلمة كانت **${word}**`) : L(lang, 'Type a letter or the full word in chat!', 'اكتب حرفاً أو الكلمة كاملة في الشات!')}`, state === 'lose' ? COLORS.bad : COLORS.navy);
  };
  await i.reply({ embeds: [render()] });
  const msg = await i.fetchReply();
  const col = i.channel.createMessageCollector({ filter: (m) => !m.author.bot, time: 180000 });
  col.on('collect', async (m) => {
    const t = norm(m.content); if (!t) return;
    let state = null;
    if (t.length === 1) { if (guessed.has(t) || wrong.has(t)) return; word.includes(t) ? guessed.add(t) : wrong.add(t); m.react(word.includes(t) ? '✅' : '❌').catch(() => {}); }
    else if (t === word) { [...word].forEach((c) => guessed.add(c)); }
    else { wrong.add(t.slice(0, 3) + '…'); m.react('❌').catch(() => {}); }
    if ([...word].every((c) => guessed.has(c))) state = 'win'; else if (wrong.size >= 6) state = 'lose';
    await msg.edit({ embeds: [render(state)] }).catch(() => {});
    if (state) col.stop();
  });
}

// ================= mines (4x5 grid + cash-out) =================
const games = new Map(), TILES = 20;
const mult = (s) => { let m = 1; for (let k = 0; k < s.rev.size; k++) m *= (TILES - k) / (TILES - s.mc - k); return s.rev.size ? m * 0.97 : 1; };
function minesView(s, over, lang) {
  const rows = [];
  for (let r = 0; r < 4; r++) {
    const row = new ActionRowBuilder();
    for (let c = 0; c < 5; c++) {
      const idx = r * 5 + c, b = new ButtonBuilder().setCustomId(`mines:t:${idx}`);
      if (s.rev.has(idx)) b.setEmoji('💎').setStyle(ButtonStyle.Success).setDisabled(true);
      else if (over && s.mines.has(idx)) b.setEmoji('💣').setStyle(ButtonStyle.Danger).setDisabled(true);
      else if (over) b.setEmoji('▫️').setStyle(ButtonStyle.Secondary).setDisabled(true);
      else b.setEmoji('❔').setStyle(ButtonStyle.Secondary);
      row.addComponents(b);
    }
    rows.push(row);
  }
  rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('mines:c').setLabel(L(lang, `Cash out  ×${mult(s).toFixed(2)}`, `اسحب  ×${mult(s).toFixed(2)}`)).setEmoji('💰').setStyle(ButtonStyle.Primary).setDisabled(over || !s.rev.size)));
  return rows;
}
async function mines(i, lang) {
  const mc = i.options.getInteger('mines') || 5;
  const s = { owner: i.user.id, mc, mines: new Set(shuffle([...Array(TILES).keys()]).slice(0, mc)), rev: new Set(), lang };
  await i.reply({ embeds: [embed(L(lang, 'MINES', 'الألغام'), L(lang, `${i.user} — **${mc}** mines hidden in **${TILES}** tiles. Find 💎, avoid 💣, cash out anytime!`, `${i.user} — **${mc}** ألغام مخبأة في **${TILES}** مربع. اجمع 💎 وتجنب 💣 واسحب في أي وقت!`))], components: minesView(s, false, lang) });
  const msg = await i.fetchReply();
  games.set(msg.id, s); setTimeout(() => games.delete(msg.id), 600000);
}
async function minesClick(i) {
  const s = games.get(i.message.id), lang = s?.lang || 'en';
  if (!s) return i.reply({ content: L(lang, 'Game expired.', 'انتهت اللعبة.'), flags: MessageFlags.Ephemeral });
  if (i.user.id !== s.owner) return i.reply({ content: L(lang, 'This is not your game!', 'هذه ليست لعبتك!'), flags: MessageFlags.Ephemeral });
  const [, act, idx] = i.customId.split(':'), fin = (title, text, color) => { games.delete(i.message.id); return i.update({ embeds: [embed(title, text, color)], components: minesView(s, true, lang) }); };
  if (act === 'c') return fin(L(lang, 'CASHED OUT', 'تم السحب'), L(lang, `💰 ${i.user} cashed out at **×${mult(s).toFixed(2)}** with **${s.rev.size}** gems!`, `💰 ${i.user} سحب عند **×${mult(s).toFixed(2)}** مع **${s.rev.size}** جواهر!`), COLORS.ok);
  const n = +idx;
  if (s.mines.has(n)) { s.rev.add(n); const r = s.rev.size - 1; s.rev.delete(n); return fin(L(lang, 'BOOM!', 'انفجار!'), L(lang, `💥 ${i.user} hit a mine after **${r}** gems.`, `💥 ${i.user} داس على لغم بعد **${r}** جواهر.`), COLORS.bad); }
  s.rev.add(n);
  if (s.rev.size === TILES - s.mc) return fin(L(lang, 'PERFECT CLEAR', 'فوز كامل'), L(lang, `🏆 ${i.user} found every gem! **×${mult(s).toFixed(2)}**`, `🏆 ${i.user} وجد كل الجواهر! **×${mult(s).toFixed(2)}**`), COLORS.cyan);
  return i.update({ embeds: [embed(L(lang, 'MINES', 'الألغام'), L(lang, `💎 **${s.rev.size}** gems · multiplier **×${mult(s).toFixed(2)}**`, `💎 **${s.rev.size}** جواهر · المضاعف **×${mult(s).toFixed(2)}**`))], components: minesView(s, false, lang) });
}

module.exports = {
  data, prefix: 'mines:', component: minesClick,
  async execute(i) {
    const lang = langOf(i), sub = i.options.getSubcommand();
    if (sub === 'hangman') return hangman(i, lang);
    if (sub === 'mines') return mines(i, lang);
    if (sub === 'flag') return quiz(i, lang, L(lang, 'GUESS THE FLAG', 'خمّن العلم'), FLAGS, (q, n, t) => embed(`${L(lang, 'Flag', 'علم')} ${n}/${t}`, L(lang, 'Which country is this?', 'لأي دولة هذا العلم؟')).setImage(`https://flagcdn.com/w320/${q.code}.png`));
    if (sub === 'logo') return quiz(i, lang, L(lang, 'GUESS THE LOGO', 'خمّن الشعار'), LOGOS, (q, n, t) => embed(`${L(lang, 'Logo', 'شعار')} ${n}/${t}`, L(lang, 'Which brand is this?', 'لأي علامة تجارية هذا الشعار؟')).setImage(`https://www.google.com/s2/favicons?domain=${q.domain}&sz=256`));
    if (sub === 'place') return quiz(i, lang, L(lang, 'GUESS THE PLACE', 'خمّن المكان'), PLACES.map((p) => ({ ...p, answers: [p.a[0], ...p.a.slice(1)] })), (q, n, t) => embed(`${L(lang, 'Place', 'مكان')} ${n}/${t}`, `🌍 ${L(lang, q.en, q.ar)}\n\n${L(lang, 'Name the **city or country**!', 'اذكر **المدينة أو الدولة**!')}`));
  },
};
