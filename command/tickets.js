const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ChannelType, PermissionFlagsBits: P, MessageFlags, AttachmentBuilder } = require('discord.js');
const db = require('../lib/db');
const { embed, hud, COLORS } = require('../lib/theme');
const { bi, langOf, L } = require('../lib/i18n');
const { isStaff } = require('../lib/perms');

const TYPES = {
  support: ['🛠️', 'General Support', 'الدعم العام'],
  report: ['🚨', 'Report a Member', 'الإبلاغ عن عضو'],
  partner: ['🤝', 'Partnership', 'الشراكات'],
  other: ['💬', 'Other', 'أخرى'],
};
const PRIO = { low: ['🟢', 'Low', 'منخفضة'], normal: ['🔵', 'Normal', 'عادية'], high: ['🟠', 'High', 'عالية'], urgent: ['🔴', 'Urgent', 'عاجلة'] };
const MAX_OPEN = 3;
const eph = { flags: MessageFlags.Ephemeral };

const data = bi('ticket', 'تذكرة', 'Ticket tools', 'أدوات التذاكر', (b) => b
  .addSubcommand((s) => s.setName('add').setDescription('Add a user | إضافة مستخدم').addUserOption((o) => o.setName('user').setDescription('User | المستخدم').setRequired(true)))
  .addSubcommand((s) => s.setName('remove').setDescription('Remove a user | إزالة مستخدم').addUserOption((o) => o.setName('user').setDescription('User | المستخدم').setRequired(true)))
  .addSubcommand((s) => s.setName('rename').setDescription('Rename the ticket | إعادة تسمية').addStringOption((o) => o.setName('name').setDescription('New name | الاسم الجديد').setRequired(true).setMaxLength(50)))
  .addSubcommand((s) => s.setName('priority').setDescription('Set priority | تحديد الأولوية').addStringOption((o) => o.setName('level').setDescription('Level | المستوى').setRequired(true).addChoices(...Object.entries(PRIO).map(([k, v]) => ({ name: `${v[1]} | ${v[2]}`, value: k })))))
  .addSubcommand((s) => s.setName('close').setDescription('Close this ticket | إغلاق التذكرة'))
  .addSubcommand((s) => s.setName('transcript').setDescription('Get a transcript | سجل المحادثة')));

// ---------- helpers ----------
const pad = (n) => String(n).padStart(4, '0');
const T_ = (guild) => { const T = db.guild(guild.id).tickets; T.open ??= {}; return T; };
const isTicket = (c) => c?.topic?.startsWith('ticket:');
const rec = (ch) => T_(ch.guild).open[ch.id];
const isSupport = (m) => isStaff(m) || m.roles.cache.has(db.guild(m.guild.id).tickets.supportRole);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const file = (html, name) => new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: `${name}.html` });

function panelRow() {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('tk:panel')
    .setPlaceholder('Select a category | اختر القسم')
    .addOptions(Object.entries(TYPES).map(([k, v]) => ({ label: `${v[1]} | ${v[2]}`, value: k, emoji: v[0] }))));
}
const controlRow = () => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('tk:close').setLabel('Close | إغلاق').setEmoji('🔒').setStyle(ButtonStyle.Danger),
  new ButtonBuilder().setCustomId('tk:claim').setLabel('Claim | استلام').setEmoji('🙋').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId('tk:transcript').setLabel('Transcript | السجل').setEmoji('📄').setStyle(ButtonStyle.Secondary));
const closedRow = () => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('tk:reopen').setLabel('Reopen | إعادة فتح').setEmoji('🔓').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId('tk:transcript').setLabel('Transcript | السجل').setEmoji('📄').setStyle(ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId('tk:delete').setLabel('Delete | حذف').setEmoji('⛔').setStyle(ButtonStyle.Danger));

