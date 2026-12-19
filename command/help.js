const { bi, langOf, L } = require('../lib/i18n');
const { embed, hud } = require('../lib/theme');

const data = bi('help', 'مساعدة', 'Show everything I can do', 'اعرض كل ما أستطيع فعله', (b) => b);
const N = () => process.env.BOT_NAME || 'Nova';

module.exports = {
  data,
  async execute(i) {
    const lang = langOf(i);
    const e = embed(L(lang, 'COMMAND MATRIX', 'مصفوفة الأوامر'),
      hud(L(lang, '◤ NEURAL INTERFACE ONLINE ◢', '◤ الواجهة العصبية متصلة ◢'), 34) +
      L(lang, `Use **/help** for English or **/مساعدة** for Arabic. Every command also has an Arabic twin.`,
        `استخدم **/مساعدة** بالعربية أو **/help** بالإنجليزية. لكل أمر نسخة إنجليزية وعربية.`));
    e.addFields(
      { name: L(lang, '🧠 AI Brain', '🧠 العقل الذكي'), value: L(lang,
        `Say my name: **${N()} what's the news in Russia?** · **${N()} weather in Paris?**\nAsk anything, any subject. DM me anytime for advice & solutions.`,
        `ناديني باسمي: **${N()} ما آخر أخبار روسيا؟** · **${N()} كيف الطقس في باريس؟**\nاسأل عن أي شيء وفي أي موضوع. راسلني خاص للنصائح والحلول.`) },
      { name: L(lang, '🎫 Tickets', '🎫 التذاكر'), value: L(lang, '`/ticket add` `/ticket remove` `/ticket close` + panel button', '`/تذكرة add` `/تذكرة remove` `/تذكرة close` + زر لوحة التذاكر') },
      { name: L(lang, '🔢 Counting', '🔢 العدّ'), value: L(lang, 'Count in the counting channel with `1, 2, 3` or `١، ٢، ٣`. ✅ = correct.', 'عدّ في روم العدّ بـ `1, 2, 3` أو `١، ٢، ٣`. ✅ = صحيح.') },
      { name: L(lang, '🛡️ Moderation (staff only)', '🛡️ الإدارة (للإدارة فقط)'), value: L(lang,
        '`/ban` `/unban` `/kick` `/mute` `/unmute` `/timeout` `/jail` `/free`',
        '`/حظر` `/فك_حظر` `/طرد` `/كتم` `/فك_كتم` `/مهلة` `/سجن` `/تحرير`') },
      { name: L(lang, '🎵 Music (free, up to 400% volume)', '🎵 الموسيقى (مجانية، صوت حتى 400%)'), value: L(lang,
        '`/play` `/pause` `/resume` `/skip` `/stop` `/queue` `/volume` `/nowplaying` `/loop` `/shuffle` `/playlist`',
        '`/تشغيل` `/ايقاف_مؤقت` `/استئناف` `/تخطي` `/ايقاف` `/قائمة` `/صوت` `/الان` `/تكرار` `/خلط` `/قوائمي`') },
      { name: L(lang, '🎮 Games', '🎮 الألعاب'), value: L(lang,
        '`/game hangman` `/game flag` `/game place` `/game logo` `/game mines`', '`/لعبة hangman` `/لعبة flag` `/لعبة place` `/لعبة logo` `/لعبة mines`') },
      { name: L(lang, '🐾 Pets', '🐾 الحيوانات'), value: L(lang, '`/pet adopt` pick from 25 animals · `/mypet` play mini-games, earn coins & style your pet · `/pet refresh` start over.', '`/حيوان adopt` اختر من 25 حيواناً · `/حيواني` العب الألعاب واكسب العملات وزيّن حيوانك · `/حيوان refresh` ابدأ من جديد.') },
    );
    await i.reply({ embeds: [e] });
  },
};
