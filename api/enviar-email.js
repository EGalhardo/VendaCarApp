/* =====================================================================
   VendaCar - envio do orcamento por email (Gmail SMTP)
   Funcao serverless da Vercel: /api/enviar-email
   Variaveis de ambiente necessarias (Vercel > Settings > Environment):
     GMAIL_USER         -> o endereco Gmail que envia
     GMAIL_APP_PASSWORD -> a palavra-passe de aplicacao de 16 caracteres
     EMAIL_FROM_NAME    -> (opcional) nome que aparece na caixa de entrada
   As credenciais NUNCA entram no index.html.
   ===================================================================== */
const nodemailer = require('nodemailer');

const LIMITE_TOTAL = 3.5 * 1024 * 1024;   /* a Vercel corta pedidos acima de 4,5 MB */
const LIMITE_ANEXO = 8 * 1024 * 1024;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function json(res, status, corpo) {
  res.statusCode = status;
  Object.keys(CORS).forEach(function (k) { res.setHeader(k, CORS[k]); });
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(corpo));
}

function nomeSeguro(n, i, tipo) {
  let base = String(n || '').replace(/[^\w.\-]+/g, '_').slice(0, 60);
  if (!base) base = 'anexo-' + (i + 1) + (tipo === 'application/pdf' ? '.pdf' : '.jpg');
  return base;
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') { Object.keys(CORS).forEach(k => res.setHeader(k, CORS[k])); res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') return json(res, 405, { ok: false, erro: 'metodo nao permitido' });

  let d = req.body;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { return json(res, 400, { ok: false, erro: 'json invalido' }); } }
  if (!d || typeof d !== 'object') return json(res, 400, { ok: false, erro: 'pedido vazio' });

  const email = String(d.email || '').trim();
  const texto = String(d.texto || '');
  const html = String(d.html || '').slice(0, 200000);
  const nome = String(d.nome || '').slice(0, 120);
  const loja = String(d.loja || '').slice(0, 160);

  if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(email)) return json(res, 400, { ok: false, erro: 'email invalido' });
  if (texto.length < 5 && html.length < 20) return json(res, 400, { ok: false, erro: 'mensagem vazia' });

  const utilizador = process.env.GMAIL_USER;
  const senha = process.env.GMAIL_APP_PASSWORD;
  if (!utilizador || !senha) return json(res, 500, { ok: false, erro: 'faltam as credenciais GMAIL_USER / GMAIL_APP_PASSWORD na Vercel' });

  /* ---------- anexos: so PDF e imagens ---------- */
  const brutos = Array.isArray(d.anexos) ? d.anexos : [];
  const anexos = [];
  let total = 0;
  for (let i = 0; i < brutos.length && anexos.length < 10; i++) {
    const a = brutos[i] || {};
    const tipo = String(a.tipo || '');
    const permitido = tipo === 'application/pdf' || /^image\/(jpeg|jpg|png|webp)$/.test(tipo);
    if (!permitido) continue;
    const b64 = String(a.base64 || '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
    if (!b64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) continue;
    const bytes = Math.floor(b64.length * 3 / 4);
    if (bytes > LIMITE_ANEXO) return json(res, 200, { ok: false, erro: 'anexo demasiado grande' });
    total += bytes;
    if (total > LIMITE_TOTAL) return json(res, 200, { ok: false, erro: 'anexos demasiado grandes para este servidor (max 3,5 MB)' });
    anexos.push({ filename: nomeSeguro(a.nome, i, tipo), content: b64, encoding: 'base64', contentType: tipo });
  }

  const transporte = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: utilizador, pass: senha }
  });

  const remetente = (process.env.EMAIL_FROM_NAME || 'VendaCar') + ' <' + utilizador + '>';
  try {
    const info = await transporte.sendMail({
      from: remetente,
      to: email,
      replyTo: utilizador,
      subject: 'Or\u00E7amento \u2014 ' + (process.env.EMAIL_FROM_NAME || 'VendaCar') +
               (loja ? ' \u00B7 ' + loja : '') + (nome ? ' \u00B7 ' + nome : ''),
      text: texto + (anexos.length ? '\n\nEm anexo: ' + anexos.map(a => a.filename).join(', ') : ''),
      html: html || undefined,
      attachments: anexos
    });
    return json(res, 200, { ok: true, id: info.messageId, para: email, nome,
                            anexos: anexos.length, bytes: total });
  } catch (e) {
    const msg = String(e && (e.response || e.message) || e).slice(0, 300);
    return json(res, 200, { ok: false, erro: msg });
  }
};
