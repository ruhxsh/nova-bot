# ◤ NOVA — futuristic bilingual (EN/AR) all-in-one Discord bot

Tickets · Counting (١٢٣ + 123) · Moderation + Jail · Music · Games · Pet game · AI friend (answers anything, DMs too)

## Run
```
npm install
cp .env.example .env     # fill in your values
npm start
```
Needs Node 20+. Music needs `yt-dlp` + ffmpeg on the host (the pets, tickets, AI and everything else work without them).

## Folders
- `index.js` — startup, events, AI chat
- `lib/` — shared code (database, AI, counting, theme, pet image renderer `sprite.js`)
- `commands/` — one file per feature (`pet.js`, `tickets.js`, `music.js`, ...)

Your `.env` (secrets) and `data.json` (pets, coins, settings) are NOT part of this package — never overwrite or delete them.
