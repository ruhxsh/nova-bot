# ◤ NOVA — futuristic bilingual (EN/AR) all‑in‑one Discord bot

Tickets · Counting (١٢٣ + 123) · Moderation + Jail · Free music (0–400% volume) · Games · Pets · AI brain (answers anything, DMs too)

## 1. Requirements
- **Node.js 20+** (22 recommended)
- **yt-dlp** installed and in PATH (free music engine): https://github.com/yt-dlp/yt-dlp  (keep it updated: `yt-dlp -U`)
- A free **Gemini API key** (AI brain + Google Search): https://aistudio.google.com/apikey

## 2. Discord setup
1. https://discord.com/developers/applications → New Application → **Bot** → copy the token.
2. Bot tab → enable **Server Members Intent** and **Message Content Intent**.
3. Invite with scopes `bot` + `applications.commands` and permission **Administrator** (simplest).
4. Put the bot's role **above** the roles it must jail / mute / kick.

## 3. Run
```bash
npm install
cp .env.example .env     # fill DISCORD_TOKEN, GEMINI_API_KEY, BOT_NAME(S)
npm start
```
Slash commands register automatically on startup.

## 4. First-time server setup (Administrators)
| Command | What it does |
|---|---|
| `/setup counting #channel` | Counting channel (accepts `1` and `١`) |
| `/setup jail` | Creates **Jailed** role + jail channel, locks every channel/VC for that role |
| `/setup tickets support_role panel_channel [category] [logs]` | Posts the bilingual ticket panel |
| `/setup staff role add` | Give your **co-owner / admin roles** access to mod commands |
| `/setup logs #channel` | Moderation log channel |

Mod commands work for: server owner, members with Administrator, and roles added via `/setup staff`.

## 5. Using it
- **AI:** `Nova what's the latest news about Russia?` / `نوفا كيف الطقس في دبي؟` — or @mention it, or just DM it.
- **Arabic/English:** every command has an Arabic twin: `/help` ↔ `/مساعدة`, `/ban` ↔ `/حظر`, `/play` ↔ `/تشغيل`, `/pet` ↔ `/حيوان`, `/game` ↔ `/لعبة` … The reply language follows the command you used.
- **Jail:** `/jail @user` strips their roles (saved), gives **Jailed**, drops them from VC. `/free @user` — or just remove the Jailed role manually — and all their old roles come back automatically.
- **Music:** `/play`, `/volume 400`, `/playlist create|add|play|show|list|remove|delete`, `/loop`, `/shuffle`, plus control buttons.
- **Games:** `/game hangman | flag | place | logo | mines`
- **Pets:** `/pet` → choose an animal → Feed / Play / Sleep / Cuddle. Hunger, happiness and sleep start at 100% and drain in real time.

## Notes
- Discord can't change a message's background color; the bot uses navy-black embed accents and `ansi` HUD blocks for the sci-fi look.
- Discord has no Arabic locale, hence the separate Arabic command names.
- Music quality is capped by the voice channel bitrate (boost the server for 128–384 kbps). Volume above ~150% can distort.
- Data is stored in `data.json` (back it up). For 24/7 uptime use a VPS + `pm2 start index.js --name nova`.
