// API de sincronização do Checklist do dia.
// Guarda os dados no Workers KV (binding DADOS) e exige a senha guardada no secret SENHA.
// Os arquivos do app (index.html etc.) são servidos direto pela Cloudflare, antes deste código.

const CHAVE = 'estado';

function mesclar(a, b){
  a = a && typeof a === 'object' ? a : {};
  b = b && typeof b === 'object' ? b : {};
  const out = { dias: {} };
  const da = a.dias || {}, db = b.dias || {};
  for (const k of new Set([...Object.keys(da), ...Object.keys(db)])) {
    const x = da[k], y = db[k];
    if (!x) out.dias[k] = y;
    else if (!y) out.dias[k] = x;
    else out.dias[k] = (y.u || 0) > (x.u || 0) ? y : x;
  }
  const am = a.mu || 0, bm = b.mu || 0;
  const meta = bm > am ? b.meta : (a.meta ?? b.meta);
  if (meta != null) out.meta = meta;
  out.mu = Math.max(am, bm);
  return out;
}

function igual(a, b){
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function json(obj, status = 200){
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

export default {
  async fetch(request, env){
    const url = new URL(request.url);
    if (url.pathname !== '/api/sync') return new Response('Não encontrado', { status: 404 });
    if (request.method !== 'POST') return json({ erro: 'método' }, 405);
    if (!env.SENHA || !env.DADOS) return json({ erro: 'configuracao' }, 500);
    const senha = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!igual(senha, env.SENHA)) return json({ erro: 'senha' }, 401);

    let local;
    try { local = await request.json(); } catch { return json({ erro: 'formato' }, 400); }
    const nuvem = await env.DADOS.get(CHAVE, 'json');
    const junto = mesclar(nuvem, local);
    const texto = JSON.stringify(junto);
    if (texto.length > 20_000_000) return json({ erro: 'tamanho' }, 413);
    if (JSON.stringify(nuvem) !== texto) await env.DADOS.put(CHAVE, texto);
    return json(junto);
  }
};
