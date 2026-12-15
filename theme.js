const { EmbedBuilder } = require('discord.js');
// Deep navy-black palette
const COLORS = { navy: 0x0a1a3f, deep: 0x050b1e, cyan: 0x00d4ff, bad: 0xff3b5c, ok: 0x1e90ff };
const NAME = () => process.env.BOT_NAME || 'NOVA';

function embed(title, desc, color = COLORS.navy) {
  const e = new EmbedBuilder().setColor(color).setTimestamp()
    .setFooter({ text: `◤ ${NAME().toUpperCase()} // NEURAL CORE ONLINE ◢` });
  if (title) e.setTitle(`◈ ${title}`);
  if (desc) e.setDescription(desc);
  return e;
}
// ```ansi blocks render with a dark background + coloured text: the "terminal from the future" look
const hud = (t, c = 36) => '```ansi\n\u001b[1;' + c + 'm' + t + '\u001b[0m\n```';
const bar = (pct, len = 10) => {
  const f = Math.round((Math.max(0, Math.min(100, pct)) / 100) * len);
  return '▰'.repeat(f) + '▱'.repeat(len - f);
};
module.exports = { embed, hud, bar, COLORS };
