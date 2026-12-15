const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus, entersState, StreamType, NoSubscriberBehavior } = require('@discordjs/voice');
const { spawn, execFile } = require('child_process');
process.env.FFMPEG_PATH ||= require('ffmpeg-static') || '';
const db = require('../lib/db');
const { embed, bar, COLORS } = require('../lib/theme');
const { bi, langOf, L } = require('../lib/i18n');

const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';
const queues = new Map();
const eph = { flags: MessageFlags.Ephemeral };

// ---------- command definitions (English + Arabic twins) ----------
const Q = (o, req = true) => o.setName('query').setDescription('Song name or YouTube link | اسم الأغنية أو رابط').setRequired(req);
const PN = (o) => o.setName('name').setDescription('Playlist name | اسم القائمة').setRequired(true).setMaxLength(30);
const defs = [
  ['play', 'تشغيل', 'Play a song or playlist link', 'تشغيل أغنية أو رابط قائمة', (b) => b.addStringOption((o) => Q(o)).addBooleanOption((o) => o.setName('next').setDescription('Play next | شغلها التالية'))],
  ['pause', 'ايقاف_مؤقت', 'Pause the music', 'إيقاف مؤقت'],
  ['resume', 'استئناف', 'Resume the music', 'استئناف'],
  ['skip', 'تخطي', 'Skip the current song', 'تخطي الأغنية'],
  ['stop', 'ايقاف', 'Stop and leave', 'إيقاف ومغادرة'],
  ['queue', 'قائمة', 'Show the queue', 'عرض قائمة الانتظار'],
  ['nowplaying', 'الان', 'Show current song', 'الأغنية الحالية'],
  ['shuffle', 'خلط', 'Shuffle the queue', 'خلط القائمة'],
  ['volume', 'صوت', 'Set volume 0-400%', 'ضبط الصوت 0-400%', (b) => b.addIntegerOption((o) => o.setName('level').setDescription('0 - 400 | المستوى').setMinValue(0).setMaxValue(400).setRequired(true))],
  ['loop', 'تكرار', 'Loop mode', 'وضع التكرار', (b) => b.addStringOption((o) => o.setName('mode').setDescription('off / song / queue').setRequired(true).addChoices({ name: 'off | إيقاف', value: 'off' }, { name: 'song | أغنية', value: 'song' }, { name: 'queue | القائمة', value: 'queue' }))],
  ['playlist', 'قوائمي', 'Your personal playlists', 'قوائم التشغيل الخاصة بك', (b) => b
    .addSubcommand((s) => s.setName('create').setDescription('Create | إنشاء').addStringOption(PN))
    .addSubcommand((s) => s.setName('add').setDescription('Add a song (empty = current song) | إضافة').addStringOption(PN).addStringOption((o) => Q(o, false)))
    .addSubcommand((s) => s.setName('remove').setDescription('Remove a song by number | حذف أغنية').addStringOption(PN).addIntegerOption((o) => o.setName('number').setDescription('Song # | الرقم').setMinValue(1).setRequired(true)))
    .addSubcommand((s) => s.setName('show').setDescription('Show songs | عرض').addStringOption(PN))
    .addSubcommand((s) => s.setName('list').setDescription('List your playlists | قوائمي'))
    .addSubcommand((s) => s.setName('play').setDescription('Queue a playlist | تشغيل قائمة').addStringOption(PN).addBooleanOption((o) => o.setName('shuffle').setDescription('Shuffle | خلط')))
    .addSubcommand((s) => s.setName('delete').setDescription('Delete a playlist | حذف قائمة').addStringOption(PN))],
];
const data = [], AR = {};
for (const [en, ar, dE, dA, cfg = (b) => b] of defs) { data.push(...bi(en, ar, dE, dA, cfg)); AR[ar] = en; }

