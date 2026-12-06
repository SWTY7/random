// Getting text in: pasted text, .txt/.md/.html files, EPUB (own unzip), PDF (pdf.js, loaded on demand), URLs.
(function (root) {
  'use strict';

  const BLOCK = new Set(('P DIV H1 H2 H3 H4 H5 H6 LI UL OL BLOCKQUOTE SECTION ARTICLE HEADER FOOTER PRE TR TABLE ' +
    'DD DT DL FIGCAPTION FIGURE ASIDE MAIN BR HR ADDRESS CENTER').split(' '));
  const SKIP = new Set('SCRIPT STYLE NOSCRIPT SVG TEMPLATE IFRAME HEAD BUTTON SELECT TEXTAREA INPUT CANVAS MATH OBJECT'.split(' '));

  function htmlToText(node) {
    const out = [];
    (function walk(n) {
      for (let c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3 || c.nodeType === 4) out.push(c.data.replace(/\s+/g, ' '));
        else if (c.nodeType === 1) {
          const t = c.tagName.toUpperCase();
          if (SKIP.has(t)) continue;
          const b = BLOCK.has(t);
          if (b) out.push('\n\n');
          walk(c);
          if (b) out.push('\n\n');
        }
      }
    })(node);
    return out.join('').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // A small "reader view": drop page furniture, keep the element holding the most paragraph text.
  function extractArticle(html, fallbackTitle) {
    const d = new DOMParser().parseFromString(html, 'text/html');
    const og = d.querySelector('meta[property="og:title"]');
    const title = ((og && og.content) || d.title || fallbackTitle || 'Untitled').trim();
    d.querySelectorAll('script,style,noscript,nav,header,footer,aside,form,iframe,svg,button,dialog,' +
      '[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[aria-hidden=true],[hidden]')
      .forEach(e => e.remove());
    const cand = new Map();
    d.querySelectorAll('p').forEach(p => {
      const len = p.textContent.trim().length;
      if (len < 40) return;
      const par = p.parentElement;
      if (!par) return;
      cand.set(par, (cand.get(par) || 0) + len);
      if (par.parentElement) cand.set(par.parentElement, (cand.get(par.parentElement) || 0) + len * 0.5);
    });
    let best = null, bs = 0;
    for (const [el, s] of cand) if (s > bs) { bs = s; best = el; }
    const paraText = el => [...el.querySelectorAll('p')].reduce((s, p) => s + p.textContent.trim().length, 0);
    for (const a of d.querySelectorAll('article,[role=main],main')) {
      if (paraText(a) >= bs * 0.8 && paraText(a) > 200) { best = a; break; }
    }
    return { title, text: htmlToText(best || d.body || d.documentElement) };
  }

  function stripMarkdown(s) {
    let title = '';
    const h1 = s.match(/^#\s+(.+)$/m);
    if (h1) title = h1[1].trim();
    s = s
      .replace(/^---\n[\s\S]*?\n---\n/, '')                       // front matter
      .replace(/```[^\n]*\n([\s\S]*?)```/g, '$1')
      .replace(/^ {0,3}#{1,6}\s+(.*?)\s*#*$/gm, '\n$1\n')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      .replace(/^\s*\[[^\]]+\]:\s+\S+.*$/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
      .replace(/^\s*([-*_]\s*){3,}$/gm, '')
      .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
      .replace(/(^|[^\w*])[*_](?=\S)([^*_\n]*?\S)[*_](?![\w*])/g, '$1$2')
      .replace(/~~(.*?)~~/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/<[^>\n]+>/g, '')
      .replace(/\n{3,}/g, '\n\n');
    return { title, text: s.trim() };
  }

  // ---- ZIP (for EPUB): central directory + DecompressionStream, no library ----
  async function unzip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('This file is not a valid EPUB (zip) archive.');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const entries = new Map();
    for (let k = 0; k < count && dv.getUint32(p, true) === 0x02014b50; k++) {
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      entries.set(dec.decode(u8.subarray(p + 46, p + 46 + nl)), { method, size, off });
      p += 46 + nl + el + cl;
    }
    async function read(name) {
      const e = entries.get(name) || entries.get(decodeURIComponent(name));
      if (!e) return null;
      const start = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true);
      const data = u8.subarray(start, start + e.size);
      if (e.method === 0) return dec.decode(data);
      if (e.method !== 8) throw new Error('Unsupported compression in EPUB.');
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack EPUB files. Try a recent Chrome, Firefox or Safari.');
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return dec.decode(await new Response(stream).arrayBuffer());
    }
    return { entries, read };
  }

  function resolvePath(base, href) {
    const parts = base.split('/'); parts.pop();
    for (const seg of href.split('#')[0].split('/')) {
      if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg);
    }
    return parts.join('/');
  }

  function parseXml(s, type) {
    const d = new DOMParser().parseFromString(s, type || 'application/xml');
    if (d.getElementsByTagName('parsererror').length && type !== 'text/html') return new DOMParser().parseFromString(s, 'text/html');
    return d;
  }

  async function epub(buf, title, progress) {
    const z = await unzip(buf);
    const container = await z.read('META-INF/container.xml');
    if (!container) throw new Error('This EPUB has no container.xml.');
    const rf = parseXml(container).getElementsByTagNameNS('*', 'rootfile')[0];
    const opfPath = rf && rf.getAttribute('full-path');
    const opfText = opfPath && await z.read(opfPath);
    if (!opfText) throw new Error('Could not find the EPUB package file.');
    const opf = parseXml(opfText);
    const t = opf.getElementsByTagNameNS('*', 'title')[0];
    if (t && t.textContent.trim()) title = t.textContent.trim();
    const manifest = new Map();
    for (const it of opf.getElementsByTagNameNS('*', 'item')) manifest.set(it.getAttribute('id'), it);
    const spine = [...opf.getElementsByTagNameNS('*', 'itemref')];
    const parts = [];
    for (let k = 0; k < spine.length; k++) {
      const it = manifest.get(spine[k].getAttribute('idref'));
      if (!it || spine[k].getAttribute('linear') === 'no') continue;
      if (progress) progress(`Unpacking chapter ${k + 1} of ${spine.length}`);
      const path = resolvePath(opfPath, decodeURIComponent(it.getAttribute('href') || ''));
      const src = await z.read(path);
      if (!src) continue;
      const d = parseXml(src, /html/.test(it.getAttribute('media-type') || '') ? 'application/xhtml+xml' : 'text/html');
      const body = d.getElementsByTagName('body')[0] || d.documentElement;
      const txt = htmlToText(body);
      if (txt) parts.push(txt);
    }
    if (!parts.length) throw new Error('No readable text found in this EPUB.');
    return { title, text: parts.join('\n\n') };
  }

  // ---- PDF: pdf.js from cdnjs, only fetched when a PDF is opened ----
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  let pdfReady = null;
  function addScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res;
      s.onerror = () => rej(new Error('Could not load the PDF reader (pdf.js). Check your connection.'));
      document.head.appendChild(s);
    });
  }
  function loadPdf() {
    if (!pdfReady) {
      // Loading the worker as a plain script lets pdf.js run in the page, which works from file:// too.
      pdfReady = addScript(PDFJS + 'pdf.min.js')
        .then(() => addScript(PDFJS + 'pdf.worker.min.js'))
        .then(() => { root.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; return root.pdfjsLib; })
        .catch(e => { pdfReady = null; throw e; });
    }
    return pdfReady;
  }

  function joinPdfLines(lines) {
    const L = lines.map(s => s.replace(/\s+/g, ' ').trim());
    const lens = L.filter(s => s.length > 3).map(s => s.length).sort((a, b) => a - b);
    const med = lens[lens.length >> 1] || 60;
    const out = [];
    let cur = '';
    for (const s of L) {
      if (!s) { if (cur) { out.push(cur); cur = ''; } continue; }
      if (/^\d{1,4}$/.test(s)) continue;                       // page numbers
      if (!cur) cur = s;
      else if (/\p{L}-$/u.test(cur) && /^\p{Ll}/u.test(s)) cur = cur.slice(0, -1) + s;
      else cur += ' ' + s;
      if (/[.!?:"”’)]$/.test(s) && s.length < med * 0.7) { out.push(cur); cur = ''; }
    }
    if (cur) out.push(cur);
    return out.join('\n\n');
  }

  async function pdf(buf, title, progress) {
    if (progress) progress('Loading the PDF reader…');
    const lib = await loadPdf();
    const d = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
    try {
      const m = await d.getMetadata();
      if (m && m.info && m.info.Title && m.info.Title.trim()) title = m.info.Title.trim();
    } catch (e) { /* no metadata */ }
    const lines = [];
    for (let i = 1; i <= d.numPages; i++) {
      if (progress) progress(`Reading page ${i} of ${d.numPages}`);
      const tc = await (await d.getPage(i)).getTextContent();
      let line = '';
      for (const it of tc.items) {
        if (typeof it.str !== 'string') continue;
        line += it.str;
        if (it.hasEOL) { lines.push(line); line = ''; }
      }
      if (line) lines.push(line);
    }
    const text = joinPdfLines(lines);
    if (!text.trim()) throw new Error('This PDF has no text layer (it may be scanned images).');
    return { title, text };
  }

  async function fromFile(file, progress) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const title = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Untitled';
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    const magic = String.fromCharCode(...head);
    if (ext === 'pdf' || magic.startsWith('%PDF')) return pdf(await file.arrayBuffer(), title, progress);
    if (ext === 'epub' || magic.startsWith('PK')) return epub(await file.arrayBuffer(), title, progress);
    const raw = await file.text();
    if (/^x?html?$/.test(ext) || /^\s*<(!doctype html|html)/i.test(raw)) return extractArticle(raw, title);
    if (ext === 'md' || ext === 'markdown') { const m = stripMarkdown(raw); return { title: m.title || title, text: m.text }; }
    return { title, text: raw };
  }

  async function fromUrl(url, useProxy, progress) {
    url = url.trim();
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try {
      if (progress) progress('Fetching…');
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const ct = r.headers.get('content-type') || '';
      if (ct.includes('pdf')) return pdf(await r.arrayBuffer(), url, progress);
      const t = await r.text();
      if (ct.includes('html') || /<(html|body|p)[\s>]/i.test(t)) return extractArticle(t, url);
      if (ct.includes('markdown')) return stripMarkdown(t);
      return { title: url, text: t };
    } catch (e) {
      if (!useProxy) throw new Error('This site does not let other pages read it. Turn on the reader service in Settings, or copy the article and paste it.');
    }
    if (progress) progress('Fetching through the reader service…');
    const r = await fetch('https://r.jina.ai/' + url);
    if (!r.ok) throw new Error('The reader service could not fetch that page (HTTP ' + r.status + ').');
    const t = await r.text();
    const title = (t.match(/^Title:\s*(.+)$/m) || [])[1] || url;
    const body = t.split(/^Markdown Content:\s*$/m)[1];
    return { title: title.trim(), text: stripMarkdown(body == null ? t : body).text };
  }

  root.FxImport = { htmlToText, extractArticle, stripMarkdown, unzip, epub, pdf, joinPdfLines, fromFile, fromUrl };
})(window);
