const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '..', 'data.json');
let data = {};
try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
let t;
function save() { clearTimeout(t); t = setTimeout(() => fs.writeFile(FILE, JSON.stringify(data), () => {}), 400); }
function guild(id) {
  data.guilds ??= {};
  const g = (data.guilds[id] ??= {});
  g.staffRoles ??= []; g.muteRole ??= null; g.logChannel ??= null; g.mutes ??= {};
  g.counting ??= { channel: null, count: 0, last: null, highscore: 0 };
  g.tickets ??= { category: null, logs: null, count: 0, supportRole: null };
  g.jail ??= { role: null, channel: null, saved: {} };
  return g;
}
function user(id) {
  data.users ??= {};
  const u = (data.users[id] ??= {});
  u.pet ??= null; u.playlists ??= {};
  return u;
}
module.exports = { guild, user, save };
