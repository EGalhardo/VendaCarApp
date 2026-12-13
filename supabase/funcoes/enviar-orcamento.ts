// =====================================================================
// Supabase Edge Function · enviar-orcamento  (Resend)
// Cola em: Project > Edge Functions > Create function > nome "enviar-orcamento"
// Segredo necessário: RESEND_API_KEY (Project > Edge Functions > Secrets)
// A chave NUNCA entra no index.html — o ficheiro é público.
// =====================================================================
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' }
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, erro: 'metodo nao permitido' }, 405);

  let d: any;
  try { d = await req.json(); } catch { return json({ ok: false, erro: 'json invalido' }, 400); }

  const email = String(d.email || '').trim();
  const texto = String(d.texto || '');
  const nome  = String(d.nome || '').slice(0, 120);
  const loja  = String(d.loja || '').slice(0, 160);

  if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(email)) return json({ ok: false, erro: 'email invalido' }, 400);
  if (texto.length < 5) return json({ ok: false, erro: 'mensagem vazia' }, 400);

  const chave = Deno.env.get('RESEND_API_KEY');
  if (!chave) return json({ ok: false, erro: 'falta o segredo RESEND_API_KEY' }, 500);

  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1e2724">' +
    texto.split('\n').map((l: string) => l.trim() ? '<p style="margin:0 0 10px">' + l
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>' : '<br>').join('') +
    '<p style="margin:24px 0 0;font-size:11px;color:#6b7b74">' +
    (loja ? loja + ' · ' : '') + 'Enviado pelo VendaCar</p></div>';

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + chave, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('RESEND_FROM') || 'VendaCar <onboarding@resend.dev>',
      to: [email],
      subject: 'Or\u00E7amento \u2014 VendaCar' + (loja ? ' \u00B7 ' + loja : ''),
      html,
      text: texto
    })
  });

  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) {
    return json({ ok: false, erro: (corpo && (corpo.message || corpo.name)) || ('HTTP ' + r.status) }, 200);
  }
  return json({ ok: true, id: corpo.id, para: email, nome });
});
