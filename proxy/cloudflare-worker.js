// OPTIONALER Proxy für Chess.com (nur nötig, falls die direkte Verbindung irgendwann nicht mehr klappt).
// Einrichtung: siehe README, Abschnitt "Falls Chess.com nicht direkt erreichbar ist".
// Erlaubt nur Anfragen an api.chess.com/pub, nichts anderes.
export default {
  async fetch(request) {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    const target = new URL(request.url).searchParams.get('url') || '';
    if (!target.startsWith('https://api.chess.com/pub/')) return new Response('Nur api.chess.com erlaubt', { status: 400, headers: cors });
    const res = await fetch(target, { headers: { 'User-Agent': 'schach-trainer-proxy', Accept: 'application/json' }, cf: { cacheTtl: 120 } });
    const body = await res.text();
    return new Response(body, { status: res.status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
  },
};
