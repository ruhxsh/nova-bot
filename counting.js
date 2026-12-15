const db = require('./db');
const { L } = require('./i18n');
const { embed, COLORS } = require('./theme');
const AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
const parse = (s) => {
  const n = s.trim().replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[۰-۹]/g, (d) => FA.indexOf(d));
  return /^\d{1,15}$/.test(n) ? parseInt(n, 10) : null;
};
const show = (n, lang) => (lang === 'ar' ? String(n).replace(/\d/g, (d) => AR[d]) : String(n));

// returns true if the message was in the counting channel (so other handlers skip it)
module.exports = async function counting(msg) {
  const C = db.guild(msg.guild.id).counting;
  if (!C.channel || msg.channel.id !== C.channel) return false;
  const num = parse(msg.content);
  if (num === null) return true;
  const lang = /[٠-٩۰-۹]/.test(msg.content) ? 'ar' : 'en';

  if (msg.author.id === C.last) {
    await msg.react('❌').catch(() => {});
    await msg.reply(L(lang, '⛔ You can\'t count twice in a row. Wait for someone else!', '⛔ لا يمكنك العد مرتين متتاليتين. انتظر شخصاً آخر!')).catch(() => {});
    return true;
  }
  if (num === C.count + 1) {
    C.count = num; C.last = msg.author.id; C.highscore = Math.max(C.highscore, num); db.save();
    await msg.react('✅').catch(() => {});
    if (num % 100 === 0)
      msg.channel.send({ embeds: [embed(L(lang, 'MILESTONE', 'إنجاز'), L(lang, `🚀 The server reached **${num}**!`, `🚀 وصل السيرفر إلى **${show(num, lang)}**!`), COLORS.cyan)] }).catch(() => {});
  } else {
    const was = C.count; C.count = 0; C.last = null; db.save();
    await msg.react('❌').catch(() => {});
    await msg.reply({ embeds: [embed(L(lang, 'SEQUENCE BROKEN', 'انكسر التسلسل'),
      L(lang, `${msg.author} ruined it at **${was + 1}**! Next number is **1**.\n🏆 Record: **${C.highscore}**`,
        `${msg.author} أفسد العد عند **${show(was + 1, lang)}**! الرقم التالي هو **${show(1, lang)}**.\n🏆 الرقم القياسي: **${show(C.highscore, lang)}**`), COLORS.bad)] }).catch(() => {});
  }
  return true;
};
