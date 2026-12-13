/* ==========================================================
   VendaCar - compositor de documentos (corre fora do ecra, num Worker)
   ----------------------------------------------------------
   Devolve:
     - pdf      : orcamento em A4, base64, com a ficha e as fotos da viatura
     - htmlEmail: corpo do email (sem imagens embutidas, que o Gmail bloqueia)
   O PDF e escrito a mao (Helvetica, JPEG embutido): nao precisa de
   nenhuma biblioteca externa nem de internet.
   ========================================================== */
var ESC = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' };
function esc(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, function(c){ return ESC[c]; }); }

/* larguras Helvetica / Helvetica-Bold (unidades de 1/1000 em) */
var W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
var W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
function largura(txt, tam, negrito){
  var t = (negrito ? W_BOLD : W_REG), total = 0;
  for (var i = 0; i < txt.length; i++){
    var c = txt.charCodeAt(i);
    total += (c >= 32 && c <= 126) ? t[c - 32] : 556;
  }
  return total * tam / 1000;
}
/* caracteres fora do Latin-1 -> equivalentes no WinAnsi */
function winansi(txt){
  return String(txt == null ? '' : txt)
    .replace(/\u2014/g, '\x97').replace(/\u2013/g, '\x96')
    .replace(/\u2019/g, '\x92').replace(/\u201C/g, '\x93').replace(/\u201D/g, '\x94')
    .replace(/\u20AC/g, '\x80').replace(/\u2212/g, '-').replace(/\u2026/g, '...');
}
function pdfStr(txt){
  return '(' + winansi(txt).replace(/[\\()]/g, function(c){ return '\\' + c; }) + ')';
}

/* ---------- construtor do PDF ---------- */
function Documento(){
  this.paginas = [];      /* cada: { conteudo: [], imagens: [] } */
  this.imagens = [];      /* jpeg: { nome, base64, w, h } */
  this.pagina = null;
  this.y = 0;
  this.PW = 595.28; this.PH = 841.89; this.M = 34;
  this.novaPagina();
}
Documento.prototype.novaPagina = function(){
  this.pagina = { conteudo: [], imagens: [] };
  this.paginas.push(this.pagina);
  this.y = this.PH - this.M;
  return this.pagina;
};
Documento.prototype.espaco = function(h){ this.y -= h; };
Documento.prototype.texto = function(txt, opt){
  opt = opt || {};
  var tam = opt.tam || 10, neg = !!opt.negrito;
  var x = (opt.x != null) ? opt.x : this.M;
  var y = (opt.y != null) ? opt.y : this.y;
  this.pagina.conteudo.push(
    'BT /' + (neg ? 'F2' : 'F1') + ' ' + tam + ' Tf ' + (opt.cor || '0.12 0.15 0.14') +
    ' rg 1 0 0 1 ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Tm ' + pdfStr(txt) + ' Tj ET');
  return y;
};
Documento.prototype.linha = function(x1, y1, x2, y2, larg, cor){
  this.pagina.conteudo.push((cor || '0.85 0.89 0.87') + ' RG ' + (larg || 0.6) + ' w ' +
    x1.toFixed(2) + ' ' + y1.toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' l S');
};
Documento.prototype.rect = function(x, y, w, h, cor){
  this.pagina.conteudo.push((cor || '0.96 0.98 0.96') + ' rg ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f');
};
/* escreve um paragrafo com quebra de linha automatica */
Documento.prototype.paragrafo = function(txt, opt){
  opt = opt || {};
  var tam = opt.tam || 10, neg = !!opt.negrito;
  var x = (opt.x != null) ? opt.x : this.M;
  var max = opt.largura || (this.PW - 2 * this.M);
  var palavras = String(txt).split(/\s+/), linha = '', altura = opt.altura || (tam * 1.45);
  var linhas = [];
  for (var i = 0; i < palavras.length; i++){
    var teste = linha ? linha + ' ' + palavras[i] : palavras[i];
    if (largura(teste, tam, neg) > max && linha){ linhas.push(linha); linha = palavras[i]; }
    else linha = teste;
  }
  if (linha) linhas.push(linha);
  for (var j = 0; j < linhas.length; j++){
    if (this.y < this.M + 40) this.novaPagina();
    this.texto(linhas[j], { tam: tam, negrito: neg, x: x, cor: opt.cor });
    this.y -= altura;
  }
  return linhas.length;
};
/* desenha uma imagem JPEG (2 por linha) */
Documento.prototype.imagem = function(img, larguraAlvo, alturaAlvo){
  if (this.y - alturaAlvo < this.M + 20) this.novaPagina();
  var x = this.xAtual || this.M;
  var nome = 'Im' + (this.imagens.length + 1);
  this.imagens.push({ nome: nome, base64: img.base64, w: img.w, h: img.h });
  this.pagina.imagens.push(nome);
  this.pagina.conteudo.push('q ' + larguraAlvo.toFixed(2) + ' 0 0 ' + alturaAlvo.toFixed(2) + ' ' +
    x.toFixed(2) + ' ' + (this.y - alturaAlvo).toFixed(2) + ' cm /' + nome + ' Do Q');
  this.y -= alturaAlvo;
};
/* monta o ficheiro PDF final (base64).
   As fotos entram em BRUTO (JPEG), por isso os desvios do xref tem de ser
   contados em BYTES e so depois de cada objecto estar montado. */