async function transcriptHtml(ch) {
  const all = []; let last;
  for (let n = 0; n < 10; n++) {
    const b = await ch.messages.fetch({ limit: 100, before: last });
    if (!b.size) break; all.push(...b.values()); last = b.last().id;
  }
  all.reverse();
  const rows = all.map((m) => {
    const att = [...m.attachments.values()].map((a) => `<div><a href="${esc(a.url)}">📎 ${esc(a.name)}</a></div>`).join('');
    const emb = m.embeds.map((e) => `<div class="emb"><b>${esc(e.title)}</b><br>${esc(e.description).replace(/\n/g, '<br>')}</div>`).join('');
    return `<div class="m"><img src="${esc(m.author.displayAvatarURL({ size: 64, extension: 'png' }))}"><div><b>${esc(m.author.tag)}</b><span>${new Date(m.createdTimestamp).toUTCString()}</span><div dir="auto">${esc(m.content).replace(/\n/g, '<br>')}</div>${att}${emb}</div></div>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(ch.name)}</title><style>body{background:#050b1e;color:#d6e4ff;font-family:system-ui,sans-serif;padding:24px}h1{color:#00d4ff;letter-spacing:3px}.m{display:flex;gap:12px;margin:14px 0;padding:10px;background:#0a1a3f;border-radius:10px}.m img{width:40px;height:40px;border-radius:50%}.m span{color:#7f9cc9;font-size:12px;margin-left:8px}.emb{border-left:3px solid #00d4ff;padding-left:8px;margin-top:6px;color:#9fb8e6}a{color:#00d4ff}</style></head><body><h1>◈ ${esc(ch.name)}</h1>${rows}</body></html>`;
}
async function archive(ch, r, by, html) {
  if (r.logged) return; r.logged = true; db.save();
  const T = T_(ch.guild), lc = T.logs && ch.guild.channels.cache.get(T.logs);
  lc?.send({
    embeds: [embed('TICKET ARCHIVED | أرشفة تذكرة', `**Ticket:** #${pad(r.num)}\n**Category:** ${TYPES[r.type][1]}\n**Subject:** ${r.subject}\n**Owner:** <@${r.owner}>\n**Claimed by:** ${r.claimedBy ? `<@${r.claimedBy}>` : '—'}\n**Closed by:** ${by}`)],
    files: [file(html, `ticket-${pad(r.num)}`)],
  }).catch(() => {});
}

// ---------- close flow ----------
function askClose(i, lang) {
  return i.reply({
    embeds: [embed(L(lang, 'CLOSE TICKET?', 'إغلاق التذكرة؟'), L(lang, 'Are you sure you want to close this ticket?', 'هل أنت متأكد أنك تريد إغلاق هذه التذكرة؟'), COLORS.bad)],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('tk:closeyes').setLabel('Confirm | تأكيد').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('tk:closeno').setLabel('Cancel | إلغاء').setStyle(ButtonStyle.Secondary))],
  });
}
async function doClose(ch, by, client) {
  const r = rec(ch); r.closed = true; db.save();
  await ch.permissionOverwrites.edit(r.owner, { SendMessages: false }).catch(() => {});
  await ch.setName(`closed-${pad(r.num)}`).catch(() => {});
  await ch.send({ embeds: [embed('TICKET CLOSED | تم الإغلاق', `Closed by ${by}.\nأُغلقت بواسطة ${by}.\n\n🔓 Reopen · 📄 Transcript · ⛔ Delete`, COLORS.bad)], components: [closedRow()] });
  const html = await transcriptHtml(ch).catch(() => '');
  if (html) {
    await archive(ch, r, by, html);
    const owner = await client.users.fetch(r.owner).catch(() => null);
    owner?.send({
      embeds: [embed('HOW WAS YOUR EXPERIENCE? | كيف كانت تجربتك؟', `Your ticket **#${pad(r.num)}** in **${ch.guild.name}** was closed. Rate our support:\nتم إغلاق تذكرتك **#${pad(r.num)}**. قيّم الدعم:`)],
      files: [file(html, `ticket-${pad(r.num)}`)],
      components: [new ActionRowBuilder().addComponents([1, 2, 3, 4, 5].map((n) => new ButtonBuilder().setCustomId(`tk:rate:${ch.guild.id}:${n}:${r.num}`).setLabel(String(n)).setEmoji('⭐').setStyle(ButtonStyle.Secondary)))],
    }).catch(() => {});
  }
}
async function rate(i, p) {
  const [, , gid, n, num] = p, g = i.client.guilds.cache.get(gid), T = db.guild(gid).tickets;
  const lc = T.logs && g?.channels.cache.get(T.logs);
  lc?.send({ embeds: [embed('TICKET FEEDBACK | تقييم', `${i.user} rated ticket **#${num}**: ${'⭐'.repeat(+n)} (${n}/5)`, COLORS.cyan)] }).catch(() => {});
  return i.update({ embeds: [embed('THANK YOU | شكراً لك', `You rated us ${'⭐'.repeat(+n)}\nلقد قيّمتنا ${'⭐'.repeat(+n)}`)], components: [] });
}

