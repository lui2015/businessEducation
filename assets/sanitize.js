/* ============================================================
   上传解析 + HTML 白名单净化（需求文档 §7.4 / 附录 B）
   预览与正式发布共用同一个 cleanHtml() / srcdoc() 管线
   ============================================================ */
(function () {
  var LIMIT = { html: 5 * 1024 * 1024, zip: 20 * 1024 * 1024, md: 2 * 1024 * 1024,
                zipEntries: 200, unzipTotal: 60 * 1024 * 1024, asset: 2 * 1024 * 1024, inlineTotal: 8 * 1024 * 1024 };

  var ALLOWED = {};
  ('a p br hr div span section article header footer main aside nav h1 h2 h3 h4 h5 h6 ' +
   'strong b em i u s small mark sub sup code pre blockquote ul ol li dl dt dd ' +
   'table thead tbody tfoot tr th td caption colgroup col figure figcaption ' +
   'img time abbr q cite details summary').split(' ').forEach(function (t) { ALLOWED[t] = 1; });
  var DROP = { script: 1, iframe: 1, object: 1, embed: 1, form: 1, input: 1, button: 1, select: 1,
               textarea: 1, link: 1, base: 1, meta: 1, title: 1, head: 1, noscript: 1, template: 1, svg: 1, math: 1,
               audio: 1, video: 1, source: 1, canvas: 1, applet: 1, frame: 1, frameset: 1 };
  var GLOBAL_ATTRS = { 'class': 1, 'title': 1, 'style': 1, 'lang': 1, 'dir': 1 };
  var EXTRA_ATTRS = {
    a: { href: 1 }, img: { src: 1, alt: 1, width: 1, height: 1 },
    th: { colspan: 1, rowspan: 1, scope: 1 }, td: { colspan: 1, rowspan: 1 },
    ol: { start: 1 }, col: { span: 1 }, time: { datetime: 1 }
  };
  var SAFE_STYLE_PROPS = ('color background-color font-size font-weight font-style text-align text-decoration ' +
    'line-height letter-spacing margin margin-top margin-bottom margin-left margin-right padding padding-top ' +
    'padding-bottom padding-left padding-right border border-radius border-color border-width ' +
    'width max-width height max-height float opacity white-space word-break overflow-wrap list-style-type').split(' ');
  var IMG_DATA_RE = /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,/i;
  var PLACEHOLDER = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="120"><rect width="100%" height="100%" fill="#F0F2F6"/>' +
    '<rect x="8" y="8" width="404" height="104" rx="8" fill="none" stroke="#C7CEDA" stroke-dasharray="6 5"/>' +
    '<text x="210" y="66" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#6B7891">外部图片已被屏蔽（仅允许站内/内嵌图片）</text></svg>');

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function warn(ctx, msg) { if (ctx.warnings.indexOf(msg) < 0) ctx.warnings.push(msg); }

  /* ---------- URL 校验 ---------- */
  function safeUrl(value, kind, ctx) {
    var s = String(value || '').trim().replace(/[\u0000-\u0020]+/g, '');
    if (!s) return null;
    if (/^(javascript|vbscript|data\s*:\s*text\/html|blob|file):/i.test(s)) { warn(ctx, '已拦截危险协议链接'); return null; }
    var m = s.match(/^([a-z][a-z0-9+.-]*):/i);
    if (m) {
      var proto = m[1].toLowerCase();
      if ((proto === 'http' || proto === 'https')) {
        if (kind === 'img') { warn(ctx, '外部图片已降级为占位图'); return PLACEHOLDER; }
        return s;
      }
      if (proto === 'data' && kind === 'img' && IMG_DATA_RE.test(s)) return s;
      warn(ctx, '已拦截不支持的协议：' + proto);
      return null;
    }
    if (s.charAt(0) === '#' || s.charAt(0) === '/' || s.charAt(0) === '.') {
      // 站内相对资源由 inlineAssets 处理；未替换的相对路径在沙箱内不会加载
      return s;
    }
    return s;
  }

  /* ---------- CSS 过滤 + 作用域隔离 ---------- */
  function scopeSelector(sel) {
    var s = sel.trim();
    if (/^(body|html|:root)\b/i.test(s)) s = s.replace(/^(body|html|:root)\b/i, '.biz-user-content');
    else if (!/^\.biz-user-content/.test(s)) s = '.biz-user-content ' + s;
    return s;
  }
  function filterDeclarations(text, ctx) {
    var out = [];
    String(text).split(';').forEach(function (decl) {
      var i = decl.indexOf(':');
      if (i < 0) return;
      var prop = decl.slice(0, i).trim().toLowerCase(), val = decl.slice(i + 1).trim();
      if (!prop || !val) return;
      if (/url\s*\(|expression\s*\(|-moz-binding|behavior\s*:|@import/i.test(prop + ':' + val)) {
        warn(ctx, '已移除 CSS 中的外部资源/表达式'); return;
      }
      if (SAFE_STYLE_PROPS.indexOf(prop) < 0) return;
      out.push(prop + ':' + val.replace(/[<>]/g, ''));
    });
    return out.join(';');
  }
  function filterCss(css, ctx) {
    var out = [], re = /([^{}]+)\{([^{}]*)\}/g, m;
    css = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
    while ((m = re.exec(css))) {
      var sel = m[1].trim(), decl = m[2];
      if (!sel || sel.indexOf('@') >= 0) { warn(ctx, '已移除 CSS @规则'); continue; }
      if (/position\s*:\s*(fixed|sticky)|z-index\s*:\s*[1-9]\d{2,}|@import|expression\s*\(/i.test(decl)) {
        warn(ctx, '已移除可能覆盖站点布局的 CSS 规则'); continue;
      }
      out.push(sel.split(',').map(scopeSelector).join(',') + '{' + decl + '}');
    }
    return out.join('\n');
  }

  /* ---------- DOM 白名单遍历 ---------- */
  function cleanNode(node, doc, ctx) {
    if (node.nodeType === 3) return doc.createTextNode(node.nodeValue);
    if (node.nodeType !== 1) return null;
    var tag = node.tagName.toLowerCase();
    if (tag === 'style') { ctx.styles.push(filterCss(node.textContent, ctx)); return null; }
    if (DROP[tag]) {
      // title/meta 等头部标签连同文本一并丢弃，避免标题文字混进正文
      if (tag !== 'title' && tag !== 'meta' && tag !== 'head') warn(ctx, '已移除 <' + tag + '> 标签');
      return null;
    }

    var target;
    if (ALLOWED[tag]) target = doc.createElement(tag);
    else { warn(ctx, '已保留文本并移除 <' + tag + '> 标签'); target = doc.createDocumentFragment(); }

    if (target.setAttribute) {
      Array.prototype.forEach.call(node.attributes || [], function (attr) {
        var name = attr.name.toLowerCase(), val = attr.value;
        if (/^on/i.test(name) || name === 'srcdoc' || name === 'formaction' || name === 'id' || /^data-/i.test(name)) {
          warn(ctx, '已移除事件/危险属性：' + name); return;
        }
        var ok = GLOBAL_ATTRS[name] || (EXTRA_ATTRS[tag] && EXTRA_ATTRS[tag][name]);
        if (!ok) return;
        if (name === 'style') {
          var safeStyle = filterDeclarations(val, ctx);
          if (safeStyle) target.setAttribute('style', safeStyle);
          return;
        }
        if (name === 'href' || name === 'src') {
          var u = safeUrl(val, tag === 'img' ? 'img' : 'link', ctx);
          if (u === null) return;
          if (name === 'href' && tag === 'a' && /^https?:/i.test(u)) {
            target.setAttribute('rel', 'noopener noreferrer nofollow');
            target.setAttribute('target', '_blank');
          }
          target.setAttribute(name, u);
          return;
        }
        if (name === 'class') { target.setAttribute('class', String(val).replace(/[<>]/g, '').slice(0, 200)); return; }
        target.setAttribute(name, String(val).replace(/[<>]/g, '').slice(0, 300));
      });
      if (tag === 'a' && !target.getAttribute('href')) target.setAttribute('href', '#');
    }

    Array.prototype.forEach.call(node.childNodes || [], function (child) {
      var c = cleanNode(child, doc, ctx);
      if (c) target.appendChild(c);
    });
    return target;
  }

  function cleanHtml(raw) {
    var ctx = { warnings: [], styles: [] };
    var parsed = new DOMParser().parseFromString('<div id="biz-root">' + String(raw || '') + '</div>', 'text/html');
    var doc = document.implementation.createHTMLDocument('');
    var out = doc.createElement('div');
    var root = parsed.getElementById('biz-root');
    Array.prototype.forEach.call((root || parsed.body).childNodes || [], function (child) {
      var c = cleanNode(child, doc, ctx);
      if (c) out.appendChild(c);
    });
    return { html: out.innerHTML, styles: ctx.styles, warnings: ctx.warnings };
  }

  /* ---------- 沙箱文档（预览 / 正式发布唯一出口） ---------- */
  var BASE_CSS = [
    '.biz-user-content{color:#243047;font:15px/1.75 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;padding:22px 24px;max-width:100%;overflow-wrap:anywhere}',
    '.biz-user-content h1,.biz-user-content h2,.biz-user-content h3{line-height:1.35;margin:1.2em 0 .5em}',
    '.biz-user-content h1{font-size:26px}.biz-user-content h2{font-size:21px}.biz-user-content h3{font-size:17px}',
    '.biz-user-content p,.biz-user-content ul,.biz-user-content ol{margin:0 0 1em}',
    '.biz-user-content img{max-width:100%;height:auto;border-radius:6px}',
    '.biz-user-content a{color:#0F5741;text-decoration:underline}',
    '.biz-user-content blockquote{margin:1em 0;padding:4px 16px;border-left:3px solid #4CC9A0;color:#6B7891}',
    '.biz-user-content pre{background:#F5F2E9;padding:14px;border-radius:8px;overflow-x:auto}',
    '.biz-user-content code{font-family:Menlo,Consolas,monospace;font-size:13px}',
    '.biz-user-content table{border-collapse:collapse;width:100%}',
    '.biz-user-content th,.biz-user-content td{border:1px solid #E5E1D6;padding:7px 10px}'
  ].join('\n');

  function srcdoc(body, styles) {
    var css = (BASE_CSS + '\n' + (Array.isArray(styles) ? styles.join('\n') : (styles || ''))).replace(/</g, '');
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; ' +
      'style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'; ' +
      'base-uri \'none\'; form-action \'none\'">' +
      '<style>' + css + '</style></head><body><div class="biz-user-content">' +
      String(body || '') + '</div></body></html>';
  }

  /* ---------- Markdown（转义后渲染，再过同一净化器） ---------- */
  function inlineMd(s) {
    var t = esc(s);
    t = t.replace(/`([^`]+)`/g, function (_, c) { return '<code>' + c + '</code>'; });
    t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, url) {
      return /^https?:\/\//i.test(url) ? '<img alt="' + alt + '" src="' + PLACEHOLDER + '">' : '';
    });
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
      if (/^(javascript|vbscript|data):/i.test(url)) return label;
      return '<a href="' + url.replace(/"/g, '%22') + '">' + label + '</a>';
    });
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
    return t;
  }
  function markdown(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n'), out = [], list = null, code = false, quote = false;
    function closeList() { if (list) { out.push('</' + list + '>'); list = null; } }
    lines.forEach(function (line) {
      if (/^```/.test(line)) { closeList(); out.push(code ? '</code></pre>' : '<pre><code>'); code = !code; return; }
      if (code) { out.push(esc(line) + '\n'); return; }
      if (/^```/.test(line)) return;
      var h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) { closeList(); out.push('<h' + h[1].length + '>' + inlineMd(h[2]) + '</h' + h[1].length + '>'); return; }
      var li = line.match(/^\s*[-*+]\s+(.*)$/) || line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (li) {
        var want = /^\s*\d/.test(line) ? 'ol' : 'ul';
        if (list !== want) { closeList(); list = want; out.push('<' + list + '>'); }
        out.push('<li>' + inlineMd(li[1] || li[2] || '') + '</li>'); return;
      }
      closeList();
      if (/^>\s?/.test(line)) {
        if (!quote) { out.push('<blockquote>'); quote = true; }
        out.push('<p>' + inlineMd(line.replace(/^>\s?/, '')) + '</p>'); return;
      }
      if (quote) { out.push('</blockquote>'); quote = false; }
      if (/^---+$/.test(line.trim())) { out.push('<hr>'); return; }
      if (!line.trim()) return;
      out.push('<p>' + inlineMd(line) + '</p>');
    });
    closeList();
    if (quote) out.push('</blockquote>');
    if (code) out.push('</code></pre>');
    return out.join('\n');
  }

  /* ---------- 元数据提取 ---------- */
  function extractMeta(raw, sourceType) {
    var meta = { title: '', summary: '' };
    if (sourceType === 'md') {
      var lines = String(raw).split('\n');
      meta.title = (lines.find(function (l) { return /^#\s+/.test(l); }) || '').replace(/^#\s+/, '').trim();
      meta.summary = (lines.find(function (l) { return l.trim() && !/^#|^```|^[-*>|]/.test(l.trim()); }) || '').trim().slice(0, 160);
      return meta;
    }
    var doc = new DOMParser().parseFromString(String(raw), 'text/html');
    meta.title = (doc.querySelector('title') && doc.querySelector('title').textContent.trim()) ||
                 (doc.querySelector('h1') && doc.querySelector('h1').textContent.trim()) || '';
    var desc = doc.querySelector('meta[name="description"]');
    meta.summary = desc ? desc.getAttribute('content').trim() : '';
    if (!meta.summary) {
      var ps = doc.querySelectorAll('p');
      for (var i = 0; i < ps.length; i++) {
        var t = ps[i].textContent.replace(/\s+/g, ' ').trim();
        if (t.length > 12) { meta.summary = t.slice(0, 160); break; }
      }
    }
    return meta;
  }

  /* ---------- ZIP（store / deflate-raw） ---------- */
  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持解压 deflate，请改用单文件 HTML 或上传未压缩的 zip');
    var ds;
    try { ds = new DecompressionStream('deflate-raw'); }
    catch (e) { throw new Error('当前浏览器不支持 deflate-raw 解压'); }
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function readZip(buffer) {
    var u8 = new Uint8Array(buffer), dv = new DataView(buffer), warnings = [], eocd = -1;
    var start = Math.max(0, u8.length - 65557);
    for (var i = u8.length - 22; i >= start; i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error('不是有效的 zip 文件（未找到目录结尾）');
    var count = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
    if (count > LIMIT.zipEntries) throw new Error('zip 条目超过 ' + LIMIT.zipEntries + ' 个上限');
    var files = {}, total = 0, dec = new TextDecoder();
    for (var n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip 中央目录损坏');
      var method = dv.getUint16(p + 10, true), comp = dv.getUint32(p + 20, true), uncomp = dv.getUint32(p + 24, true);
      var nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      var local = dv.getUint32(p + 42, true);
      var unixMode = (dv.getUint32(p + 38, true) >>> 16) & 0xF000;
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nl)).replace(/\\/g, '/');
      if (unixMode === 0xA000) { warnings.push('已忽略符号链接：' + name); p += 46 + nl + el + cl; continue; }
      var path = name.replace(/^\/+/, '');
      var parts = path.split('/');
      if (parts.some(function (s) { return s === '..' || s.indexOf(':') >= 0; }) || path.charAt(0) === '/') {
        warnings.push('已忽略不安全路径：' + name); p += 46 + nl + el + cl; continue;
      }
      if (path.charAt(path.length - 1) === '/') { p += 46 + nl + el + cl; continue; }
      total += uncomp;
      if (total > LIMIT.unzipTotal) throw new Error('解压后体积超过上限');
      if (dv.getUint32(local, true) !== 0x04034b50) { warnings.push('已忽略损坏条目：' + name); p += 46 + nl + el + cl; continue; }
      var lnl = dv.getUint16(local + 26, true), lel = dv.getUint16(local + 28, true);
      var raw = u8.subarray(local + 30 + lnl + lel, local + 30 + lnl + lel + comp);
      if (method === 0) files[path] = raw;
      else if (method === 8) files[path] = await inflateRaw(raw);
      else warnings.push('已忽略不支持压缩方式的条目：' + name);
      p += 46 + nl + el + cl;
    }
    if (!Object.keys(files).length) throw new Error('zip 中没有可用文件');
    return { files: files, warnings: warnings };
  }
  function mimeOf(path) {
    var ext = (path.split('.').pop() || '').toLowerCase();
    return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
             webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml',
             css: 'text/css', html: 'text/html', htm: 'text/html' }[ext] || 'application/octet-stream';
  }
  function dataUrl(bytes, mime) {
    var s = '', chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return 'data:' + mime + ';base64,' + btoa(s);
  }
  function normalizePath(base, ref) {
    var joined = (base ? base + '/' : '') + ref;
    var out = [];
    joined.split('/').forEach(function (part) {
      if (!part || part === '.') return;
      if (part === '..') out.pop(); else out.push(part);
    });
    return out.join('/');
  }
  function inlineAssets(raw, files, mainPath, warnings) {
    var base = mainPath.indexOf('/') >= 0 ? mainPath.slice(0, mainPath.lastIndexOf('/')) : '';
    var dec = new TextDecoder(), used = 0, skipped = [];
    // zip 内本地 CSS 转为 <style>（随后由净化器统一过滤）
    var out = raw.replace(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*>/gi, function (tag) {
      var m = tag.match(/href\s*=\s*["']([^"']+)["']/i);
      if (!m || /^(https?:|data:)/i.test(m[1])) { warnings.push('已移除外部样式表'); return ''; }
      var key = normalizePath(base, m[1]);
      var bytes = files[key];
      if (!bytes) { warnings.push('未找到本地样式：' + m[1]); return ''; }
      return '<style>' + dec.decode(bytes).replace(/<\/style/gi, '<\\/style') + '</style>';
    });
    out = out.replace(/(\b(?:src|href)\s*=\s*)(["'])([^"']+)\2/gi, function (all, pre, q, ref) {
      if (/^(https?:|data:|#|mailto:|\/\/)/i.test(ref)) return all;
      var key = normalizePath(base, ref.split('#')[0]);
      var bytes = files[key];
      if (!bytes) { skipped.push(ref); return all; }
      var mime = mimeOf(key);
      if (!/^image\/(png|jpe?g|gif|webp|avif|bmp)$/i.test(mime)) { skipped.push(ref); return all; }
      if (bytes.length > LIMIT.asset || used + bytes.length > LIMIT.inlineTotal) { skipped.push(ref); return all; }
      used += bytes.length;
      return pre + q + dataUrl(bytes, mime) + q;
    });
    if (skipped.length) warnings.push('已忽略无法内嵌的资源（' + skipped.length + ' 项，仅支持小体积图片与本地 CSS）');
    return out;
  }

  /* ---------- 文件入口 ---------- */
  async function parseFile(file) {
    var name = (file.name || '').toLowerCase();
    var warnings = [], sourceType, raw, mainPath = '', zipFiles = null;
    if (/\.(html|htm)$/.test(name)) {
      if (file.size > LIMIT.html) throw new Error('HTML 单文件超过 5 MB 上限');
      sourceType = 'html'; raw = await file.text();
    } else if (/\.(md|markdown)$/.test(name)) {
      if (file.size > LIMIT.md) throw new Error('Markdown 文件超过 2 MB 上限');
      sourceType = 'md'; raw = await file.text();
    } else if (/\.zip$/.test(name)) {
      if (file.size > LIMIT.zip) throw new Error('zip 文件超过 20 MB 上限');
      var z = await readZip(await file.arrayBuffer());
      zipFiles = z.files; warnings = warnings.concat(z.warnings);
      var htmlKeys = Object.keys(zipFiles).filter(function (k) { return /\.(html|htm)$/i.test(k) && !k.split('/').pop().startsWith('._'); });
      htmlKeys.sort(function (a, b) { return (a.split('/').pop() === 'index.html' ? -1 : 0) - (b.split('/').pop() === 'index.html' ? -1 : 0) || a.length - b.length; });
      var mdKeys = Object.keys(zipFiles).filter(function (k) { return /\.(md|markdown)$/i.test(k); });
      if (htmlKeys.length) { sourceType = 'html'; mainPath = htmlKeys[0]; }
      else if (mdKeys.length) { sourceType = 'md'; mainPath = mdKeys[0]; }
      else throw new Error('zip 中未找到 HTML 或 Markdown 主文件');
      raw = new TextDecoder().decode(zipFiles[mainPath]);
      if (sourceType === 'html') raw = inlineAssets(raw, zipFiles, mainPath, warnings);
    } else {
      throw new Error('仅支持 .html / .htm / .md / .markdown / .zip 文件');
    }
    var meta = extractMeta(raw, sourceType);
    var cleaned = cleanHtml(sourceType === 'md' ? markdown(raw) : raw);
    return {
      sourceType: sourceType, body: cleaned.html, styles: cleaned.styles,
      warnings: warnings.concat(cleaned.warnings),
      title: meta.title.slice(0, 120) || (file.name || '未命名').replace(/\.[^.]+$/, ''),
      summary: meta.summary.slice(0, 160), fileName: file.name
    };
  }

  /* ---------- 头像（仅接受常见位图，校验文件头后转 data URL） ---------- */
  function readImage(file) {
    var MIME = { 'image/png': [0x89, 0x50, 0x4E, 0x47], 'image/jpeg': [0xFF, 0xD8, 0xFF],
                 'image/gif': [0x47, 0x49, 0x46], 'image/webp': [0x52, 0x49, 0x46, 0x46] };
    if (!MIME[file.type]) return Promise.reject(new Error('头像仅支持 PNG / JPEG / GIF / WebP 图片'));
    if (file.size > 2 * 1024 * 1024) return Promise.reject(new Error('头像超过 2 MB 上限'));
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('头像读取失败')); };
      reader.onload = function () {
        var bytes = new Uint8Array(reader.result.slice(0, 12));
        var magic = MIME[file.type];
        for (var i = 0; i < magic.length; i++) {
          if (bytes[i] !== magic[i]) { reject(new Error('头像文件内容与扩展名不符')); return; }
        }
        resolve('data:' + file.type + ';base64,' + btoa((function () {
          var s = '', arr = new Uint8Array(reader.result), chunk = 0x8000;
          for (var j = 0; j < arr.length; j += chunk) s += String.fromCharCode.apply(null, arr.subarray(j, j + chunk));
          return s;
        })()));
      };
      reader.readAsArrayBuffer(file);
    });
  }

  window.Sanitize = {
    LIMIT: LIMIT, esc: esc, cleanHtml: cleanHtml, srcdoc: srcdoc,
    markdown: markdown, extractMeta: extractMeta, readZip: readZip,
    parseFile: parseFile, filterCss: filterCss, readImage: readImage
  };
})();
