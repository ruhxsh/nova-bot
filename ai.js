const histories = new Map();
const NAME = () => process.env.BOT_NAME || 'Nova';
const SYS = () => `You are ${NAME()}, a brilliant futuristic AI assistant living inside Discord, like a personal Google + expert tutor + supportive friend in one.
- Answer ANY topic helpfully, accurately and quickly. Use Google Search for news, weather, prices, sports and anything recent, and state the date/source when relevant.
- Reply in the same language the user writes in (Arabic or English; match dialect/tone). Be concise, use Discord markdown, no walls of text.
- In private chats act as a caring advisor: give practical tips and possible solutions. For serious distress or danger, be kind and encourage reaching out to trusted people or professionals.
- Today's date: ${new Date().toUTCString()}.`;

async function ask(key, text) {
  if (!process.env.GEMINI_API_KEY) return '⚠️ AI brain not configured. Add GEMINI_API_KEY to .env | الذكاء الاصطناعي غير مفعل.';
  const h = histories.get(key) || [];
  h.push({ role: 'user', parts: [{ text }] });
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYS() }] },
      contents: h.slice(-16),
      tools: [{ google_search: {} }],
    }),
  });
  const json = await res.json();
  if (!res.ok) { h.pop(); console.error('Gemini', json); return '⚠️ My neural link hiccuped, try again | حدث خطأ، حاول مرة أخرى.'; }
  const out = (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
    || '…';
  h.push({ role: 'model', parts: [{ text: out }] });
  histories.set(key, h.slice(-16));
  return out;
}
const chunk = (s, n = 1900) => { const r = []; while (s.length > n) { let c = s.lastIndexOf('\n', n); if (c < 800) c = n; r.push(s.slice(0, c)); s = s.slice(c); } r.push(s); return r; };
module.exports = { ask, chunk };