// ---------- create ----------
async function create(i, type) {
  await i.deferReply(eph);
  const g = db.guild(i.guild.id), T = T_(i.guild);
  const subject = i.fields.getTextInputValue('subject'), details = i.fields.getTextInputValue('details');
  T.count++;
  const staffRoles = [T.supportRole, ...g.staffRoles].filter((r) => r && i.guild.roles.cache.has(r));
  const ch = await i.guild.channels.create({
    name: `ticket-${pad(T.count)}`, type: ChannelType.GuildText, parent: T.category || undefined, topic: `ticket:${i.user.id}`,
    permissionOverwrites: [
      { id: i.guild.id, deny: [P.ViewChannel] },
      { id: i.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] },
      { id: i.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] },
      ...staffRoles.map((id) => ({ id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageMessages, P.AttachFiles] }))],
  });
  T.open[ch.id] = { owner: i.user.id, type, num: T.count, subject, priority: 'normal', claimedBy: null, closed: false, created: Date.now() };
  db.save();
  const [em, en, ar] = TYPES[type];
  await ch.send({
    content: `${i.user} ${T.supportRole ? `<@&${T.supportRole}>` : ''}`,
    embeds: [embed(`TICKET #${pad(T.count)}`,
      hud('◤ SECURE CHANNEL ESTABLISHED ◢', 34) +
      `**Greetings ${i.user.displayName},**\nThank you for contacting support. A member of our team will be with you shortly.\n\n**مرحباً ${i.user.displayName}،**\nشكراً لتواصلك مع الدعم. سيقوم أحد أعضاء فريقنا بخدمتك قريباً.`)
      .addFields(
        { name: '👤 Opened by | فتحها', value: `${i.user}`, inline: true },
        { name: '📂 Category | القسم', value: `${em} ${en} | ${ar}`, inline: true },
        { name: '🎚️ Priority | الأولوية', value: `${PRIO.normal[0]} ${PRIO.normal[1]}`, inline: true },
        { name: '📝 Subject | الموضوع', value: subject.slice(0, 256) },
        { name: '📄 Details | التفاصيل', value: details.slice(0, 1000) })],
    components: [controlRow()],
  });
  return i.editReply(`✅ ${ch}`);
}