function bytesDeTexto(txt){
  var u8 = new Uint8Array(txt.length);
  for (var i = 0; i < txt.length; i++) u8[i] = txt.charCodeAt(i) & 0xFF;
  return u8;
}
Documento.prototype.gerarPdf = function(titulo, fotosBin){
  var nPag = this.paginas.length;
  var idFonte1 = 3, idFonte2 = 4, idImgIni = 5;
  var idPagIni = idImgIni + this.imagens.length;
  var idConteudoIni = idPagIni + nPag;
  var self = this, objectos = [];

  objectos.push({ txt: '<< /Type /Catalog /Pages 2 0 R >>' });
  var kids = [];
  for (var p = 0; p < nPag; p++) kids.push((idPagIni + p) + ' 0 R');
  objectos.push({ txt: '<< /Type /Pages /Count ' + nPag + ' /Kids [' + kids.join(' ') + '] >>' });
  objectos.push({ txt: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>' });
  objectos.push({ txt: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>' });

  /* imagens */
  this.imagens.forEach(function(im, i){
    var bin = fotosBin[i];
    objectos.push({
      cabecalho: '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + bin.length + ' >>',
      bin: bin
    });
  });

  /* paginas */
  for (var pg = 0; pg < nPag; pg++){
    var pagina = self.paginas[pg];
    var xobj = '';
    if (pagina.imagens.length){
      xobj = ' /XObject << ' + pagina.imagens.map(function(nome){
        var idx = self.imagens.map(function(z){ return z.nome; }).indexOf(nome);
        return '/' + nome + ' ' + (idImgIni + idx) + ' 0 R';
      }).join(' ') + ' >>';
    }
    objectos.push({ txt: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + self.PW.toFixed(2) + ' ' + self.PH.toFixed(2) +
      '] /Resources << /Font << /F1 ' + idFonte1 + ' 0 R /F2 ' + idFonte2 + ' 0 R >>' + xobj +
      ' >> /Contents ' + (idConteudoIni + pg) + ' 0 R >>' });
  }
  /* conteudos */
  for (var k = 0; k < nPag; k++){
    var fluxo = self.paginas[k].conteudo.join('\n');
    objectos.push({ txt: '<< /Length ' + bytesDeTexto(fluxo).length + ' >>\nstream\n' + fluxo + '\nendstream' });
  }

  /* montagem byte a byte */
  var pedacos = [];
  var cab = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  pedacos.push(bytesDeTexto(cab));
  var pos = bytesDeTexto(cab).length;
  var offsets = [];
  for (var i = 0; i < objectos.length; i++){
    var o = objectos[i], parte;
    var ini = bytesDeTexto((i + 1) + ' 0 obj\n');
    var fimObj = bytesDeTexto('\nendobj\n');
    if (o.bin){
      var cabImg = bytesDeTexto(o.cabecalho + '\nstream\n');
      var fimImg = bytesDeTexto('\nendstream');
      parte = [ini, cabImg, o.bin, fimImg, fimObj];
      var tam = ini.length + cabImg.length + o.bin.length + fimImg.length + fimObj.length;
      offsets.push(pos);
      pedacos = pedacos.concat(parte);
      pos += tam;
    } else {
      var corpo = bytesDeTexto(o.txt);
      offsets.push(pos);
      pedacos.push(ini, corpo, fimObj);
      pos += ini.length + corpo.length + fimObj.length;
    }
  }

  var inicioXref = pos;
  var xref = 'xref\n0 ' + (objectos.length + 1) + '\n0000000000 65535 f \n';
  offsets.forEach(function(off){ xref += ('0000000000' + off).slice(-10) + ' 00000 n \n'; });
  xref += 'trailer\n<< /Size ' + (objectos.length + 1) + ' /Root 1 0 R /Info << /Title ' +
          pdfStr(titulo || 'Orcamento VendaCar') + ' /Producer (VendaCar) >> >>\nstartxref\n' +
          inicioXref + '\n%%EOF';
  pedacos.push(bytesDeTexto(xref));

  return bytesParaBase64(pedacos);
};

function bytesParaBase64(pedacos){
  var total = 0, i;
  for (i = 0; i < pedacos.length; i++) total += pedacos[i].length;
  var u8 = new Uint8Array(total), pos = 0;
  for (i = 0; i < pedacos.length; i++){ u8.set(pedacos[i], pos); pos += pedacos[i].length; }
  var partes = [], passo = 0x8000;
  for (i = 0; i < u8.length; i += passo){
    partes.push(String.fromCharCode.apply(null, u8.subarray(i, i + passo)));
  }
  return btoa(partes.join(''));
}

/* ---------- leitura do JPEG (largura, altura) ---------- */
function infoJpeg(bin){
  var i = 2;
  while (i < bin.length){
    if (bin[i] !== 0xFF){ i++; continue; }
    var m = bin[i + 1];
    if (m >= 0xC0 && m <= 0xC3){
      return { h: (bin[i + 5] << 8) | bin[i + 6], w: (bin[i + 7] << 8) | bin[i + 8] };
    }
    if (m === 0xD8 || m === 0xD9){ i += 2; continue; }
    var ln = (bin[i + 2] << 8) | bin[i + 3];
    i += 2 + ln;
  }
  return { w: 800, h: 600 };
}
function base64ParaBytes(b64){
  var bruto = atob(b64), u8 = new Uint8Array(bruto.length);
  for (var i = 0; i < bruto.length; i++) u8[i] = bruto.charCodeAt(i);
  return u8;
}

/* ---------- documento do orcamento ---------- */
function comporPdf(d, fotos){
  var doc = new Documento();
  var M = doc.M, PW = doc.PW;

  /* cabecalho */
  doc.texto(d.loja || 'VendaCar', { tam: 14, negrito: true, y: doc.y - 12 });
  if (d.lojaDetalhe) doc.texto(d.lojaDetalhe, { tam: 8.5, cor: '0.42 0.48 0.45', y: doc.y - 24 });
  var marca = 'VendaCar';
  if (String(d.loja || '').trim().toLowerCase() !== 'vendacar'){
    doc.texto(marca, { tam: 14, negrito: true, x: PW - M - largura(marca, 14, true), y: doc.y - 12, cor: '0.18 0.62 0.27' });
  }
  doc.y -= 32;
  doc.linha(M, doc.y, PW - M, doc.y, 1.6, '0.18 0.62 0.27');
  doc.espaco(18);

  /* ficha do cliente */
  doc.texto('ORCAMENTO', { tam: 8.5, negrito: true, cor: '0.42 0.48 0.45' });
  doc.espaco(13);
  var linhas = [
    ['Cliente', d.nome || '-', 'Telefone', '+244 ' + String(d.tel || '-').replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3')],
    ['Viatura', d.carro || '-', 'Data', d.data || '-']
  ];
  linhas.forEach(function(l){
    doc.texto(l[0], { tam: 8.5, cor: '0.42 0.48 0.45' });
    doc.texto(l[1], { tam: 10, x: M + 58 });
    doc.texto(l[2], { tam: 8.5, cor: '0.42 0.48 0.45', x: M + 300 });
    doc.texto(l[3], { tam: 10, x: M + 355 });
    doc.espaco(15);
    doc.linha(M, doc.y + 4, PW - M, doc.y + 4);
  });
  doc.espaco(10);

  /* valores */
  doc.texto('VALORES', { tam: 8.5, negrito: true, cor: '0.42 0.48 0.45' });
  doc.espaco(14);
  var valores = [['Preco de catalogo', d.preco]];
  if (d.temDesc) valores.push(['Desconto acordado', '- ' + d.desc]);
  valores.push(['Valor a vista', d.aVista]);
  valores.push(['Entrada', d.entrada]);
  valores.push(['Saldo a financiar', d.saldo]);
  valores.push(['IVA (14%)', d.iva]);
  valores.forEach(function(v){
    var neg = /Valor a vista|Saldo a financiar/.test(v[0]);
    doc.texto(v[0], { tam: 9.5, negrito: neg });
    doc.texto(v[1], { tam: 9.5, negrito: neg, x: PW - M - largura(v[1], 9.5, neg) });
    doc.espaco(15);
    doc.linha(M, doc.y + 4, PW - M, doc.y + 4, 0.4, '0.92 0.95 0.93');
  });
  if (d.prestacoes){
    doc.espaco(2);
    doc.paragrafo('Prestacoes: ' + d.prestacoes, { tam: 9.5, cor: '0.12 0.15 0.14' });
  }
  doc.espaco(12);

  /* fotos */
  if (fotos.length){
    doc.texto('VIATURA', { tam: 8.5, negrito: true, cor: '0.42 0.48 0.45' });
    doc.espaco(12);
    var larg = (PW - 2 * M - 10) / 2;
    for (var i = 0; i < fotos.length; i += 2){
      var par = fotos.slice(i, i + 2);
      var alturas = par.map(function(f){ return Math.min(larg * (f.h / f.w), 150); });
      var alt = Math.max.apply(null, alturas);
      if (doc.y - alt < M + 40) doc.novaPagina();
      var base = doc.y;
      for (var j = 0; j < par.length; j++){
        doc.xAtual = M + j * (larg + 10);
        doc.y = base;
        doc.imagem(par[j], larg, alturas[j]);
      }
      doc.xAtual = M;
      doc.y = base - alt - 8;
    }
  }

  /* rodape */
  if (doc.y < M + 60) doc.novaPagina();
  doc.espaco(6);
  doc.linha(M, doc.y + 2, PW - M, doc.y + 2, 0.6, '0.70 0.75 0.72');
  doc.espaco(6);
  doc.paragrafo(d.nota || 'Simulacao sem juros - sujeita a aprovacao de financiamento.', { tam: 8, cor: '0.42 0.48 0.45' });
  doc.paragrafo('Valores em Kwanzas (Kz).' + (d.zap ? '  Contacto: +244 ' + d.zap : ''), { tam: 8, cor: '0.42 0.48 0.45' });
  doc.paragrafo('Documento gerado pelo VendaCar - ' + (d.geradoEm || ''), { tam: 8, cor: '0.60 0.66 0.63' });

  var fotosBin = fotos.map(function(f){ return base64ParaBytes(f.base64); });
  return { base64: doc.gerarPdf('Orcamento - ' + (d.nome || 'VendaCar'), fotosBin), paginas: doc.paginas.length };
}

/* ---------- corpo do email ---------- */
function htmlEmail(d){
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#1e2724;max-width:640px">' +
    String(d.mensagem || '').split('\n').map(function(l){
      return l.trim() ? '<p style="margin:0 0 10px">' + esc(l) + '</p>' : '<div style="height:6px"></div>';
    }).join('') +
    '<hr style="border:0;border-top:1px solid #d8dedb;margin:18px 0">' +
    '<p style="margin:0 0 6px;font-weight:bold;font-size:13px">Resumo do orcamento</p>' +
    '<table style="border-collapse:collapse;font-size:13px">' +
    '<tr><td style="padding:3px 14px 3px 0;color:#6b7b74">Viatura</td><td style="padding:3px 0">' + esc(d.carro) + '</td></tr>' +
    '<tr><td style="padding:3px 14px 3px 0;color:#6b7b74">Valor a vista</td><td style="padding:3px 0;font-weight:bold">' + esc(d.aVista) + '</td></tr>' +
    '<tr><td style="padding:3px 14px 3px 0;color:#6b7b74">Entrada</td><td style="padding:3px 0">' + esc(d.entrada) + '</td></tr>' +
    '<tr><td style="padding:3px 14px 3px 0;color:#6b7b74">Saldo</td><td style="padding:3px 0;font-weight:bold">' + esc(d.saldo) + '</td></tr>' +
    (d.prestacoes ? '<tr><td style="padding:3px 14px 3px 0;color:#6b7b74">Prestacoes</td><td style="padding:3px 0">' + esc(d.prestacoes) + '</td></tr>' : '') +
    '</table>' +
    '<p style="margin:16px 0 0;font-size:12px;color:#6b7b74">Em anexo: o orcamento em PDF' +
      (d.nFotos ? ' e ' + d.nFotos + (d.nFotos === 1 ? ' foto da viatura' : ' fotos da viatura') : '') +
      '. Qualquer duvida, responda a este email ou fale connosco pelo WhatsApp.</p>' +
    '<p style="margin:18px 0 0;font-size:11px;color:#9aa8a2">' +
      (d.loja ? esc(d.loja) + ' - ' : '') + 'Enviado pelo VendaCar</p>' +
    '</div>';
}

self.onmessage = function(ev){
  var pedido = ev.data || {}, d = pedido.dados || {};
  try{
    var fotos = (pedido.fotos || []).filter(function(f){ return f && f.base64; }).slice(0, 4).map(function(f){
      var bin = base64ParaBytes(f.base64), info = infoJpeg(bin);
      return { base64: f.base64, w: info.w, h: info.h };
    });
    var pdf = comporPdf(d, fotos);
    self.postMessage({ ok: true, pdf: pdf.base64, paginas: pdf.paginas,
                       nFotos: fotos.length, htmlEmail: htmlEmail(Object.assign({}, d, { nFotos: fotos.length })) });
  }catch(e){
    self.postMessage({ ok: false, erro: String(e && e.message || e) });
  }
};
