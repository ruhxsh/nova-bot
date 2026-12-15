const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits: P, MessageFlags, AttachmentBuilder } = require('discord.js');
const db = require('../lib/db');
const { embed, hud, COLORS } = require('../lib/theme');
const { bi, langOf, L } = require('../lib/i18n');
const { isStaff } = require('../lib/perms');

const data = bi('ticket', 'تذكرة', 'Ticket tools', 'أدوات التذاكر', (b) => b
  .addSubcommand((s) => s.setName('add').setDescription('Add a user | إضافة مستخدم').addUserOption((o) => o.setName('user').setDescription('User | المستخدم').setRequired(true)))
  .addSubcommand((s) => s.setName('remove').setDescription('Remove a user | إزالة مستخدم').addUserOption((o) => o.setName('user').setDescription('User | المستخدم').setRequired(true)))
  .addSubcommand((s) => s.setName('close').setDescription('Close this ticket | إغلاق التذكرة')));

const eph = { flags: MessageFlags.Ephemeral };
const isTicket = (c) => c?.topic?.startsWith('ticket:');
const isSupport = (m) => isStaff(m) || m.roles.cache.has(db.guild(m.guild.id).tickets.supportRole);

async function transcript(ch) {
  let all = [], last;
  for (let n = 0; n < 5; n++) {
    const b = await ch.messages.fetch({ limit: 100, before: last });
    if (!b.size) break; all.push(...b.values()); last = b.last().id;
  }
  return all.reverse().map((m) => `[${new Date(m.createdTimestamp).toISOString()}] ${m.author.tag}: ${m.content}${m.attachments.size ? ' ' + [...m.attachments.values()].map((a) => a.url).join(' ') : ''}`).join('\n');
}

async function closeTicket(i, lang) {
  const ch = i.channel, ownerId = ch.topic.split(':')[1];
  if (!(isSupport(i.member) || i.user.id === ownerId)) return i.reply({ content: L(lang, 'Only staff or the ticket owner can close it.', 'فقط الإدارة أو صاحب التذكرة يمكنه الإغلاق.'), ...eph });
  await i.reply({ embeds: [embed(L(lang, 'TICKET CLOSING', 'جارٍ إغلاق التذكرة'), L(lang, 'Saving transcript… this channel will be deleted in 5 seconds.', 'جارٍ حفظ السجل… ستُحذف القناة بعد 5 ثوانٍ.'), COLORS.bad)] });
  const T = db.guild(i.guild.id).tickets, logCh = T.logs && i.guild.channels.cache.get(T.logs);
  if (logCh) {
    const text = await transcript(ch).catch(() => '');
    logCh.send({
      embeds: [embed('TICKET ARCHIVED', `**Channel:** #${ch.name}\n**Owner:** <@${ownerId}>\n**Closed by:** ${i.user}`)],
      files: [new AttachmentBuilder(Buffer.from(text || 'empty', 'utf8'), { name: `${ch.name}.txt` })],
    }).catch(() => {});
  }
  setTimeout(() => ch.delete().catch(() => {}), 5000);
}

module.exports = {
  data, prefix: 'tk:',
  async execute(i) {
    const lang = langOf(i), sub = i.options.getSubcommand();
    if (!isTicket(i.channel)) return i.reply({ content: L(lang, 'Use this inside a ticket channel.', 'استخدم هذا الأمر داخل قناة تذكرة.'), ...eph });
    if (sub === 'close') return closeTicket(i, lang);
    if (!isSupport(i.member)) return i.reply({ content: L(lang, 'Staff only.', 'للإدارة فقط.'), ...eph });
    const u = i.options.getUser('user');
    if (sub === 'add') await i.channel.permissionOverwrites.edit(u.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
    else await i.channel.permissionOverwrites.delete(u.id);
    return i.reply({ embeds: [embed('TICKET', sub === 'add' ? `✅ ${u} ${L(lang, 'added.', 'تمت إضافته.')}` : `🚫 ${u} ${L(lang, 'removed.', 'تمت إزالته.')}`)] });
  },
  async component(i) {
    const g = db.guild(i.guild.id), T = g.tickets, action = i.customId.split(':')[1];
    if (action === 'open') {
      const existing = i.guild.channels.cache.find((c) => c.topic === `ticket:${i.user.id}`);
      if (existing) return i.reply({ content: `You already have an open ticket: ${existing} | لديك تذكرة مفتوحة بالفعل`, ...eph });
      T.count++; db.save();
      const staffRoles = [T.supportRole, ...g.staffRoles].filter((r) => r && i.guild.roles.cache.has(r));
      const ch = await i.guild.channels.create({
        name: `ticket-${String(T.count).padStart(4, '0')}`, type: ChannelType.GuildText, parent: T.category || undefined, topic: `ticket:${i.user.id}`,
        permissionOverwrites: [
          { id: i.guild.id, deny: [P.ViewChannel] },
          { id: i.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] },
          { id: i.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] },
          ...staffRoles.map((id) => ({ id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageMessages, P.AttachFiles] }))],
      });
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('tk:claim').setLabel('Claim | استلام').setEmoji('🙋').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('tk:close').setLabel('Close | إغلاق').setEmoji('🔒').setStyle(ButtonStyle.Danger));
      await ch.send({
        content: `${i.user} ${T.supportRole ? `<@&${T.supportRole}>` : ''}`,
        embeds: [embed(`TICKET #${String(T.count).padStart(4, '0')}`,
          hud('◤ SECURE CHANNEL ESTABLISHED ◢', 34) +
          `**Greetings ${i.user.displayName},**\nThank you for contacting support. A member of our team will be with you shortly. In the meantime, please describe your request in as much detail as possible.\n\n` +
          `**مرحباً ${i.user.displayName}،**\nشكراً لتواصلك مع الدعم. سيقوم أحد أعضاء فريقنا بخدمتك قريباً. في الأثناء، يرجى شرح طلبك بأكبر قدر من التفاصيل.`)],
        components: [row],
      });
      return i.reply({ content: `✅ ${ch}`, ...eph });
    }
    if (!isTicket(i.channel)) return;
    if (action === 'close') return closeTicket(i, 'en');
    if (action === 'claim') {
      if (!isSupport(i.member)) return i.reply({ content: 'Staff only | للإدارة فقط', ...eph });
      return i.reply({ embeds: [embed('TICKET CLAIMED | تم الاستلام', `This ticket is now handled by ${i.user}.\nهذه التذكرة يتولاها ${i.user}.`, COLORS.ok)] });
    }
  },
};
