const { MessageFlags } = require('discord.js');
const db = require('../lib/db');
const { bi, langOf, L } = require('../lib/i18n');
const { embed, COLORS } = require('../lib/theme');
const { isStaff, modlog } = require('../lib/perms');

const U = (o) => o.setName('user').setDescription('User | المستخدم').setRequired(true);
const R = (o) => o.setName('reason').setDescription('Reason | السبب');
const D = (o, req = false) => o.setName('duration').setDescription('e.g. 10m, 2h, 1d | مثال 10m').setRequired(req);

const defs = [
  ['ban', 'حظر', 'Ban a member', 'حظر عضو', (b) => b.addUserOption(U).addStringOption(R)],
  ['unban', 'فك_حظر', 'Unban by user ID', 'فك الحظر بالآيدي', (b) => b.addStringOption((o) => o.setName('user_id').setDescription('User ID | الآيدي').setRequired(true)).addStringOption(R)],
  ['kick', 'طرد', 'Kick a member', 'طرد عضو', (b) => b.addUserOption(U).addStringOption(R)],
  ['mute', 'كتم', 'Mute (role) a member', 'كتم عضو', (b) => b.addUserOption(U).addStringOption((o) => D(o)).addStringOption(R)],
  ['unmute', 'فك_كتم', 'Unmute a member', 'فك الكتم', (b) => b.addUserOption(U)],
  ['timeout', 'مهلة', 'Timeout a member (0 = remove)', 'مهلة لعضو (0 = إزالة)', (b) => b.addUserOption(U).addStringOption((o) => D(o, true)).addStringOption(R)],
  ['jail', 'سجن', 'Jail a member', 'سجن عضو', (b) => b.addUserOption(U).addStringOption(R)],
  ['free', 'تحرير', 'Free a jailed member', 'تحرير عضو من السجن', (b) => b.addUserOption(U)],
];
const data = [], AR = {};
for (const [en, ar, dE, dA, cfg] of defs) { data.push(...bi(en, ar, dE, dA, cfg)); AR[ar] = en; }

const MS = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 };
const parseDur = (s) => { if (!s) return null; if (s === '0') return 0; const m = /^(\d+)\s*([smhdw])$/i.exec(s.trim()); return m ? +m[1] * MS[m[2].toLowerCase()] : NaN; };
const eph = { flags: MessageFlags.Ephemeral };

async function ensureMuteRole(guild) {
  const g = db.guild(guild.id);
  let r = g.muteRole && guild.roles.cache.get(g.muteRole);
  if (!r) {
    r = await guild.roles.create({ name: 'Muted', color: 0x1b2a49, permissions: [], reason: 'Mute role' });
    g.muteRole = r.id; db.save();
    for (const ch of guild.channels.cache.values()) {
      if (ch.isThread() || !ch.permissionOverwrites) continue;
      await ch.permissionOverwrites.edit(r, { SendMessages: false, AddReactions: false, Speak: false, SendMessagesInThreads: false }).catch(() => {});
    }
  }
  return r;
}

async function jail(guild, member, reason) {
  const J = db.guild(guild.id).jail;
  const keep = member.roles.cache.filter((r) => r.id !== guild.id && (r.managed || !r.editable)).map((r) => r.id);
  J.saved[member.id] = member.roles.cache.filter((r) => r.id !== guild.id && !r.managed && r.editable && r.id !== J.role).map((r) => r.id);
  db.save();
  await member.roles.set([J.role, ...keep], reason);
  if (member.voice.channel) await member.voice.disconnect(reason).catch(() => {});
  const jc = guild.channels.cache.get(J.channel);
  jc?.send({ content: `${member}`, embeds: [embed('CONTAINMENT NOTICE | إشعار سجن', `You have been jailed. Staff will speak with you here.\nلقد تم سجنك. ستتحدث معك الإدارة هنا.\n**Reason | السبب:** ${reason}`, COLORS.bad)] }).catch(() => {});
}

async function onMemberUpdate(_, n) {
  const J = db.guild(n.guild.id).jail;
  const saved = J.role && J.saved[n.id];
  if (!saved || n.roles.cache.has(J.role)) return;
  delete J.saved[n.id]; db.save();
  await n.roles.add(saved.filter((r) => n.guild.roles.cache.has(r)), 'Released from jail').catch(() => {});
  n.send({ embeds: [embed('RELEASED | تم الإفراج', `You are free in **${n.guild.name}**.\nتم تحريرك في **${n.guild.name}**.`, COLORS.ok)] }).catch(() => {});
}
// evading jail by leaving & rejoining
async function onMemberAdd(m) {
  const J = db.guild(m.guild.id).jail;
  if (J.role && J.saved[m.id]) await m.roles.add(J.role, 'Jail evasion').catch(() => {});
}
async function tickMutes(client) {
  for (const [gid, guild] of client.guilds.cache) {
    const g = db.guild(gid);
    for (const [uid, exp] of Object.entries(g.mutes)) {
      if (exp && exp < Date.now()) {
        delete g.mutes[uid]; db.save();
        const m = await guild.members.fetch(uid).catch(() => null);
        if (m && g.muteRole) await m.roles.remove(g.muteRole, 'Mute expired').catch(() => {});
      }
    }
  }
}