module.exports = {
  data, prefix: 'tk:', panelRow,

  async execute(i) {
    const lang = langOf(i), sub = i.options.getSubcommand(), r = isTicket(i.channel) && rec(i.channel);
    if (!r) return i.reply({ content: L(lang, 'Use this inside a ticket channel.', 'استخدم هذا الأمر داخل قناة تذكرة.'), ...eph });
    const staffOnly = () => !isSupport(i.member) && (i.reply({ content: L(lang, 'Staff only.', 'للإدارة فقط.'), ...eph }), true);
    if (sub === 'close') {
      if (!(isSupport(i.member) || i.user.id === r.owner)) return i.reply({ content: L(lang, 'Only staff or the ticket owner can close it.', 'فقط الإدارة أو صاحب التذكرة يمكنه الإغلاق.'), ...eph });
      if (r.closed) return i.reply({ content: L(lang, 'Already closed.', 'التذكرة مغلقة بالفعل.'), ...eph });
      return askClose(i, lang);
    }
    if (staffOnly()) return;
    if (sub === 'add' || sub === 'remove') {
      const u = i.options.getUser('user');
      if (sub === 'add') await i.channel.permissionOverwrites.edit(u.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
      else await i.channel.permissionOverwrites.delete(u.id);
      return i.reply({ embeds: [embed('TICKET', sub === 'add' ? `✅ ${u} ${L(lang, 'added.', 'تمت إضافته.')}` : `🚫 ${u} ${L(lang, 'removed.', 'تمت إزالته.')}`)] });
    }
    if (sub === 'rename') {
      await i.channel.setName(i.options.getString('name')).catch(() => {});
      return i.reply({ embeds: [embed('TICKET', L(lang, '✏️ Renamed.', '✏️ تمت إعادة التسمية.'))] });
    }
    if (sub === 'priority') {
      const lv = i.options.getString('level'); r.priority = lv; db.save();
      if (!r.closed) i.channel.setName(`${PRIO[lv][0]}-ticket-${pad(r.num)}`).catch(() => {});
      return i.reply({ embeds: [embed('PRIORITY | الأولوية', `${PRIO[lv][0]} **${L(lang, PRIO[lv][1], PRIO[lv][2])}**`, lv === 'urgent' ? COLORS.bad : COLORS.navy)] });
    }
    if (sub === 'transcript') {
      await i.deferReply(eph);
      return i.editReply({ files: [file(await transcriptHtml(i.channel), `ticket-${pad(r.num)}`)] });
    }
  },

  async component(i) {
    const p = i.customId.split(':'), action = p[1];
    if (action === 'rate') return rate(i, p); // DM interaction, no guild

    // panel: category dropdown (or legacy button) -> modal form
    if (action === 'panel' || action === 'open') {
      const type = action === 'open' ? 'support' : i.values[0], T = T_(i.guild);
      const mine = Object.values(T.open).filter((r) => r.owner === i.user.id && !r.closed).length;
      if (mine >= MAX_OPEN) return i.reply({ content: `You already have ${MAX_OPEN} open tickets. | لديك ${MAX_OPEN} تذاكر مفتوحة بالفعل.`, ...eph });
      const [em, en] = TYPES[type];
      const modal = new ModalBuilder().setCustomId(`tk:form:${type}`).setTitle(`${em} ${en}`.slice(0, 45)).addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('subject').setLabel('Subject | الموضوع').setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(true)),
        new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('details').setLabel('Describe your issue | اشرح مشكلتك').setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true)));
      await i.showModal(modal);
      if (action === 'panel') i.message.edit({ components: [panelRow()] }).catch(() => {}); // reset dropdown selection
      return;
    }
    if (action === 'form') return create(i, p[2]);

    const r = isTicket(i.channel) && rec(i.channel);
    if (!r) return i.reply({ content: 'This isn\'t an active ticket. | هذه ليست تذكرة نشطة.', ...eph });
    const needStaff = () => !isSupport(i.member) && (i.reply({ content: 'Staff only | للإدارة فقط', ...eph }), true);

    if (action === 'close') {
      if (!(isSupport(i.member) || i.user.id === r.owner)) return i.reply({ content: 'Only staff or the ticket owner can close it. | فقط الإدارة أو صاحب التذكرة.', ...eph });
      if (r.closed) return i.reply({ content: 'Already closed. | مغلقة بالفعل.', ...eph });
      return askClose(i, 'en');
    }
    if (action === 'closeno') return i.update({ embeds: [embed('CANCELLED | تم الإلغاء', 'Ticket stays open. | التذكرة ما زالت مفتوحة.')], components: [] });
    if (action === 'closeyes') {
      if (!(isSupport(i.member) || i.user.id === r.owner)) return i.reply({ content: 'Not allowed | غير مسموح', ...eph });
      await i.update({ components: [] });
      return doClose(i.channel, i.user, i.client);
    }
    if (action === 'claim') {
      if (needStaff()) return;
      if (r.claimedBy) return i.reply({ content: `Already claimed by <@${r.claimedBy}> | تم استلامها بواسطة <@${r.claimedBy}>`, ...eph });
      r.claimedBy = i.user.id; db.save();
      return i.reply({ embeds: [embed('TICKET CLAIMED | تم الاستلام', `This ticket is now handled by ${i.user}.\nهذه التذكرة يتولاها ${i.user}.`, COLORS.ok)] });
    }
    if (action === 'transcript') {
      if (needStaff()) return;
      await i.deferReply(eph);
      return i.editReply({ files: [file(await transcriptHtml(i.channel), `ticket-${pad(r.num)}`)] });
    }
    if (action === 'reopen') {
      if (needStaff()) return;
      r.closed = false; r.logged = false; db.save();
      await i.channel.permissionOverwrites.edit(r.owner, { SendMessages: true }).catch(() => {});
      i.channel.setName(`ticket-${pad(r.num)}`).catch(() => {});
      return i.reply({ content: `<@${r.owner}>`, embeds: [embed('TICKET REOPENED | أُعيد فتحها', `Reopened by ${i.user}.\nأعاد فتحها ${i.user}.`, COLORS.ok)], components: [controlRow()] });
    }
    if (action === 'delete') {
      if (needStaff()) return;
      await i.reply({ embeds: [embed('DELETING | جارٍ الحذف', 'This channel will be deleted in 5 seconds.\nستُحذف القناة بعد 5 ثوانٍ.', COLORS.bad)] });
      if (!r.logged) await archive(i.channel, r, i.user, await transcriptHtml(i.channel).catch(() => ''));
      delete T_(i.guild).open[i.channel.id]; db.save();
      setTimeout(() => i.channel.delete().catch(() => {}), 5000);
    }
  },
};
