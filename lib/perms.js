const db = require('./db');
const { embed } = require('./theme');
// Only server owner, Administrators, and roles added with /setup staff (co-owners etc.)
function isStaff(member) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  if (member.permissions.has('Administrator')) return true;
  return db.guild(member.guild.id).staffRoles.some((r) => member.roles.cache.has(r));
}
async function modlog(guild, title, desc) {
  const id = db.guild(guild.id).logChannel;
  const ch = id && guild.channels.cache.get(id);
  if (ch) ch.send({ embeds: [embed(title, desc)] }).catch(() => {});
}
module.exports = { isStaff, modlog };