module.exports = {
  data, onMemberUpdate, onMemberAdd, tickMutes,
  async execute(i) {
    const lang = langOf(i), cmd = AR[i.commandName] || i.commandName, g = db.guild(i.guild.id);
    if (!isStaff(i.member)) return i.reply({ embeds: [embed(L(lang, 'ACCESS DENIED', 'تم رفض الوصول'), L(lang, 'Only the owner, co-owners and admins can use this.', 'هذا الأمر للمالك والمالك المشارك والإدارة فقط.'), COLORS.bad)], ...eph });
    const reason = i.options.getString('reason') || L(lang, 'No reason provided', 'لم يُذكر سبب');
    const done = (title, who, extra = '') => {
      const text = `**${L(lang, 'Target', 'العضو')}:** ${who}\n**${L(lang, 'By', 'بواسطة')}:** ${i.user}\n**${L(lang, 'Reason', 'السبب')}:** ${reason}${extra}`;
      modlog(i.guild, title, text);
      return i.editReply({ embeds: [embed(title, text)] });
    };
    await i.deferReply();

    if (cmd === 'unban') {
      const id = i.options.getString('user_id').trim();
      await i.guild.bans.remove(id, reason).catch(() => { throw new Error('not banned'); });
      return done(L(lang, 'UNBANNED', 'تم فك الحظر'), `<@${id}>`);
    }
    const user = i.options.getUser('user');
    const m = await i.guild.members.fetch(user.id).catch(() => null);
    const deny = (en, ar) => i.editReply({ embeds: [embed(L(lang, 'ACTION BLOCKED', 'تم منع الإجراء'), L(lang, en, ar), COLORS.bad)] });
    if (user.id === i.user.id) return deny('You can\'t do that to yourself.', 'لا يمكنك فعل ذلك بنفسك.');
    if (m && isStaff(m) && ['ban', 'kick', 'mute', 'timeout', 'jail'].includes(cmd)) return deny('You can\'t punish staff.', 'لا يمكنك معاقبة الإدارة.');

    if (cmd === 'ban') {
      if (m && !m.bannable) return deny('My role is too low to ban them.', 'رتبتي أقل من أن أحظره.');
      await i.guild.members.ban(user.id, { reason: `${i.user.tag}: ${reason}` });
      return done(L(lang, 'BANNED', 'تم الحظر'), user);
    }
    if (!m) return deny('Member not found in this server.', 'العضو غير موجود في السيرفر.');
    if (cmd === 'kick') {
      if (!m.kickable) return deny('My role is too low to kick them.', 'رتبتي أقل من أن أطرده.');
      await m.kick(`${i.user.tag}: ${reason}`);
      return done(L(lang, 'KICKED', 'تم الطرد'), user);
    }
    if (cmd === 'timeout') {
      const ms = parseDur(i.options.getString('duration'));
      if (Number.isNaN(ms) || ms > 28 * MS.d) return deny('Invalid duration. Use 10m, 2h, 1d (max 28d) or 0.', 'مدة غير صالحة. استخدم 10m أو 2h أو 1d (حد أقصى 28 يوم) أو 0.');
      if (!m.moderatable) return deny('My role is too low.', 'رتبتي أقل من اللازم.');
      await m.timeout(ms || null, reason);
      return done(ms ? L(lang, 'TIMED OUT', 'مهلة') : L(lang, 'TIMEOUT REMOVED', 'تمت إزالة المهلة'), user, ms ? `\n**${L(lang, 'Until', 'حتى')}:** <t:${Math.floor((Date.now() + ms) / 1000)}:R>` : '');
    }
    if (cmd === 'mute' || cmd === 'unmute') {
      const role = await ensureMuteRole(i.guild);
      if (cmd === 'unmute') { await m.roles.remove(role); delete g.mutes[m.id]; db.save(); return done(L(lang, 'UNMUTED', 'تم فك الكتم'), user); }
      const ms = parseDur(i.options.getString('duration'));
      if (Number.isNaN(ms)) return deny('Invalid duration. Use 10m, 2h, 1d.', 'مدة غير صالحة. استخدم 10m أو 2h أو 1d.');
      await m.roles.add(role, reason);
      if (m.voice.channel) await m.voice.setMute(true, reason).catch(() => {});
      g.mutes[m.id] = ms ? Date.now() + ms : null; db.save();
      return done(L(lang, 'MUTED', 'تم الكتم'), user, ms ? `\n**${L(lang, 'Until', 'حتى')}:** <t:${Math.floor((Date.now() + ms) / 1000)}:R>` : '');
    }
    if (cmd === 'jail') {
      if (!g.jail.role) return deny('Run `/setup jail` first.', 'شغّل `/setup jail` أولاً.');
      if (g.jail.saved[m.id]) return deny('Already jailed.', 'العضو مسجون بالفعل.');
      await jail(i.guild, m, `${i.user.tag}: ${reason}`);
      return done(L(lang, 'JAILED', 'تم السجن'), user, `\n**${L(lang, 'Channel', 'القناة')}:** <#${g.jail.channel}>`);
    }
    if (cmd === 'free') {
      if (!g.jail.role || !m.roles.cache.has(g.jail.role)) return deny('That member isn\'t jailed.', 'هذا العضو ليس في السجن.');
      await m.roles.remove(g.jail.role, `Freed by ${i.user.tag}`); // GuildMemberUpdate restores their roles
      return done(L(lang, 'FREED', 'تم التحرير'), user);
    }
  },
};
