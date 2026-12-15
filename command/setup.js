const { SlashCommandBuilder, ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const db = require('../lib/db');
const { embed, hud } = require('../lib/theme');

const ch = (s, name, desc, req, types) => s.addChannelOption((o) => { o.setName(name).setDescription(desc).setRequired(req); if (types) o.addChannelTypes(...types); return o; });

const data = [new SlashCommandBuilder().setName('setup').setDescription('Configure the bot (Administrators)')
  .setDefaultMemberPermissions(P.Administrator)
  .addSubcommand((s) => ch(s.setName('counting').setDescription('Set the counting channel'), 'channel', 'Counting channel', true, [ChannelType.GuildText]))
  .addSubcommand((s) => s.setName('jail').setDescription('Create the Jailed role + jail channel and lock the server for it'))
  .addSubcommand((s) => {
    s.setName('tickets').setDescription('Post the ticket panel')
      .addRoleOption((o) => o.setName('support_role').setDescription('Staff role that handles tickets').setRequired(true));
    ch(s, 'panel_channel', 'Where to post the panel', true, [ChannelType.GuildText]);
    ch(s, 'category', 'Category for new tickets (auto-created if empty)', false, [ChannelType.GuildCategory]);
    return ch(s, 'logs', 'Channel for transcripts', false, [ChannelType.GuildText]);
  })
  .addSubcommand((s) => s.setName('staff').setDescription('Add/remove a co-owner/admin role allowed to use mod commands')
    .addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true))
    .addStringOption((o) => o.setName('action').setDescription('add or remove').setRequired(true).addChoices({ name: 'add', value: 'add' }, { name: 'remove', value: 'remove' })))
  .addSubcommand((s) => ch(s.setName('logs').setDescription('Set the moderation log channel'), 'channel', 'Log channel', true, [ChannelType.GuildText]))];

module.exports = {
  data,
  async execute(i) {
    if (!i.memberPermissions.has(P.Administrator)) return i.reply({ content: 'Administrators only.', flags: MessageFlags.Ephemeral });
    const g = db.guild(i.guild.id), sub = i.options.getSubcommand();

    if (sub === 'counting') {
      g.counting.channel = i.options.getChannel('channel').id; g.counting.count = 0; g.counting.last = null; db.save();
      return i.reply({ embeds: [embed('COUNTING ONLINE', `Counting channel set to ${i.options.getChannel('channel')}. Start with **1** / **١**.`)] });
    }
    if (sub === 'logs') {
      g.logChannel = i.options.getChannel('channel').id; db.save();
      return i.reply({ embeds: [embed('LOGS LINKED', `Moderation logs → ${i.options.getChannel('channel')}`)] });
    }
    if (sub === 'staff') {
      const r = i.options.getRole('role'), add = i.options.getString('action') === 'add';
      g.staffRoles = g.staffRoles.filter((x) => x !== r.id); if (add) g.staffRoles.push(r.id); db.save();
      return i.reply({ embeds: [embed('STAFF MATRIX UPDATED', `${r} ${add ? 'can now' : 'can no longer'} use moderation commands.`)] });
    }
    if (sub === 'jail') {
      await i.deferReply();
      const guild = i.guild;
      let role = g.jail.role && guild.roles.cache.get(g.jail.role);
      if (!role) role = await guild.roles.create({ name: 'Jailed', color: 0x0a1a3f, permissions: [], reason: 'Jail setup' });
      let jc = g.jail.channel && guild.channels.cache.get(g.jail.channel);
      const staff = g.staffRoles.filter((r) => guild.roles.cache.has(r)).map((id) => ({ id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] }));
      if (!jc) jc = await guild.channels.create({
        name: '⛓｜jail', type: ChannelType.GuildText, topic: 'Jailed members talk with staff here.',
        permissionOverwrites: [
          { id: guild.id, deny: [P.ViewChannel] },
          { id: role.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
          { id: i.client.user.id, allow: [P.ViewChannel, P.SendMessages] }, ...staff],
      });
      g.jail.role = role.id; g.jail.channel = jc.id; db.save();
      let n = 0;
      for (const c of guild.channels.cache.values()) {
        if (c.isThread() || c.id === jc.id || !c.permissionOverwrites) continue;
        await c.permissionOverwrites.edit(role, { ViewChannel: false, Connect: false, SendMessages: false }).catch(() => {}); n++;
      }
      return i.editReply({ embeds: [embed('JAIL SYSTEM ARMED', hud('◤ CONTAINMENT ACTIVE ◢', 34) + `Role ${role} locked out of **${n}** channels.\nJail channel: ${jc}\n\n**Important:** keep the bot's role *above* the roles it must jail (Server Settings → Roles).`)] });
    }
    if (sub === 'tickets') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const T = g.tickets, panelCh = i.options.getChannel('panel_channel');
      T.supportRole = i.options.getRole('support_role').id;
      let cat = i.options.getChannel('category');
      if (!cat) cat = await i.guild.channels.create({ name: '🎫 TICKETS', type: ChannelType.GuildCategory, permissionOverwrites: [{ id: i.guild.id, deny: [P.ViewChannel] }] });
      T.category = cat.id; T.logs = i.options.getChannel('logs')?.id || g.logChannel; db.save();
      const e = embed('SUPPORT TERMINAL | مركز الدعم',
        hud('◤ OPEN A SECURE CHANNEL ◢', 34) +
        '**EN** — Need help, have a question, or want to report something? Press the button below and a private channel will be opened with our team.\n\n' +
        '**AR** — هل تحتاج مساعدة أو لديك استفسار أو بلاغ؟ اضغط الزر بالأسفل وسيتم فتح قناة خاصة مع فريقنا.');
      await panelCh.send({ embeds: [e], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tk:open').setLabel('Open Ticket | فتح تذكرة').setEmoji('🎫').setStyle(ButtonStyle.Primary))] });
      return i.editReply(`✅ Ticket panel posted in ${panelCh}.`);
    }
  },
};