// ---------- yt-dlp helpers (free, no API keys) ----------
function ytInfo(query, max = 100) {
  const isUrl = /^https?:\/\//i.test(query), isPl = /[?&]list=|\/playlist\?/.test(query);
  const args = ['--no-warnings', '--dump-json', '--flat-playlist', '--playlist-end', String(max), ...(isUrl && !/\/playlist\?/.test(query) ? ['--no-playlist'] : []), isUrl ? query : `ytsearch1:${query}`];
  return new Promise((res, rej) => execFile(YTDLP, args, { maxBuffer: 1 << 28, timeout: 60000 }, (e, out) => {
    if (e) return rej(e);
    res(out.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((v) => ({
      title: v.title || 'Unknown', url: v.webpage_url || (v.url?.startsWith('http') ? v.url : `https://www.youtube.com/watch?v=${v.id}`),
      duration: v.duration || 0, thumb: v.thumbnails?.[v.thumbnails.length - 1]?.url || v.thumbnail || null,
    })));
  }));
}
const fmt = (s) => { if (!s) return 'LIVE'; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

// ---------- player core ----------
async function ensureQueue(i, lang) {
  const vc = i.member.voice.channel;
  if (!vc) { await (i.deferred ? i.editReply : i.reply).call(i, { content: L(lang, '🎧 Join a voice channel first.', '🎧 ادخل روم صوتي أولاً.'), ...(i.deferred ? {} : eph) }); return null; }
  let q = queues.get(i.guild.id);
  if (q) {
    if (q.conn.joinConfig.channelId !== vc.id) { await i.editReply(L(lang, '🎧 I\'m already playing in another voice channel.', '🎧 أنا أشغّل في روم صوتي آخر.')); return null; }
    return q;
  }
  const conn = joinVoiceChannel({ channelId: vc.id, guildId: i.guild.id, adapterCreator: i.guild.voiceAdapterCreator, selfDeaf: true });
  try { await entersState(conn, VoiceConnectionStatus.Ready, 20000); } catch { conn.destroy(); await i.editReply('❌ Could not join the voice channel (check my permissions).'); return null; }
  const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
  conn.subscribe(player);
  q = { conn, player, songs: [], current: null, volume: 1, loop: 'off', text: i.channel, gid: i.guild.id, lang, dead: false };
  player.on(AudioPlayerStatus.Idle, () => { if (!q.dead) advance(q); });
  player.on('error', (e) => { console.error('player', e.message); if (!q.dead) advance(q); });
  conn.on(VoiceConnectionStatus.Disconnected, async () => {
    try { await Promise.race([entersState(conn, VoiceConnectionStatus.Signalling, 5000), entersState(conn, VoiceConnectionStatus.Connecting, 5000)]); }
    catch { destroy(q); }
  });
  queues.set(i.guild.id, q);
  return q;
}
function destroy(q) {
  if (q.dead) return; q.dead = true; clearTimeout(q.idle);
  q.proc?.kill(); q.player.stop(true); try { q.conn.destroy(); } catch {}
  queues.delete(q.gid);
}
function advance(q) {
  if (q.dead) return;
  q.proc?.kill();
  const prev = q.current; q.current = null;
  if (prev) { if (q.loop === 'song' && !q.skipping) q.songs.unshift(prev); else if (q.loop === 'queue') q.songs.push(prev); }
  q.skipping = false;
  const s = q.songs.shift();
  if (!s) { q.idle = setTimeout(() => destroy(q), 120000); return; }
  clearTimeout(q.idle);
  start(q, s);
}
function start(q, song) {
  q.current = song;
  const p = spawn(YTDLP, ['-f', 'bestaudio/best', '-o', '-', '-q', '--no-warnings', '--no-playlist', song.url], { stdio: ['ignore', 'pipe', 'ignore'] });
  p.on('error', () => { q.text.send('❌ yt-dlp is not installed / not in PATH.').catch(() => {}); destroy(q); });
  q.proc = p;
  const res = createAudioResource(p.stdout, { inputType: StreamType.Arbitrary, inlineVolume: true });
  res.volume.setVolume(q.volume);
  q.resource = res;
  q.player.play(res);
  q.text.send({ embeds: [npEmbed(q)], components: [controls(q)] }).catch(() => {});
}
const npEmbed = (q) => {
  const s = q.current, lang = q.lang;
  const e = embed(L(lang, 'NOW PLAYING', 'يتم التشغيل الآن'), `### [${s.title}](${s.url})\n\`${fmt(s.duration)}\` • 🔊 **${Math.round(q.volume * 100)}%** • 🔁 **${q.loop}** • ${L(lang, 'Queue', 'الانتظار')}: **${q.songs.length}**`, COLORS.cyan);
  if (s.thumb) e.setThumbnail(s.thumb);
  if (s.by) e.setFooter({ text: `${L(lang, 'Requested by', 'بطلب من')} ${s.by}` });
  return e;
};
const controls = () => new ActionRowBuilder().addComponents(
  ...[['pause', '⏯️'], ['skip', '⏭️'], ['stop', '⏹️'], ['vdown', '🔉'], ['vup', '🔊'], ['loop', '🔁']].map(([id, em]) => new ButtonBuilder().setCustomId(`mu:${id}`).setEmoji(em).setStyle(id === 'stop' ? ButtonStyle.Danger : ButtonStyle.Secondary)));
const setVol = (q, pct) => { q.volume = Math.max(0, Math.min(400, pct)) / 100; q.resource?.volume?.setVolume(q.volume); };
const volLine = (q, lang) => `🔊 ${L(lang, 'Volume', 'الصوت')}: \`${bar(q.volume * 25)}\` **${Math.round(q.volume * 100)}%**${q.volume > 1.5 ? L(lang, '\n⚠️ Above ~150% may distort.', '\n⚠️ فوق ~150% قد يحدث تشويش.') : ''}`;

async function enqueue(i, lang, songs, next) {
  const q = await ensureQueue(i, lang); if (!q) return null;
  q.text = i.channel;
  if (next) q.songs.unshift(...songs); else q.songs.push(...songs);
  if (!q.current && q.player.state.status === AudioPlayerStatus.Idle) advance(q);
  return q;
}

module.exports = {
  data, prefix: 'mu:',
  async execute(i) {
    const lang = langOf(i), cmd = AR[i.commandName] || i.commandName;
    const q = queues.get(i.guild.id);
    const need = () => i.reply({ content: L(lang, 'Nothing is playing.', 'لا يوجد شيء قيد التشغيل.'), ...eph });
    const guard = () => { if (i.member.voice.channelId !== q.conn.joinConfig.channelId) { i.reply({ content: L(lang, 'Join my voice channel first.', 'ادخل روم الصوت الخاص بي أولاً.'), ...eph }); return false; } return true; };

    if (cmd === 'play') {
      await i.deferReply();
      let songs;
      try { songs = await ytInfo(i.options.getString('query')); } catch (e) { console.error(e.message); return i.editReply(L(lang, '❌ Search failed (is yt-dlp installed & up to date?).', '❌ فشل البحث (هل yt-dlp مثبت ومحدّث؟).')); }
      if (!songs.length) return i.editReply(L(lang, '❌ Nothing found.', '❌ لم أجد شيئاً.'));
      songs.forEach((s) => (s.by = i.user.tag));
      const queue = await enqueue(i, lang, songs, i.options.getBoolean('next')); if (!queue) return;
      return i.editReply({ embeds: [embed(L(lang, 'QUEUED', 'تمت الإضافة'), songs.length > 1 ? L(lang, `Added **${songs.length}** tracks.`, `تمت إضافة **${songs.length}** أغنية.`) : `[${songs[0].title}](${songs[0].url}) • \`${fmt(songs[0].duration)}\``)] });
    }
    if (cmd === 'playlist') return playlistCmd(i, lang);
    if (!q) return need();
    if (!guard()) return;

    if (cmd === 'pause') { q.player.pause(); return i.reply(L(lang, '⏸️ Paused.', '⏸️ تم الإيقاف المؤقت.')); }
    if (cmd === 'resume') { q.player.unpause(); return i.reply(L(lang, '▶️ Resumed.', '▶️ تم الاستئناف.')); }
    if (cmd === 'skip') { q.skipping = true; q.player.stop(); return i.reply(L(lang, '⏭️ Skipped.', '⏭️ تم التخطي.')); }
    if (cmd === 'stop') { destroy(q); return i.reply(L(lang, '⏹️ Disconnected.', '⏹️ تم الإيقاف والمغادرة.')); }
    if (cmd === 'shuffle') { for (let n = q.songs.length - 1; n > 0; n--) { const j = Math.floor(Math.random() * (n + 1)); [q.songs[n], q.songs[j]] = [q.songs[j], q.songs[n]]; } return i.reply(L(lang, '🔀 Shuffled.', '🔀 تم الخلط.')); }
    if (cmd === 'loop') { q.loop = i.options.getString('mode'); return i.reply(`🔁 **${q.loop}**`); }
    if (cmd === 'volume') { setVol(q, i.options.getInteger('level')); return i.reply(volLine(q, lang)); }
    if (cmd === 'nowplaying') return i.reply(q.current ? { embeds: [npEmbed(q)], components: [controls(q)] } : need());
    if (cmd === 'queue') {
      const list = q.songs.slice(0, 15).map((s, n) => `**${n + 1}.** ${s.title} \`${fmt(s.duration)}\``).join('\n') || L(lang, '*empty*', '*فارغة*');
      return i.reply({ embeds: [embed(L(lang, 'QUEUE', 'قائمة الانتظار'), `**${L(lang, 'Now', 'الآن')}:** ${q.current?.title || '—'}\n\n${list}${q.songs.length > 15 ? `\n… +${q.songs.length - 15}` : ''}`)] });
    }
  },

  async component(i) {
    const q = queues.get(i.guild.id), act = i.customId.split(':')[1];
    if (!q) return i.reply({ content: 'Nothing playing.', ...eph });
    if (i.member.voice.channelId !== q.conn.joinConfig.channelId) return i.reply({ content: L(q.lang, 'Join my voice channel first.', 'ادخل روم الصوت الخاص بي أولاً.'), ...eph });
    if (act === 'pause') { q.player.state.status === AudioPlayerStatus.Paused ? q.player.unpause() : q.player.pause(); return i.reply({ content: '⏯️', ...eph }); }
    if (act === 'skip') { q.skipping = true; q.player.stop(); return i.reply({ content: '⏭️', ...eph }); }
    if (act === 'stop') { destroy(q); return i.reply({ content: '⏹️' }); }
    if (act === 'vup' || act === 'vdown') { setVol(q, Math.round(q.volume * 100) + (act === 'vup' ? 25 : -25)); return i.reply({ content: volLine(q, q.lang), ...eph }); }
    if (act === 'loop') { q.loop = { off: 'song', song: 'queue', queue: 'off' }[q.loop]; return i.reply({ content: `🔁 **${q.loop}**`, ...eph }); }
  },
};

// ---------- playlists ----------
async function playlistCmd(i, lang) {
  const sub = i.options.getSubcommand(), pls = db.user(i.user.id).playlists, name = i.options.getString('name');
  const msg = (t) => i.reply({ embeds: [embed(L(lang, 'PLAYLIST', 'قائمة التشغيل'), t)] });
  if (sub === 'list') return msg(Object.entries(pls).map(([n, s]) => `📀 **${n}** — ${s.length}`).join('\n') || L(lang, 'No playlists yet. Create one with `/playlist create`.', 'لا توجد قوائم. أنشئ واحدة بـ `/playlist create`.'));
  if (sub === 'create') {
    if (pls[name]) return msg(L(lang, 'Already exists.', 'موجودة بالفعل.'));
    if (Object.keys(pls).length >= 25) return msg(L(lang, 'Max 25 playlists.', 'الحد الأقصى 25 قائمة.'));
    pls[name] = []; db.save(); return msg(L(lang, `✅ Created **${name}**.`, `✅ تم إنشاء **${name}**.`));
  }
  if (!pls[name]) return i.reply({ content: L(lang, 'Playlist not found.', 'القائمة غير موجودة.'), ...eph });
  if (sub === 'delete') { delete pls[name]; db.save(); return msg(L(lang, `🗑️ Deleted **${name}**.`, `🗑️ تم حذف **${name}**.`)); }
  if (sub === 'show') return msg(pls[name].slice(0, 25).map((s, n) => `**${n + 1}.** ${s.title}`).join('\n') || L(lang, '*empty*', '*فارغة*'));
  if (sub === 'remove') {
    const n = i.options.getInteger('number') - 1; const [r] = pls[name].splice(n, 1); db.save();
    return msg(r ? L(lang, `Removed **${r.title}**.`, `تم حذف **${r.title}**.`) : L(lang, 'Invalid number.', 'رقم غير صالح.'));
  }
  if (sub === 'add') {
    await i.deferReply();
    const query = i.options.getString('query'); let songs;
    if (!query) { const q = queues.get(i.guild.id); if (!q?.current) return i.editReply(L(lang, 'Give a song or play one first.', 'اكتب أغنية أو شغّل واحدة أولاً.')); songs = [q.current]; }
    else { try { songs = await ytInfo(query, 100); } catch { return i.editReply('❌ Search failed.'); } }
    pls[name].push(...songs.map(({ title, url, duration, thumb }) => ({ title, url, duration, thumb })));
    pls[name] = pls[name].slice(0, 200); db.save();
    return i.editReply({ embeds: [embed(L(lang, 'PLAYLIST', 'قائمة التشغيل'), L(lang, `✅ Added **${songs.length}** to **${name}** (${pls[name].length} total).`, `✅ تمت إضافة **${songs.length}** إلى **${name}** (الإجمالي ${pls[name].length}).`))] });
  }
  if (sub === 'play') {
    if (!pls[name].length) return i.reply({ content: L(lang, 'That playlist is empty.', 'القائمة فارغة.'), ...eph });
    await i.deferReply();
    let songs = pls[name].map((s) => ({ ...s, by: i.user.tag }));
    if (i.options.getBoolean('shuffle')) songs.sort(() => Math.random() - 0.5);
    const q = await enqueue(i, lang, songs, false); if (!q) return;
    return i.editReply({ embeds: [embed(L(lang, 'PLAYLIST QUEUED', 'تمت إضافة القائمة'), L(lang, `📀 **${name}** — ${songs.length} tracks`, `📀 **${name}** — ${songs.length} أغنية`), COLORS.cyan)] });
  }
}
