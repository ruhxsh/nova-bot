require('dotenv').config();
const fs = require('fs'), path = require('path');
const { Client, GatewayIntentBits: G, Partials, Events, MessageFlags, ActivityType } = require('discord.js');
const db = require('./lib/db');
const ai = require('./lib/ai');
const counting = require('./lib/counting');

const client = new Client({
  intents: [G.Guilds, G.GuildMembers, G.GuildMessages, G.MessageContent, G.GuildVoiceStates, G.DirectMessages],
  partials: [Partials.Channel, Partials.Message],
});

// ---- load commands ----
const cmds = new Map(), mods = [], body = [];
for (const f of fs.readdirSync(path.join(__dirname, 'commands')).filter((f) => f.endsWith('.js'))) {
  const m = require('./commands/' + f);
  mods.push(m);
  for (const b of m.data) { cmds.set(b.name, m); body.push(b.toJSON()); }
}

client.once(Events.ClientReady, async () => {
  await client.application.commands.set(body);
  client.user.setPresence({ status: 'online', activities: [{ name: '◢ /help · /مساعدة ◣', type: ActivityType.Watching }] });
  console.log(`⚡ ${client.user.tag} online | ${body.length} commands registered`);
  setInterval(() => require('./commands/moderation').tickMutes(client).catch(() => {}), 30000);
});

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (i.isChatInputCommand()) await cmds.get(i.commandName)?.execute(i, client);
    else if (i.isButton() || i.isStringSelectMenu() || i.isModalSubmit()) {
      const m = mods.find((m) => m.prefix && i.customId.startsWith(m.prefix));
      if (m) await m.component(i, client);
    }
  } catch (e) {
    console.error(e);
    const p = { content: '⚠️ Error | حدث خطأ', flags: MessageFlags.Ephemeral };
    (i.deferred || i.replied ? i.followUp(p) : i.reply(p)).catch(() => {});
  }
});

// ---- chat: counting + AI brain ----
const NAMES = (process.env.BOT_NAMES || process.env.BOT_NAME || 'nova').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
function promptFrom(msg) {
  const c = msg.content.trim();
  if (!msg.guild) return c; // DMs: always answer, no name needed
  if (msg.mentions.has(client.user, { ignoreEveryone: true, ignoreRoles: true })) return c.replace(/<@!?\d+>/g, '').trim() || '?';
  const low = c.toLowerCase();
  for (const n of NAMES) {
    if (!low.startsWith(n)) continue;
    const rest = c.slice(n.length);
    if (!rest || /^[^\p{L}\p{N}]/u.test(rest)) return rest.replace(/^[\s,،:؛!؟\-]+/, '') || '?';
  }
  return null;
}
client.on(Events.MessageCreate, async (msg) => {
  if (msg.author.bot || !msg.content) return;
  if (msg.guild && (await counting(msg))) return;
  const prompt = promptFrom(msg);
  if (!prompt) return;
  const dm = !msg.guild;
  try {
    await msg.channel.sendTyping();
    const text = prompt === '?' ? 'Say hi and ask how you can help (same language as my message: ' + msg.content + ')' : prompt;
    const out = await ai.ask(`${msg.channelId}:${msg.author.id}`, text, { dm, name: msg.author.displayName });

    if (dm) {
      // text like a person: split into a few short messages with a typing pause
      const parts = out.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1 && parts.length <= 4) {
        for (let n = 0; n < parts.length; n++) {
          if (n > 0) { await msg.channel.sendTyping(); await new Promise((r) => setTimeout(r, Math.min(2500, 600 + parts[n].length * 20))); }
          await msg.channel.send(parts[n].slice(0, 1990));
        }
      } else for (const part of ai.chunk(out)) await msg.channel.send(part);
    } else {
      for (const part of ai.chunk(out)) await msg.reply({ content: part, allowedMentions: { parse: [], repliedUser: false } });
    }
  } catch (e) { console.error(e); }
});

// ---- jail / mute plumbing ----
const mod = require('./commands/moderation');
client.on(Events.GuildMemberUpdate, (o, n) => mod.onMemberUpdate(o, n).catch(() => {}));
client.on(Events.GuildMemberAdd, (m) => mod.onMemberAdd(m).catch(() => {}));
client.on(Events.ChannelCreate, (ch) => {
  if (!ch.guild || ch.isThread?.() || !ch.permissionOverwrites) return;
  const g = db.guild(ch.guild.id);
  if (g.jail.role && ch.id !== g.jail.channel)
    ch.permissionOverwrites.edit(g.jail.role, { ViewChannel: false, Connect: false, SendMessages: false }).catch(() => {});
  if (g.muteRole)
    ch.permissionOverwrites.edit(g.muteRole, { SendMessages: false, AddReactions: false, Speak: false }).catch(() => {});
});

client.login(process.env.DISCORD_TOKEN);
