/* =====================================================================
   VendaCar - envio do orcamento por email
   Funcao serverless da Vercel: /api/enviar-email

   Escolhe sozinha o transporte conforme as variaveis de ambiente:
     1) BREVO_SMTP_KEY  -> Brevo por SMTP (chave xsmtpsib-..., a mais facil de obter)
     2) BREVO_API_KEY   -> Brevo por HTTPS (chave xkeysib-...)
     3) GMAIL_USER + GMAIL_APP_PASSWORD -> Gmail SMTP
   Variaveis opcionais:
     EMAIL_FROM        -> endereco remetente (Brevo: tem de ser um remetente verificado)
     EMAIL_FROM_NAME   -> nome que aparece na caixa de entrada (ex.: VendaCar)
   As credenciais NUNCA entram no index.html.
   ===================================================================== */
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

/* ---------- Brevo (HTTPS): a forma mais simples e sem dominio ---------- */
async function porBrevo(pedido, anexos) {
  const nome = process.env.EMAIL_FROM_NAME || 'VendaCar';
  const de = process.env.EMAIL_FROM || process.env.BREVO_SENDER || '';
  if (!de) throw new Error('falta EMAIL_FROM (endereco remetente verificado na Brevo)');

  const corpo = {
    sender: { name: nome, email: de },
    to: [{ email: pedido.email, name: pedido.nome || undefined }],
    replyTo: { email: pedido.resposta || de, name: nome },
    subject: pedido.assunto,
    textContent: pedido.texto,
    attachment: anexos.map(function (a) {
      return { name: a.filename, content: a.content };
    })
  };
  if (pedido.html) corpo.htmlContent = pedido.html;

  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify(corpo)
  });
  const resposta = await r.json().catch(function () { return {}; });
  if (!r.ok) throw new Error((resposta && (resposta.message || resposta.code)) || ('Brevo HTTP ' + r.status));
  return { id: resposta.messageId || resposta.messageIds || null, via: 'brevo' };
}

/* ---------- Brevo por SMTP (chave xsmtpsib-) ---------- */
async function porBrevoSmtp(pedido, anexos) {
  const nodemailer = require('nodemailer');
  const nome = process.env.EMAIL_FROM_NAME || 'VendaCar';
  const de = process.env.EMAIL_FROM || '';
  if (!de) throw new Error('falta EMAIL_FROM (endereco remetente verificado na Brevo)');
  const utilizador = process.env.BREVO_SMTP_USER || de;

  const transporte = nodemailer.createTransport({
    host: process.env.BREVO_SMTP_HOST || 'smtp-relay.brevo.com',
    port: Number(process.env.BREVO_SMTP_PORT || 587),
    secure: Number(process.env.BREVO_SMTP_PORT) === 465,
    requireTLS: true,
    auth: { user: utilizador, pass: process.env.BREVO_SMTP_KEY }
  });

  const info = await transporte.sendMail({
    from: nome + ' <' + de + '>',
    to: pedido.email,
    replyTo: pedido.resposta || de,
    subject: pedido.assunto,
    text: pedido.texto,
    html: pedido.html || undefined,
    attachments: anexos.map(function (a) {
      return { filename: a.filename, content: a.content, encoding: 'base64', contentType: a.contentType };
    })
  });
  return { id: info.messageId, via: 'brevo-smtp' };
}

/* ---------- Gmail SMTP ---------- */
async function porGmail(pedido, anexos) {
  const nodemailer = require('nodemailer');
  const utilizador = process.env.GMAIL_USER;
  const senha = process.env.GMAIL_APP_PASSWORD;
  const nome = process.env.EMAIL_FROM_NAME || 'VendaCar';
  const transporte = nodemailer.createTransport({ service: 'gmail', auth: { user: utilizador, pass: senha } });
  const info = await transporte.sendMail({
    from: nome + ' <' + utilizador + '>',
    to: pedido.email,
    replyTo: pedido.resposta || utilizador,
    subject: pedido.assunto,
    text: pedido.texto + (anexos.length ? '\n\nEm anexo: ' + anexos.map(a => a.filename).join(', ') : ''),
    html: pedido.html || undefined,
    attachments: anexos.map(function (a) {
      return { filename: a.filename, content: a.content, encoding: 'base64', contentType: a.contentType };
    })
  });
  return { id: info.messageId, via: 'gmail' };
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
  const lojaEmail = String(d.lojaEmail || '').slice(0, 140);   /* R122: resposta do cliente */
  const lojaZap = String(d.lojaZap || '').slice(0, 20);

  if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(email)) return json(res, 400, { ok: false, erro: 'email invalido' });
  if (texto.length < 5 && html.length < 20) return json(res, 400, { ok: false, erro: 'mensagem vazia' });

  const temBrevoSmtp = !!process.env.BREVO_SMTP_KEY;
  const temBrevoApi = !!process.env.BREVO_API_KEY;
  const temGmail = !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
  if (!temBrevoSmtp && !temBrevoApi && !temGmail) {
    return json(res, 500, { ok: false,
      erro: 'faltam credenciais: BREVO_SMTP_KEY (ou BREVO_API_KEY), ou GMAIL_USER + GMAIL_APP_PASSWORD' });
  }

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
    anexos.push({ filename: nomeSeguro(a.nome, i, tipo), content: b64, contentType: tipo });
  }

  const resposta = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(lojaEmail) ? lojaEmail : '';
  const rodapeLoja = [loja, lojaZap ? '+244 ' + lojaZap : '', resposta ? 'Responda para: ' + resposta : '']
    .filter(Boolean).join(' \u00B7 ');
  const pedido = {
    email: email, nome: nome, html: html, resposta: resposta,
    texto: texto + (rodapeLoja ? '\n\n' + rodapeLoja : ''),
    assunto: 'Or\u00E7amento \u2014 ' + (process.env.EMAIL_FROM_NAME || 'VendaCar') +
             (loja ? ' \u00B7 ' + loja : '') + (nome ? ' \u00B7 ' + nome : '')
  };

  try {
    let r;
    if (temBrevoSmtp)      r = await porBrevoSmtp(pedido, anexos);
    else if (temBrevoApi)  r = await porBrevo(pedido, anexos);
    else                   r = await porGmail(pedido, anexos);
    return json(res, 200, { ok: true, id: r.id, via: r.via, para: email, nome: nome,
                            anexos: anexos.length, bytes: total });
  } catch (e) {
    const msg = String(e && (e.response || e.message) || e).slice(0, 300);
    return json(res, 200, { ok: false, erro: msg });
  }
};
