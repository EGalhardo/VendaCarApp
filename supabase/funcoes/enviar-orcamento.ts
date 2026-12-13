// =====================================================================
// Supabase Edge Function - enviar-orcamento (Resend)
// Cola em: Project > Edge Functions > Create function > nome "enviar-orcamento"
// Segredos: RESEND_API_KEY  (obrigatorio)   RESEND_FROM (opcional)
// A chave NUNCA entra no index.html --- o ficheiro e' publico.
//
// Recebe: { email, nome, texto, html, loja, anexos: [{nome, tipo, base64}] }
// Envia:  email com o texto + resumo, e os anexos (PDF do orcamento + fotos).
// =====================================================================
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const TAM_MAX_TOTAL = 38 * 1024 * 1024;   // o limite da Resend e' 40 MB por email
const TAM_MAX_ANEXO = 10 * 1024 * 1024;

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' }
  });

function limparNome(n: string, i: number, tipo: string) {
  var base = String(n || '').replace(/[^\w.\-]+/g, '_').slice(0, 60);
  if (!base) base = 'anexo-' + (i + 1) + (tipo === 'application/pdf' ? '.pdf' : '.jpg');
  return base;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, erro: 'metodo nao permitido' }, 405);

  let d: any;
  try { d = await req.json(); } catch { return json({ ok: false, erro: 'json invalido' }, 400); }

  const email  = String(d.email || '').trim();
  const texto  = String(d.texto || '');
  const nome   = String(d.nome || '').slice(0, 120);
  const loja   = String(d.loja || '').slice(0, 160);
  const html   = String(d.html || '').slice(0, 200000);

  if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(email)) return json({ ok: false, erro: 'email invalido' }, 400);
  if (texto.length < 5 && html.length < 20) return json({ ok: false, erro: 'mensagem vazia' }, 400);

  // ---------- anexos ----------
  const brutos = Array.isArray(d.anexos) ? d.anexos : [];
  const anexos: { filename: string; content: string; content_type?: string }[] = [];
  let total = 0;

  for (let i = 0; i < brutos.length && anexos.length < 10; i++) {
    const a = brutos[i] || {};
    // só PDF e imagens: nada de executáveis
    const tipo = String(a.tipo || 'application/octet-stream');
    const permitido = tipo === 'application/pdf' || /^image\/(jpeg|jpg|png|webp)$/.test(tipo);
    if (!permitido) continue;

    const b64 = String(a.base64 || '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
    if (!b64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) continue;

    const bytes = Math.floor(b64.length * 3 / 4);
    if (bytes > TAM_MAX_ANEXO) {
      return json({ ok: false, erro: 'anexo demasiado grande (max 10 MB)' }, 200);
    }
    total += bytes;
    if (total > TAM_MAX_TOTAL) {
      return json({ ok: false, erro: 'anexos demasiado grandes (max 38 MB no total)' }, 200);
    }
    anexos.push({ filename: limparNome(a.nome, i, tipo), content: b64, content_type: tipo });
  }

  const chave = Deno.env.get('RESEND_API_KEY');
  if (!chave) return json({ ok: false, erro: 'falta o segredo RESEND_API_KEY' }, 500);

  // ---------- texto simples (para quem não abre HTML) ----------
  const simples = texto + '\n\n' +
    (anexos.length ? 'Em anexo: ' + anexos.map((a) => a.filename).join(', ') : '') +
    '\n\n' + (loja ? loja + ' - ' : '') + 'Enviado pelo VendaCar';

  const corpo: any = {
    from: Deno.env.get('RESEND_FROM') || 'VendaCar <onboarding@resend.dev>',
    to: [email],
    subject: 'Or\u00E7amento \u2014 VendaCar' + (loja ? ' \u00B7 ' + loja : '') + (nome ? ' \u00B7 ' + nome : ''),
    text: simples
  };
  if (html) corpo.html = html;
  if (anexos.length) corpo.attachments = anexos;

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + chave, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo)
  });

  const resposta = await r.json().catch(() => ({}));
  if (!r.ok) {
    return json({ ok: false, erro: (resposta && (resposta.message || resposta.name)) || ('HTTP ' + r.status) }, 200);
  }
  return json({ ok: true, id: resposta.id, para: email, nome, anexos: anexos.length,
                bytes: total });
});
