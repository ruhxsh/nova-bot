const { SlashCommandBuilder } = require('discord.js');
const L = (lang, en, ar) => (lang === 'ar' ? ar : en);
const langOf = (i) => (/[\u0600-\u06FF]/.test(i.commandName || '') ? 'ar' : 'en');
// Discord has no Arabic locale, so each command is registered twice: English name + Arabic name.
function bi(en, ar, dEn, dAr, cfg) {
  return [[en, dEn], [ar, dAr]].map(([n, d]) => cfg(new SlashCommandBuilder().setName(n).setDescription(d)));
}
module.exports = { L, langOf, bi };
