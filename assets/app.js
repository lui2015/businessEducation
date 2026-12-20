/* ============================================================
   应用路由与视图
   ============================================================ */
(function () {
  var D = window.BIZ_DATA, S = window.Store, Z = window.Sanitize;
  var app = document.getElementById('app');
  var esc = Z.esc;
  var uploadDraft = null;   // 上传/编辑草稿（会话内）
  var mentorDraft = null;   // 跟谁学表单草稿（会话内）
  var calcState = null;

  /* ---------------- 通用工具 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function stage(id) { return D.stages.filter(function (s) { return s.id === id; })[0] || { name: '其他', question: '' }; }
  function fw(id) { return D.frameworks.filter(function (f) { return f.id === id; })[0]; }
  function path(id) { return D.paths.filter(function (p) { return p.id === id; })[0]; }
  function date(iso) { try { return String(iso).slice(0, 10); } catch (e) { return ''; } }
  function plain(html) { var d = new DOMParser().parseFromString(String(html || ''), 'text/html'); return (d.body.textContent || '').replace(/\s+/g, ' ').trim(); }
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(t._timer); t._timer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  function chips(list, active, hrefFn) {
    return `<div class="chip-row">${list.map(function (x) {
      return `<a class="chip ${x.value === active ? 'active' : ''}" href="${esc(hrefFn(x.value))}">${esc(x.label)}</a>`;
    }).join('')}</div>`;
  }
  function statusChip(c) {
    var map = { published: '已发布', pending: '待审核', draft: '草稿', 'taken-down': '已下架' };
    return `<span class="status status-${esc(c.status)}">${map[c.status] || c.status}</span>`;
  }
  function stageChip(id) { return `<span class="chip tag-2">${esc(stage(id).name)}</span>`; }
  function frameworkLinks(ids) {
    if (!ids || !ids.length) return '<span class="muted small">暂未归类</span>';
    return `<div class="chip-row">${ids.map(function (id) {
      var f = fw(id); return f ? `<a class="chip" href="#/frameworks/${esc(id)}">${esc(f.name)}</a>` : '';
    }).join('')}</div>`;
  }
  function nodeInfo(n) {
    if (n.type === 'framework') { var f = fw(n.ref); return f ? { title: f.name, href: '#/frameworks/' + f.id, desc: f.oneLine, label: '框架' } : null; }
    if (n.type === 'content' || n.type === 'case') { var c = S.getContent(n.ref); return c ? { title: c.title, href: '#/contents/' + c.id, desc: c.summary, label: n.type === 'case' ? '案例' : '文章' } : null; }
    return { title: n.ref === 'canvas' ? '填写商业模式画布' : '算一次单位经济', href: '#/tools/' + n.ref, desc: n.note || '动手产出一份可保存的实操成果', label: '实操' };
  }
  function empty(text, href, label) {
    return `<div class="card" style="text-align:center;padding:34px"><p class="muted">${esc(text)}</p>${href ? `<a class="btn btn-primary" href="${esc(href)}">${esc(label)}</a>` : ''}</div>`;
  }
  function cardFramework(f) {
    return `<a class="card card-hover card-outlined" href="#/frameworks/${esc(f.id)}">
      <div class="spread" style="margin-bottom:8px">${stageChip(f.stage)}<span class="badge-num">${f.minutes} min · ${esc(f.difficulty)}</span></div>
      <h3>${esc(f.name)} ${S.isLearned(f.id) ? '<span class="chip">已学</span>' : ''}</h3>
      <p class="muted small" style="margin:0">${esc(f.oneLine)}</p></a>`;
  }
  function cardContent(c) {
    return `<a class="list-item" href="#/contents/${esc(c.id)}">
      <div class="li-main"><b>${esc(c.title)} ${c.kind === 'user' ? statusChip(c) : ''}</b>
        <div class="li-sub">${esc(c.summary || plain(c.body).slice(0, 100))}</div>
        <div class="chip-row" style="margin-top:8px"><span class="chip tag-2">${c.isCase ? '案例' : c.sourceType === 'md' ? 'Markdown' : c.sourceType === 'html' ? 'HTML' : '文章'}</span>
        ${(c.frameworkIds || []).slice(0, 2).map(function (id) { return `<span class="chip">${esc(fw(id) ? fw(id).name : id)}</span>`; }).join('')}</div>
      </div><span class="badge-num nowrap">${esc(date(c.createdAt))}</span></a>`;
  }
  function safeAvatar(src) {
    return /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(String(src || '')) ? src : '';
  }
  function avatarHtml(m, size) {
    var src = safeAvatar(m.avatar);
    var initial = String(m.name || '?').replace(/[\s··]/g, '').slice(0, 1) || '?';
    return `<div class="mentor-avatar ${size === 'xl' ? 'mentor-avatar-xl' : size === 'lg' ? 'mentor-avatar-lg' : ''}" aria-hidden="true">${src ? `<img src="${esc(src)}" alt="">` : esc(initial)}</div>`;
  }
  function cardMentor(m) {
    return `<a class="card card-hover card-outlined mentor-card" href="#/mentors/${esc(m.id)}">
      ${avatarHtml(m, 'lg')}<h3>${esc(m.name)}</h3>
      <p class="muted small">${esc(m.title || '商业知识分享者')}</p>
      <div class="chip-row" style="justify-content:center"><span class="chip">${(m.docs || []).length} 份文档</span>
      ${m.builtin ? '<span class="chip tag-2">内置示例</span>' : ''}</div></a>`;
  }

  /* ---------------- 首页 ---------------- */
  function homeView() {
    var pub = S.publishedContents();
    var recents = pub.slice().sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0, 5);
    var recFws = ['bmc', 'model-types', 'unit-economics', 'lean-canvas', 'aarrr', 'moat'].map(fw);
    return `
    <section class="hero">
      <div class="eyebrow">Personal Business School · 系统学，动手做</div>
      <h1>把生意看懂，再把生意做出来</h1>
      <p>用主流商业知识框架搭骨架，用真实案例和实操模板练手，把你自己的 HTML 笔记归档进来——一个能持续生长的个人商学院。</p>
      <div class="btn-row"><a class="btn btn-primary" href="#/paths">从一条学习路径开始 →</a><a class="btn" href="#/frameworks">浏览框架图谱</a></div>
      <div class="hero-stats">
        <div><b>${D.frameworks.length}</b><span>知识框架</span></div>
        <div><b>${D.cases.length}</b><span>真实案例</span></div>
        <div><b>${D.paths.length}</b><span>学习路径</span></div>
        <div><b>2</b><span>可切换风格</span></div>
      </div>
    </section>

    <section class="section">
      <div class="section-head"><div><h2>按做生意的顺序学</h2><p>不是名词列表，是一条从看懂到放大的链路</p></div><a class="btn btn-sm" href="#/frameworks?view=graph">查看图谱</a></div>
      <div class="stage-strip">${D.stages.map(function (s) {
        var n = D.frameworks.filter(function (f) { return f.stage === s.id; }).length;
        return `<a class="stage-cell" href="#/frameworks?stage=${esc(s.id)}"><span class="num">0${s.order} / ${n} 个框架</span><b>${esc(s.name)}</b><small>${esc(s.question)}</small></a>`;
      }).join('')}</div>
    </section>

    <section class="section">
      <div class="section-head"><div><h2>选一条路径走完</h2><p>每个节点都是框架、案例或一次动手实操</p></div><a class="btn btn-sm" href="#/paths">全部路径</a></div>
      <div class="grid grid-2">${D.paths.map(function (p) {
        var pr = S.pathProgress(p);
        return `<a class="card card-hover card-outlined" href="#/paths/${esc(p.id)}">
          <div class="spread"><span class="chip">${esc(p.level)}</span><span class="badge-num">${p.nodes.length} 节点 · ${p.minutes} min</span></div>
          <h3>${esc(p.title)}</h3><p class="muted small">${esc(p.summary)}</p>
          <div class="progress"><i style="width:${pr.pct}%"></i></div>
          <div class="progress-label" style="margin-top:6px">已完成 ${pr.done}/${pr.total}</div></a>`;
      }).join('')}</div>
    </section>

    <section class="section">
      <div class="section-head"><div><h2>从这 6 个框架开始</h2><p>覆盖画布、收入模式、算账、增长与壁垒</p></div><a class="btn btn-sm" href="#/frameworks">全部框架</a></div>
      <div class="grid grid-3">${recFws.map(cardFramework).join('')}</div>
    </section>

    <div class="layout">
      <section class="section" style="margin-top:0">
        <div class="section-head"><div><h2>最近内容</h2><p>内置文章、案例与已公开的用户内容</p></div><a class="btn btn-sm" href="#/contents">内容中心</a></div>
        <div class="list">${recents.map(cardContent).join('')}</div>
      </section>
      <aside class="stack" style="padding-top:34px">
        <div class="aside-card">
          <div class="panel-title">两种心情，一套知识</div>
          <p class="muted small">当前风格：<b>${S.state.theme === 'cyber' ? '赛博朋克' : '漫画清新风'}</b>。主题只换外观，内容与进度不变。</p>
          <button class="btn btn-sm btn-primary" data-action="toggle-theme">切换到${S.state.theme === 'cyber' ? '漫画清新风' : '赛博朋克'}</button>
        </div>
        <div class="aside-card">
          <div class="panel-title">把你的资料放进来</div>
          <p class="muted small">支持 HTML（含 zip 资源包）与 Markdown，上传后绑定到框架节点，形成自己的知识库。</p>
          <a class="btn btn-sm" href="#/upload">去上传 →</a>
        </div>
        <div class="notice">内容仅用于学习交流，不构成商业、投资或财务建议。</div>
      </aside>
    </div>`;
  }

  /* ---------------- 框架库 / 图谱 ---------------- */
  function frameworksView(q) {
    var st = q.get('stage') || '', graph = q.get('view') === 'graph';
    var list = D.frameworks.filter(function (f) { return !st || f.stage === st; });
    var filterChips = chips([{ value: '', label: '全部 ' + D.frameworks.length }].concat(D.stages.map(function (s) {
      return { value: s.id, label: s.name + ' ' + D.frameworks.filter(function (f) { return f.stage === s.id; }).length };
    })), st, function (v) { return '#/frameworks' + (v ? '?stage=' + v : '') + (graph ? (v ? '&' : '?') + 'view=graph' : ''); });
    var body;
    if (graph) {
      body = `<div class="graph"><div class="graph-row">${D.stages.map(function (s) {
        return `<div class="graph-col"><div class="graph-title">0${s.order} · ${esc(s.name)} <span class="muted">(${esc(s.question)})</span></div>
          ${D.frameworks.filter(function (f) { return f.stage === s.id; }).map(function (f) {
            return `<a class="graph-node" href="#/frameworks/${esc(f.id)}">${esc(f.name)}</a>`;
          }).join('')}</div>`;
      }).join('')}</div></div><p class="muted small" style="margin-top:10px">图谱按 §5.2 的阶段分层组织；点击节点进入框架详情。节点关系在详情页的「关联框架」中体现。</p>`;
    } else {
      body = `<div class="grid grid-3">${list.map(cardFramework).join('')}</div>`;
    }
    return `<div class="section-head" style="margin-top:26px"><div><h1>框架库</h1><p>${D.frameworks.length} 个主流商业知识框架，按「认知 → 设计 → 验证 → 增长 → 经营」组织</p></div>
      <div class="btn-row"><a class="btn btn-sm ${graph ? 'btn-primary' : ''}" href="#/frameworks${st ? '?stage=' + esc(st) : ''}${graph ? '' : (st ? '&' : '?') + 'view=graph'}">${graph ? '当前：图谱' : '图谱视图'}</a>
      <a class="btn btn-sm ${graph ? '' : 'btn-primary'}" href="#/frameworks${st ? '?stage=' + esc(st) : ''}">列表视图</a></div></div>
      <div style="margin-bottom:18px">${filterChips}</div>${body}`;
  }

  function frameworkView(id) {
    var f = fw(id);
    if (!f) return notFound();
    var relatedCases = (f.caseIds || []).map(function (cid) { return S.getContent(cid); }).filter(Boolean);
    var relatedContents = S.allContents().filter(function (c) {
      return (c.frameworkIds || []).indexOf(id) >= 0 && !relatedCases.some(function (rc) { return rc.id === c.id; });
    }).slice(0, 6);
    var steps = S.getArtifact('steps:' + id) || {};
    var tpl = f.template;
    var tplHtml = tpl.type === 'generic'
      ? `<div class="notice">该框架配有可保存的填写模板，填完会自动存到「我的 → 实操成果」。</div>
         <div class="stack" style="margin-top:14px">${tpl.fields.map(function (fld, i) {
           return `<div class="field"><label>${esc(fld[0])}</label><span class="hint">${esc(fld[1])}</span>
             <textarea data-generic-field="${esc(id)}" data-index="${i}" placeholder="写下你的答案…">${esc((steps['g' + i]) || '')}</textarea></div>`;
         }).join('')}</div><button class="btn btn-primary btn-sm" data-action="save-generic" data-id="${esc(id)}">保存模板</button>`
      : `<div class="notice">该框架配套专门的实操工具，填写结果会自动保存。</div>
         <a class="btn btn-primary" href="#/tools/${tpl.type === 'unit' ? 'unit' : 'canvas'}">打开${tpl.type === 'unit' ? '单位经济计算器' : '商业模式画布'} →</a>`;
    return `<div style="margin-top:22px"><a class="muted small" href="#/frameworks">← 返回框架库</a></div>
    <div class="spread" style="margin:12px 0 20px">
      <div><div class="chip-row" style="margin-bottom:8px">${stageChip(f.stage)}<span class="chip tag-2">${esc(f.difficulty)}</span><span class="chip tag-2">约 ${f.minutes} 分钟</span></div>
        <h1 style="margin:0">${esc(f.name)}</h1><p class="muted" style="margin:6px 0 0">${esc(f.oneLine)}</p></div>
      <div class="btn-row">
        <button class="btn btn-sm" data-action="favorite" data-id="${esc(f.id)}">${S.isFavorite(f.id) ? '★ 已收藏' : '☆ 收藏'}</button>
        <button class="btn btn-sm ${S.isLearned(f.id) ? 'btn-primary' : ''}" data-action="learned" data-id="${esc(f.id)}">${S.isLearned(f.id) ? '✓ 已学' : '标记已学'}</button>
      </div>
    </div>
    <div class="layout">
      <div class="stack">
        <div class="card">
          <div class="panel-title">什么时候用 / 什么时候别用</div>
          <p><b>适合：</b>${esc(f.whenToUse)}</p><p style="margin:0"><b>不适合：</b>${esc(f.whenNot)}</p>
        </div>
        <div class="card"><div class="panel-title">核心要素（${f.elements.length}）</div>
          <div class="table-wrap"><table class="table"><thead><tr><th style="width:22%">要素</th><th>解释</th><th style="width:34%">示例</th></tr></thead>
          <tbody>${f.elements.map(function (e) { return `<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.desc)}</td><td class="muted">${esc(e.example)}</td></tr>`; }).join('')}</tbody></table></div></div>
        <div class="card"><div class="panel-title">使用步骤</div><ol>${f.steps.map(function (s) { return `<li style="margin-bottom:6px">${esc(s)}</li>`; }).join('')}</ol></div>
        <div class="card"><div class="panel-title">输入 / 输出模板</div>${tplHtml}</div>
        <div class="card"><div class="panel-title">常见误区</div><ul style="margin:0">${f.misconceptions.map(function (m) { return `<li style="margin-bottom:6px">${esc(m)}</li>`; }).join('')}</ul></div>
        <div class="card"><div class="panel-title">真实案例</div>
          ${relatedCases.length ? `<div class="list">${relatedCases.map(cardContent).join('')}</div>` : '<p class="muted small">编写中</p>'}</div>
        <div class="card"><div class="panel-title">关联内容</div>
          ${relatedContents.length ? `<div class="list">${relatedContents.map(cardContent).join('')}</div>` : '<p class="muted small">还没有用户内容绑定到此框架。<a href="#/upload">上传一篇 →</a></p>'}</div>
        <div class="notice">学习用途，不构成商业、投资或财务建议。</div>
      </div>
      <aside class="stack">
        <div class="aside-card"><div class="panel-title">关联框架</div><div class="chip-row">${f.related.map(function (r) {
          return fw(r) ? `<a class="chip" href="#/frameworks/${esc(r)}">${esc(fw(r).name)}</a>` : '';
        }).join('')}</div></div>
        <div class="aside-card"><div class="panel-title">别名 / 检索词</div><div class="chip-row">${f.aliases.map(function (a) { return `<a class="chip tag-2" href="#/search?q=${encodeURIComponent(a)}">${esc(a)}</a>`; }).join('')}</div></div>
        <div class="aside-card"><div class="panel-title">所在阶段</div>
          <p class="small">${esc(stage(f.stage).name)} · ${esc(stage(f.stage).question)}</p>
          <a class="btn btn-sm" href="#/frameworks?stage=${esc(f.stage)}">看同阶段框架</a></div>
        <div class="aside-card"><div class="panel-title">五个阶段</div><div class="stack">${D.stages.map(function (s) {
          return `<a class="muted small" href="#/frameworks?stage=${esc(s.id)}">0${s.order} ${esc(s.name)} →</a>`;
        }).join('')}</div></div>
      </aside>
    </div>`;
  }

  /* ---------------- 学习路径 ---------------- */
  function pathsView() {
    return `<div class="section-head" style="margin-top:26px"><div><h1>学习路径</h1><p>把框架、文章、案例与实操串成一条可以走完的路线</p></div></div>
      <div class="grid grid-2">${D.paths.map(function (p) {
        var pr = S.pathProgress(p);
        return `<div class="card card-outlined"><div class="spread"><span class="chip">${esc(p.level)}</span><span class="badge-num">${p.minutes} min</span></div>
          <h3>${esc(p.title)}</h3><p class="muted small">${esc(p.summary)}</p>
          <div class="progress"><i style="width:${pr.pct}%"></i></div><p class="progress-label">已完成 ${pr.done}/${pr.total}（${pr.pct}%）</p>
          <a class="btn btn-primary btn-sm" href="#/paths/${esc(p.id)}">${pr.done ? '继续学习' : '开始学习'} →</a></div>`;
      }).join('')}</div>
      <div class="notice" style="margin-top:20px">进度保存在本地档案中；勾选节点即可更新，换设备登录同一档案后可同步到导出的备份。</div>`;
  }
  function pathView(id) {
    var p = path(id); if (!p) return notFound();
    var pr = S.pathProgress(p);
    return `<div style="margin-top:22px"><a class="muted small" href="#/paths">← 返回路径列表</a></div>
      <div class="section-head" style="margin-top:14px"><div><h1>${esc(p.title)}</h1><p>${esc(p.summary)}</p></div><span class="chip">${esc(p.level)}</span></div>
      <div class="card" style="margin-bottom:22px"><div class="spread" style="margin-bottom:8px"><b>学习进度</b><span class="progress-label">${pr.done}/${pr.total} · ${pr.pct}%</span></div>
        <div class="progress"><i style="width:${pr.pct}%"></i></div></div>
      <div class="layout"><div class="timeline">${p.nodes.map(function (n, i) {
        var info = nodeInfo(n), done = S.isDone(p.id, i);
        return `<div class="tl-item"><div class="tl-rail"><div class="tl-dot ${done ? 'done' : ''}">${done ? '✓' : i + 1}</div>${i < p.nodes.length - 1 ? '<div class="tl-line"></div>' : ''}</div>
          <div class="tl-body"><div class="card" style="padding:14px 16px"><div class="spread">
            <div><span class="chip tag-2">${esc(info ? info.label : '节点')}</span> <b>${esc(info ? info.title : n.ref)}</b>
              <div class="muted small">${esc(n.note || (info ? info.desc : ''))}</div></div>
            <div class="btn-row"><a class="btn btn-sm" href="${esc(info ? info.href : '#/paths')}">进入</a>
              <button class="btn btn-sm ${done ? 'btn-primary' : ''}" data-action="toggle-node" data-path="${esc(p.id)}" data-index="${i}">${done ? '✓ 已完成' : '标记完成'}</button></div>
          </div></div></div></div>`;
      }).join('')}</div>
      <aside class="stack"><div class="aside-card"><div class="panel-title">路径说明</div>
        <p class="muted small">节点可跳读；标记完成后自动记录进度。实操节点会打开工具，成果保存在「我的 → 实操成果」。</p></div>
        <div class="aside-card"><div class="panel-title">建议节奏</div><p class="muted small">共 ${p.nodes.length} 个节点，约 ${p.minutes} 分钟。每天 2–3 个节点，学完立刻用画布或计算器做一遍。</p>
        <a class="btn btn-sm" href="#/tools">打开实操工具</a></div></aside></div>`;
  }

  /* ---------------- 内容中心 / 阅读 ---------------- */
  function contentsView(q) {
    var type = q.get('type') || 'all', fwFilter = q.get('framework') || '';
    var all = S.allContents().filter(function (c) { return S.canView(c); });
    var list = all.filter(function (c) {
      if (type === 'case' && !c.isCase) return false;
      if (type === 'article' && !(c.kind === 'official' && c.sourceType === 'article')) return false;
      if (type === 'user' && c.kind !== 'user') return false;
      if (fwFilter && (c.frameworkIds || []).indexOf(fwFilter) < 0) return false;
      return true;
    });
    var filters = [{ value: 'all', label: '全部 ' + all.length }, { value: 'article', label: '内置文章' },
                   { value: 'case', label: '案例 ' + D.cases.length }, { value: 'user', label: '我上传的' }];
    return `<div class="section-head" style="margin-top:26px"><div><h1>内容中心</h1><p>官方文章、案例拆解与你上传的资料，统一挂载到框架节点</p></div>
      <a class="btn btn-primary btn-sm" href="#/upload">+ 上传内容</a></div>
      <div class="stack" style="margin-bottom:18px">${chips(filters, type, function (v) { return '#/contents' + (v === 'all' ? '' : '?type=' + v); })}
      <div class="row"><label class="small muted" for="fw-filter">按框架筛选</label>
        <select id="fw-filter" style="max-width:260px"><option value="">全部框架</option>
        ${D.frameworks.map(function (f) { return `<option value="${esc(f.id)}" ${fwFilter === f.id ? 'selected' : ''}>${esc(stage(f.stage).name)} · ${esc(f.name)}</option>`; }).join('')}</select></div></div>
      ${list.length ? `<div class="list">${list.map(cardContent).join('')}</div>` : empty('这里还没有内容，先上传一篇自己的资料吧。', '#/upload', '去上传')}`;
  }
  function contentView(id) {
    var c = S.getContent(id);
    if (!c) return notFound();
    if (!S.canView(c)) return `<div class="section" style="margin-top:40px">${empty('这是仅自己可见的内容，请先创建本地学习档案。', '#/settings', '去设置')}</div>`;
    var isUser = c.kind === 'user';
    var toc = [];
    if (!isUser) {
      var doc = new DOMParser().parseFromString(c.body, 'text/html');
      $$('h2', doc).forEach(function (h, i) { var hid = 'sec-' + i; h.id = hid; toc.push({ id: hid, text: h.textContent }); });
      c = Object.assign({}, c, { body: doc.body.innerHTML });
    }
    var notes = S.state.notes.filter(function (n) { return n.contentId === id; });
    return `<div style="margin-top:22px"><a class="muted small" href="#/contents">← 返回内容中心</a></div>
      <div class="spread" style="margin:12px 0 18px"><div>
        <div class="chip-row" style="margin-bottom:8px">${isUser ? statusChip(c) : '<span class="chip">官方内容</span>'}
          <span class="chip tag-2">${c.isCase ? '案例' : c.sourceType === 'md' ? 'Markdown' : c.sourceType === 'html' ? 'HTML' : '文章'}</span>
          <span class="chip tag-2">${c.visibility === 'public' ? '公开' : '仅自己可见'}</span></div>
        <h1 style="margin:0">${esc(c.title)}</h1><p class="muted small" style="margin:6px 0 0">${esc(c.author)} · ${esc(date(c.createdAt))} · 约 ${c.minutes || 6} 分钟${c.license ? ' · ' + esc(c.license) : ''}</p>
      </div><div class="btn-row"><button class="btn btn-sm" data-action="favorite" data-id="${esc(id)}">${S.isFavorite(id) ? '★ 已收藏' : '☆ 收藏'}</button>
        ${isUser ? `<a class="btn btn-sm" href="#/upload?edit=${esc(id)}">编辑</a>` : ''}</div></div>
      <div class="layout">
        <div class="stack">
          <div class="progress" style="height:6px"><i id="read-progress" style="width:0%"></i></div>
          ${c.summary ? `<div class="notice">${esc(c.summary)}</div>` : ''}
          ${isUser ? `<iframe class="user-frame" title="${esc(c.title)}" sandbox="allow-same-origin" data-user-content="${esc(id)}"></iframe>
            <p class="muted small">用户 HTML 在 sandbox iframe 中渲染：脚本禁用、CSS 作用域隔离、外部图片降级为占位图；预览与发布使用同一管线。</p>`
            : `<article class="reader"><div class="prose">${c.body}</div></article>`}
          <div class="card"><div class="panel-title">我的笔记</div>
            ${S.isLoggedIn() ? `<form data-form="note" data-id="${esc(id)}"><div class="field"><label>摘录（可选）</label><input type="text" name="quote" placeholder="选中或记下一句关键内容"></div>
              <div class="field"><label>笔记</label><textarea name="body" placeholder="这条内容和哪个框架有关？能用在自己的项目哪里？"></textarea></div>
              <button class="btn btn-primary btn-sm" type="submit">添加笔记</button></form>` : '<p class="muted small">创建本地学习档案后可添加笔记。</p>'}
            <div class="stack" style="margin-top:14px">${notes.map(function (n) {
              return `<div class="note-item"><div>${n.quote ? `<i>${esc(n.quote)}</i><br>` : ''}${esc(n.body)}</div>
                <div class="spread"><span class="muted small">${esc(date(n.at))}</span><button class="btn btn-sm btn-danger" data-action="del-note" data-id="${esc(n.id)}">删除</button></div></div>`;
            }).join('') || '<p class="muted small">暂无笔记</p>'}</div></div>
        </div>
        <aside class="stack">
          ${toc.length ? `<div class="aside-card"><div class="panel-title">目录</div><div class="toc">${toc.map(function (t) { return `<a href="#${esc(t.id)}">${esc(t.text)}</a>`; }).join('')}</div></div>` : ''}
          <div class="aside-card"><div class="panel-title">涉及的框架</div>${frameworkLinks(c.frameworkIds)}
            ${(c.frameworkIds || []).length ? `<div style="margin-top:12px"><a class="btn btn-sm" href="#/frameworks/${esc(c.frameworkIds[0])}">打开框架详情 →</a></div>` : ''}</div>
          <div class="aside-card"><div class="panel-title">标签</div><div class="chip-row">${(c.tags || []).map(function (t) { return `<span class="chip tag-2">${esc(t)}</span>`; }).join('') || '<span class="muted small">无</span>'}</div></div>
          ${isUser ? `<div class="aside-card"><div class="panel-title">版本与状态</div>
            <p class="muted small">v${c.version || 1} · ${esc(c.status)} · ${esc(c.license || '未标注')}</p>
            <div class="stack">${S.versionsOf(c.id).map(function (v) {
              return `<div class="spread"><span class="small">v${v.version} · ${esc(date(v.at))}</span><button class="btn btn-sm" data-action="rollback" data-id="${esc(c.id)}" data-version="${esc(v.id)}">回滚</button></div>`;
            }).join('')}</div></div>` : ''}
          <div class="notice">内容仅用于学习交流，不构成商业、投资或财务建议。</div>
        </aside>
      </div>`;
  }

  /* ---------------- 上传 ---------------- */
  function uploadView(q) {
    var editId = q.get('edit');
    if (editId && (!uploadDraft || uploadDraft.editId !== editId)) {
      var c = S.getContent(editId);
      if (c && c.kind === 'user') uploadDraft = {
        sourceType: c.sourceType, body: c.body, styles: c.styles || [], warnings: [],
        title: c.title, summary: c.summary, fileName: '', editId: c.id,
        frameworkIds: (c.frameworkIds || []).slice(), tags: (c.tags || []).slice(),
        visibility: c.visibility, license: c.license || '原创'
      };
    }
    var d = uploadDraft;
    var loginNotice = S.isLoggedIn() ? '' : `<div class="notice warn">当前是游客状态。上传与保存需要本地学习档案，<a href="#/settings"><b>去设置创建</b></a>（本地演示账号，不做服务端鉴权）。</div>`;
    var form = d ? `
      <div class="card" style="margin-top:20px"><div class="panel-title">2 · 补全元数据</div>
        <div class="form-grid">
          <div class="field"><label>标题 *</label><input type="text" id="up-title" value="${esc(d.title)}" maxlength="120"></div>
          <div class="field"><label>标签（逗号分隔）</label><input type="text" id="up-tags" value="${esc((d.tags || []).join(', '))}" placeholder="增长, 案例拆解"></div>
        </div>
        <div class="field"><label>摘要</label><textarea id="up-summary" style="min-height:60px" maxlength="160" placeholder="一句话说明这份内容讲了什么">${esc(d.summary)}</textarea></div>
        <div class="field"><label>绑定框架（最多 5 个，至少建议 1 个）</label>
          <div style="max-height:210px;overflow:auto;border:var(--border-soft);border-radius:var(--radius-sm);padding:12px">
          ${D.stages.map(function (s) {
            return `<div style="margin-bottom:10px"><b class="small">${esc(s.name)}</b><div class="chip-row" style="margin-top:6px">
              ${D.frameworks.filter(function (f) { return f.stage === s.id; }).map(function (f) {
                return `<label class="chip" style="cursor:pointer"><input type="checkbox" data-fw-check="${esc(f.id)}" ${(d.frameworkIds || []).indexOf(f.id) >= 0 ? 'checked' : ''}> ${esc(f.name)}</label>`;
              }).join('')}</div></div>`;
          }).join('')}</div></div>
        <div class="form-grid">
          <div class="field"><label>可见性</label><select id="up-visibility">
            <option value="private" ${d.visibility !== 'public' ? 'selected' : ''}>仅自己可见（默认）</option>
            <option value="public" ${d.visibility === 'public' ? 'selected' : ''}>公开（需管理员审核）</option></select></div>
          <div class="field"><label>来源与授权</label><select id="up-license">
            ${['原创', '转载（已获授权）', 'CC BY', 'CC BY-SA', '其他'].map(function (x) { return `<option ${d.license === x ? 'selected' : ''}>${x}</option>`; }).join('')}</select></div>
        </div>
        <label class="check" style="margin-bottom:16px"><input type="checkbox" id="up-consent" ${d.editId ? 'checked' : ''}>
          <span>我确认有权上传并发布此内容，且已标注来源；不含侵犯他人权益或违规的内容。</span></label>
        ${d.warnings && d.warnings.length ? `<div class="notice warn"><b>解析与清洗提示（${d.warnings.length}）</b><ul style="margin:8px 0 0">${d.warnings.map(function (w) { return `<li>${esc(w)}</li>`; }).join('')}</ul></div>` : '<div class="notice">解析通过，未发现需要拦截的内容。</div>'}
      </div>
      <div class="card" style="margin-top:20px"><div class="spread" style="margin-bottom:12px"><div class="panel-title" style="margin:0">3 · 预览（与发布使用同一渲染器）</div><span class="badge-num">${esc(d.fileName || ('v' + (d.version || 1)))}</span></div>
        <iframe class="user-frame" title="内容预览" sandbox="allow-same-origin" data-upload-preview></iframe>
        <div class="btn-row" style="margin-top:16px">
          <button class="btn btn-primary" data-action="publish-upload">${d.editId ? '保存新版本并发布' : '发布内容'}</button>
          <button class="btn" data-action="draft-upload">保存草稿</button>
          <button class="btn btn-ghost" data-action="reset-upload">重新选择文件</button>
        </div>
      </div>` : '';
    return `<div class="section-head" style="margin-top:26px"><div><h1>${d && d.editId ? '编辑内容' : '上传商业知识内容'}</h1>
      <p>支持 .html / .htm / .md / .markdown / .zip（可含 assets 目录），绑定框架后进入你的知识库</p></div>
      <a class="btn btn-sm" href="#/contents">查看内容中心</a></div>
      ${loginNotice}
      <div class="card"><div class="panel-title">1 · 选择文件</div>
        <div class="dropzone" id="dropzone" data-file-input="#up-file"><span class="dz-icon">⇪</span><b>拖拽文件到这里，或点击选择</b>
          <p>单文件 HTML ≤ 5 MB · Markdown ≤ 2 MB · zip ≤ 20 MB / 200 条目</p>
          <input type="file" id="up-file" accept=".html,.htm,.md,.markdown,.zip" style="display:none">
          <button class="btn btn-sm" data-action="pick-file">选择文件</button>
        </div>
        <div class="notice" style="margin-top:14px">安全规则：白名单净化、移除脚本与事件属性、外部图片降级为占位图、CSS 作用域隔离、iframe sandbox + CSP；zip 路径规范化，防止 <span class="mono">../</span> 越权。</div>
      </div>${form}`;
  }

  function collectUploadForm() {
    var ids = $$('[data-fw-check]:checked').map(function (el) { return el.dataset.fwCheck; }).slice(0, 5);
    return {
      title: $('#up-title').value.trim(), summary: $('#up-summary').value.trim(),
      tags: $('#up-tags').value.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 8),
      frameworkIds: ids, visibility: $('#up-visibility').value, license: $('#up-license').value,
      consent: $('#up-consent').checked
    };
  }

  /* ---------------- 实操工具 ---------------- */
  function toolsView(which) {
    if (which === 'canvas') return canvasView();
    if (which === 'unit') return unitView();
    return `<div class="section-head" style="margin-top:26px"><div><h1>实操工具</h1><p>把框架变成一份可以保存、可以导出的成果</p></div></div>
      <div class="grid grid-2">${[['canvas', '商业模式画布', '9 个格子填一遍，自动保存到本地成果，可导出 Markdown'],
        ['unit', '单位经济计算器', '算 LTV、LTV/CAC、回本周期与盈亏平衡销量']].map(function (t) {
        var a = S.getArtifact(t[0]);
        return `<a class="card card-hover card-outlined" href="#/tools/${t[0]}"><h3>${t[1]}</h3><p class="muted small">${t[2]}</p>
          <span class="chip ${a ? '' : 'tag-2'}">${a ? '已有保存的成果' : '尚未开始'}</span></a>`;
      }).join('')}</div>`;
  }
  var CANVAS_FIELDS = ['客户细分', '价值主张', '渠道通路', '客户关系', '关键活动', '关键资源', '重要伙伴', '成本结构', '收入来源'];
  function canvasView() {
    var a = (S.getArtifact('canvas') || {}).data || {};
    return `<div style="margin-top:22px"><a class="muted small" href="#/tools">← 返回工具列表</a></div>
      <div class="section-head" style="margin-top:14px"><div><h1>商业模式画布</h1><p>用 9 个格子说清一门生意（对应框架：商业模式画布）</p></div>
        <div class="btn-row"><button class="btn btn-primary btn-sm" data-action="save-canvas">保存成果</button>
        <button class="btn btn-sm" data-action="export-canvas">导出 Markdown</button></div></div>
      <div class="canvas-grid">${CANVAS_FIELDS.map(function (f, i) {
        return `<div class="canvas-cell"><label>${i + 1}. ${esc(f)}</label><textarea data-canvas="${i}" placeholder="写下你的假设…">${esc(a[i] || '')}</textarea></div>`;
      }).join('')}</div>
      <div class="notice" style="margin-top:18px">提示：先写「客户细分」与「价值主张」，再填交付侧，最后用「成本结构」与「收入来源」检查两侧是否闭合。结果仅为思考草稿，不构成财务建议。</div>`;
  }
  function calcValues() {
    var g = function (id) { var el = $('#' + id); return el ? parseFloat(el.value) : NaN; };
    return { price: g('c-price'), gm: g('c-gm'), cac: g('c-cac'), churn: g('c-churn'), freq: g('c-freq'), fixed: g('c-fixed') };
  }
  function calcHtml(v) {
    var errs = [];
    ['price', 'gm', 'cac', 'churn', 'freq', 'fixed'].forEach(function (k) { if (isNaN(v[k])) errs.push('请填满所有数字'); });
    if (errs.length) return `<div class="notice warn">${errs[0]}（空值、负数与非数字都不会参与计算）</div>`;
    if (v.price < 0 || v.cac < 0 || v.freq < 0 || v.fixed < 0) return '<div class="notice warn">输入不能为负数</div>';
    if (v.gm < 0 || v.gm > 100) return '<div class="notice warn">毛利率需在 0–100 之间</div>';
    if (v.churn <= 0 || v.churn > 100) return '<div class="notice warn">每周期流失率需在 0–100 之间（不能为 0，否则生命周期无限）</div>';
    var unit = v.price * v.freq * (v.gm / 100);
    var life = 1 / (v.churn / 100);
    var ltv = unit * life;
    var ratio = v.cac > 0 ? ltv / v.cac : null;
    var payback = unit > 0 && v.cac > 0 ? v.cac / unit : null;
    var be = unit > 0 ? v.fixed / unit : null;
    var health = ratio === null ? '未填 CAC' : ratio >= 3 ? '经验线内（≥3）' : '偏紧（<3）';
    var f = function (n, d) { return isFinite(n) ? n.toFixed(d == null ? 1 : d) : '—'; };
    return `<div class="calc-out">
      <div class="out-cell"><b>${f(unit, 1)} 元</b><small>单周期毛利 = 客单价 × 频次 × 毛利率</small></div>
      <div class="out-cell"><b>${f(life, 1)} 周期</b><small>平均生命周期 = 1 ÷ 流失率</small></div>
      <div class="out-cell"><b>${f(ltv, 0)} 元</b><small>LTV = 单周期毛利 × 生命周期</small></div>
      <div class="out-cell"><b>${ratio === null ? '—' : f(ratio, 2)}</b><small>LTV/CAC · ${health}</small></div>
      <div class="out-cell"><b>${payback === null ? '—' : f(payback, 1) + ' 周期'}</b><small>回本周期 = CAC ÷ 单周期毛利</small></div>
      <div class="out-cell"><b>${be === null ? '—' : Math.ceil(be)} 单</b><small>盈亏平衡销量 = 固定成本 ÷ 单周期毛利</small></div>
    </div>
    <div class="notice ${ratio !== null && ratio < 3 ? 'warn' : ''}" style="margin-top:14px">
      经验线：LTV/CAC ≥ 3、回本周期 ≤ 12 个周期、留存曲线走平。把 CAC 上调 50%、流失率上调 30% 再算一遍，检查结论是否翻转。结果仅为估算，不构成财务建议。</div>`;
  }
  function unitView() {
    var saved = (S.getArtifact('unit') || {}).data;
    var v = calcState || saved || { price: 99, gm: 85, cac: 300, churn: 10, freq: 1, fixed: 60000 };
    var fields = [['c-price', '每周期客单价（元）', v.price], ['c-gm', '毛利率（%）', v.gm], ['c-cac', 'CAC 获客成本（元）', v.cac],
                  ['c-churn', '每周期流失率（%）', v.churn], ['c-freq', '每周期购买次数', v.freq], ['c-fixed', '每周期固定成本（元）', v.fixed]];
    return `<div style="margin-top:22px"><a class="muted small" href="#/tools">← 返回工具列表</a></div>
      <div class="section-head" style="margin-top:14px"><div><h1>单位经济计算器</h1><p>对应框架：单位经济模型 / 损益与盈亏平衡</p></div>
        <button class="btn btn-primary btn-sm" data-action="save-calc">保存这次测算</button></div>
      <div class="card"><div class="form-grid">${fields.map(function (f) {
        return `<div class="field"><label for="${f[0]}">${esc(f[1])}</label><input type="number" step="any" id="${f[0]}" data-calc-input value="${esc(f[2])}"></div>`;
      }).join('')}</div><div class="divider"></div><div id="calc-result">${calcHtml(v)}</div></div>
      <div class="notice" style="margin-top:16px">口径提醒：LTV 用<b>毛利</b>而非收入；CAC 只计获客相关的市场销售成本，别把自然流量算进分母；不要用"理论上可以一直用下去"外推 LTV。</div>`;
  }

  /* ---------------- 我的 / 设置 / 后台 / 搜索 ---------------- */
  function meView(q) {
    var tab = q.get('tab') || 'contents';
    var tabs = [{ value: 'contents', label: '我的内容' }, { value: 'artifacts', label: '实操成果' },
                { value: 'notes', label: '笔记' }, { value: 'favorites', label: '收藏' }];
    var body = '';
    if (tab === 'contents') {
      var list = S.myContents();
      body = list.length ? `<div class="list">${list.map(function (c) {
        return `<div class="list-item"><div class="li-main"><b>${esc(c.title)} ${statusChip(c)}</b>
          <div class="li-sub">${esc(c.summary || '（无摘要）')} · v${c.version || 1} · ${esc(date(c.updatedAt || c.createdAt))}</div>
          <div class="chip-row" style="margin-top:8px"><span class="chip tag-2">${c.visibility === 'public' ? '公开' : '私有'}</span>${(c.frameworkIds || []).map(function (id) { return `<span class="chip">${esc(fw(id) ? fw(id).name : id)}</span>`; }).join('')}</div></div>
          <div class="stack"><div class="btn-row"><a class="btn btn-sm" href="#/contents/${esc(c.id)}">查看</a><a class="btn btn-sm" href="#/upload?edit=${esc(c.id)}">编辑</a>
          ${c.status !== 'published' && c.visibility === 'private' ? `<button class="btn btn-sm btn-primary" data-action="quick-publish" data-id="${esc(c.id)}">发布</button>` : ''}
          <button class="btn btn-sm btn-danger" data-action="del-content" data-id="${esc(c.id)}">删除</button></div></div></div>`;
      }).join('')}</div>` : empty('还没有上传内容。', '#/upload', '上传第一篇');
    } else if (tab === 'artifacts') {
      var keys = Object.keys(S.state.artifacts);
      body = keys.length ? `<div class="list">${keys.map(function (k) {
        var a = S.state.artifacts[k], f = k.indexOf('steps:') === 0 ? fw(k.slice(6)) : null;
        var name = k === 'canvas' ? '商业模式画布' : k === 'unit' ? '单位经济测算' : f ? f.name + ' · 模板' : k;
        return `<div class="list-item"><div class="li-main"><b>${esc(name)}</b><div class="li-sub">更新于 ${esc(date(a.updatedAt))}</div></div>
          <a class="btn btn-sm" href="#/tools/${k === 'canvas' ? 'canvas' : k === 'unit' ? 'unit' : ''}">${k === 'canvas' || k === 'unit' ? '打开工具' : '查看框架'}</a></div>`;
      }).join('')}</div>` : empty('还没有实操成果。', '#/tools', '去实操工具');
    } else if (tab === 'notes') {
      body = S.state.notes.length ? `<div class="stack">${S.state.notes.map(function (n) {
        var c = S.getContent(n.contentId);
        return `<div class="card"><div class="spread"><b>${esc(c ? c.title : n.contentId)}</b>
          <button class="btn btn-sm btn-danger" data-action="del-note" data-id="${esc(n.id)}">删除</button></div>
          ${n.quote ? `<p class="muted small"><i>${esc(n.quote)}</i></p>` : ''}<p style="margin:0">${esc(n.body)}</p></div>`;
      }).join('')}</div>` : empty('还没有笔记。', '#/contents', '去读一篇');
    } else {
      var ids = S.state.favorites;
      body = ids.length ? `<div class="list">${ids.map(function (id) {
        var c = S.getContent(id), f = fw(id);
        var title = c ? c.title : f ? f.name : id, href = c ? '#/contents/' + id : f ? '#/frameworks/' + id : '#/';
        return `<div class="list-item"><div class="li-main"><b>${esc(title)}</b><div class="li-sub">${esc(c ? c.summary : f ? f.oneLine : '')}</div></div>
          <div class="btn-row"><a class="btn btn-sm" href="${esc(href)}">打开</a><button class="btn btn-sm" data-action="favorite" data-id="${esc(id)}">取消收藏</button></div></div>`;
      }).join('')}</div>` : empty('还没有收藏。', '#/frameworks', '去逛框架库');
    }
    return `<div class="section-head" style="margin-top:26px"><div><h1>我的学习空间</h1>
      <p>${S.isLoggedIn() ? '当前档案：' + esc(S.state.profile.name) + '（本地演示账号）' : '未创建本地档案，进度仅保存在本浏览器'}</p></div></div>
      <div style="margin-bottom:18px">${chips(tabs, tab, function (v) { return '#/me?tab=' + v; })}</div>${body}`;
  }
  function settingsView() {
    return `<div class="section-head" style="margin-top:26px"><div><h1>设置</h1><p>界面风格、动效偏好、本地档案与数据管理</p></div></div>
      <div class="grid grid-2">
        <div class="card"><div class="panel-title">界面风格</div>
          <p class="muted small">两套主题共用设计令牌，只改变表现层；内容与进度不变。</p>
          <div class="btn-row"><button class="btn ${S.state.theme === 'fresh' ? 'btn-primary' : ''}" data-action="set-theme" data-theme="fresh">漫画清新风</button>
            <button class="btn ${S.state.theme === 'cyber' ? 'btn-primary' : ''}" data-action="set-theme" data-theme="cyber">赛博朋克</button></div></div>
        <div class="card"><div class="panel-title">动效偏好</div>
          <p class="muted small">关闭后禁用所有过渡与动画；系统设置了"减少动态效果"时同样生效。</p>
          <label class="check"><input type="checkbox" data-action="toggle-motion" ${S.state.motion ? 'checked' : ''}><span>启用界面动效</span></label>
          <button class="btn btn-sm" data-action="toggle-theme" style="margin-top:12px">快捷切换主题</button></div>
        <div class="card"><div class="panel-title">本地学习档案</div>
          ${S.isLoggedIn() ? `<p>已登录：<b>${esc(S.state.profile.name)}</b></p><button class="btn btn-sm" data-action="logout">退出档案</button>`
            : `<form data-form="login"><div class="field"><label>昵称</label><input type="text" name="name" maxlength="24" placeholder="例如：小林" required></div>
               <button class="btn btn-primary btn-sm" type="submit">创建本地档案</button></form>`}
          <div class="notice" style="margin-top:14px">原型说明：这是纯前端本地档案，不是真实账号体系，没有服务端鉴权与密码存储；正式环境需按需求文档 §10 实现服务端权限校验。</div></div>
        <div class="card"><div class="panel-title">数据管理</div>
          <p class="muted small">导出包含内容、版本、进度、成果与审计日志的 JSON 备份。</p>
          <div class="btn-row"><button class="btn btn-sm" data-action="export-data">导出全部数据</button>
            <a class="btn btn-sm" href="#/admin">后台与日志</a>
            <button class="btn btn-sm btn-danger" data-action="clear-data">清空本地数据</button></div></div>
      </div>
      <div class="notice" style="margin-top:20px">当前实现相对 PRD 的边界：无服务端与真实账号、无 PDF / URL 快照、无跨设备同步（可通过导出/导入备份迁移）、上传资源以数据 URL 存于 localStorage（单篇内容建议 ≤ 1 MB）。</div>`;
  }
  function adminView() {
    var pending = S.userContents().filter(function (c) { return c.status === 'pending'; });
    var all = S.userContents().filter(function (c) { return !c.deleted; });
    return `<div class="section-head" style="margin-top:26px"><div><h1>后台管理</h1><p>本地演示：内容审核、框架库统计与审计日志</p></div></div>
      <div class="grid grid-4" style="margin-bottom:22px">${[
        ['框架', D.frameworks.length], ['案例', D.cases.length], ['用户内容', all.length], ['待审核', pending.length]
      ].map(function (x) { return `<div class="card"><div class="badge-num">${x[0]}</div><b style="font-size:26px;font-family:var(--font-title)">${x[1]}</b></div>`; }).join('')}</div>
      <div class="layout"><div class="stack">
        <div class="card"><div class="panel-title">待审核队列</div>
          ${pending.length ? `<div class="list">${pending.map(function (c) {
            return `<div class="list-item"><div class="li-main"><b>${esc(c.title)}</b><div class="li-sub">${esc(c.author)} · ${esc(c.license)} · ${esc(date(c.createdAt))}</div></div>
              <div class="btn-row"><a class="btn btn-sm" href="#/contents/${esc(c.id)}">预览</a>
              <button class="btn btn-sm btn-primary" data-action="approve" data-id="${esc(c.id)}">通过</button>
              <button class="btn btn-sm btn-danger" data-action="takedown" data-id="${esc(c.id)}">驳回</button></div></div>`;
          }).join('')}</div>` : '<p class="muted small">暂无待审核内容。公开内容需要在上传时选择「公开」。</p>'}</div>
        <div class="card"><div class="panel-title">已发布公开内容</div>
          ${all.filter(function (c) { return c.status === 'published' && c.visibility === 'public'; }).map(function (c) {
            return `<div class="list-item"><div class="li-main"><b>${esc(c.title)}</b><div class="li-sub">${esc(c.author)}</div></div>
              <button class="btn btn-sm btn-danger" data-action="takedown" data-id="${esc(c.id)}">下架</button></div>`;
          }).join('') || '<p class="muted small">暂无</p>'}</div>
      </div><aside class="stack"><div class="aside-card"><div class="panel-title">审计日志</div>
        <div class="stack">${S.state.audit.slice(0, 12).map(function (l) {
          return `<div class="small"><b>${esc(l.action)}</b> <span class="muted">${esc(l.actor)} · ${esc(date(l.at))}</span><div class="muted">${esc(l.detail)}</div></div>`;
        }).join('') || '<p class="muted small">暂无记录</p>'}</div></div>
        <div class="aside-card"><div class="panel-title">框架库分布</div>
          ${D.stages.map(function (s) { return `<div class="spread small"><span>${esc(s.name)}</span><b>${D.frameworks.filter(function (f) { return f.stage === s.id; }).length}</b></div>`; }).join('')}</div>
      </aside></div>`;
  }
  function searchView(qs) {
    var raw = (qs.get('q') || '').trim();
    if (!raw) return `<div class="section-head" style="margin-top:26px"><div><h1>搜索</h1><p>在顶部输入关键词，或用别名（画布 / 海盗指标 / LTV）试试</p></div></div>${empty('输入关键词开始搜索。', '#/frameworks', '浏览框架库')}`;
    var key = raw.toLowerCase();
    var alias = D.aliases[raw] || D.aliases[key];
    var fwHit = D.frameworks.filter(function (f) {
      return (f.name + f.aliases.join(' ') + f.oneLine + f.elements.map(function (e) { return e.name + e.desc; }).join(' ')).toLowerCase().indexOf(key) >= 0 || (alias && f.id === alias);
    });
    var cHit = S.allContents().filter(function (c) {
      return S.canView(c) && (c.title + c.summary + plain(c.body) + (c.tags || []).join(' ')).toLowerCase().indexOf(key) >= 0;
    });
    var pHit = D.paths.filter(function (p) { return (p.title + p.summary).toLowerCase().indexOf(key) >= 0; });
    var mHit = S.allMentors().filter(function (m) {
      return (m.name + (m.title || '') + (m.intro || '') + (m.tags || []).join(' ') +
        (m.docs || []).map(function (d) { return d.title + plain(d.body).slice(0, 400); }).join(' ')).toLowerCase().indexOf(key) >= 0;
    });
    var total = fwHit.length + cHit.length + pHit.length + mHit.length;
    return `<div class="section-head" style="margin-top:26px"><div><h1>搜索「${esc(raw)}」</h1><p>命中 ${total} 条${alias ? ' · 别名已映射到「' + esc(fw(alias) ? fw(alias).name : alias) + '」' : ''}</p></div></div>
      ${fwHit.length ? `<section class="section"><h2>框架（${fwHit.length}）</h2><div class="grid grid-3">${fwHit.map(cardFramework).join('')}</div></section>` : ''}
      ${cHit.length ? `<section class="section"><h2>内容与案例（${cHit.length}）</h2><div class="list">${cHit.map(cardContent).join('')}</div></section>` : ''}
      ${pHit.length ? `<section class="section"><h2>学习路径</h2><div class="list">${pHit.map(function (p) { return `<a class="list-item" href="#/paths/${esc(p.id)}"><div class="li-main"><b>${esc(p.title)}</b><div class="li-sub">${esc(p.summary)}</div></div></a>`; }).join('')}</div></section>` : ''}
      ${mHit.length ? `<section class="section"><h2>跟谁学 · 大咖（${mHit.length}）</h2><div class="grid grid-3">${mHit.map(cardMentor).join('')}</div></section>` : ''}
      ${!total ? `<div class="card"><p class="muted">没有找到相关内容。</p><div class="btn-row"><a class="btn btn-sm" href="#/frameworks">浏览框架库</a><a class="btn btn-sm" href="#/contents">内容中心</a><a class="btn btn-sm" href="#/mentors">跟谁学</a></div></div>` : ''}`;
  }
  /* ---------------- 跟谁学 ---------------- */
  function mentorsView() {
    var list = S.allMentors(), mine = list.filter(function (m) { return !m.builtin; }).length;
    return `<div class="section-head" style="margin-top:26px"><div><h1>跟谁学</h1>
      <p>把一位大咖的头像、名字与 HTML 讲稿放在一起，跟着一个人系统学（已收录 ${list.length} 位，其中你上传 ${mine} 位）</p></div>
      <a class="btn btn-primary btn-sm" href="#/mentors/new">+ 上传大咖资料</a></div>
      <div class="grid grid-3">${list.map(cardMentor).join('')}</div>
      <div class="notice" style="margin-top:22px">上传内容：头像（PNG/JPEG/GIF/WebP，≤ 2 MB）、名字、头衔与 HTML 文档（也支持 Markdown / 含资源的 zip）。文档沿用内容中心的安全管线：白名单净化 + iframe sandbox + CSP，预览与阅读使用同一渲染器。</div>`;
  }
  function mentorView(id, q) {
    var m = S.getMentor(id); if (!m) return notFound();
    var docs = m.docs || [];
    var active = docs.filter(function (d) { return d.id === q.get('doc'); })[0] || docs[0];
    return `<div style="margin-top:22px"><a class="muted small" href="#/mentors">← 返回跟谁学</a></div>
      <div class="spread" style="margin:14px 0 20px"><div class="mentor-head">${avatarHtml(m, 'xl')}
        <div><div class="chip-row" style="margin-bottom:6px">${m.builtin ? '<span class="chip tag-2">内置示例</span>' : '<span class="chip">我上传的</span>'}
          ${(m.tags || []).map(function (t) { return `<span class="chip tag-2">${esc(t)}</span>`; }).join('')}</div>
          <h1 style="margin:0">${esc(m.name)}</h1><p class="muted" style="margin:4px 0 0">${esc(m.title || '商业知识分享者')} · ${docs.length} 份 HTML 文档</p></div></div>
        ${m.builtin ? '' : `<div class="btn-row"><a class="btn btn-sm btn-primary" href="#/mentors/${esc(m.id)}/add-doc">+ 添加文档</a>
          <a class="btn btn-sm" href="#/mentors/${esc(m.id)}/edit">编辑资料</a>
          <button class="btn btn-sm btn-danger" data-action="del-mentor" data-id="${esc(m.id)}">删除</button></div>`}
      </div>
      <div class="layout"><div class="stack">
        ${m.intro ? `<div class="notice">${esc(m.intro)}</div>` : ''}
        ${active ? `<div class="card"><div class="spread" style="margin-bottom:12px"><div><b>${esc(active.title)}</b>
          <div class="muted small">${esc(active.sourceType === 'md' ? 'Markdown' : 'HTML')} · ${esc(date(active.createdAt))}${active.fileName ? ' · ' + esc(active.fileName) : ''}</div></div>
          ${m.builtin ? '' : `<button class="btn btn-sm btn-danger" data-action="del-mentor-doc" data-id="${esc(m.id)}" data-doc="${esc(active.id)}">删除文档</button>`}</div>
          <iframe class="user-frame" title="${esc(active.title)}" sandbox="allow-same-origin" data-mentor-doc="${esc(m.id)}" data-doc="${esc(active.id)}"></iframe>
          <p class="muted small" style="margin-top:8px">文档在隔离沙箱中渲染：脚本禁用、CSS 作用域隔离、外部图片降级为占位图。</p></div>`
          : empty('这位大咖还没有 HTML 文档。', m.builtin ? '#/mentors' : '#/mentors/' + esc(m.id) + '/add-doc', m.builtin ? '返回列表' : '添加第一份文档')}
      </div><aside class="stack">
        <div class="aside-card"><div class="panel-title">文档列表（${docs.length}）</div>
          <div class="stack">${docs.map(function (d) {
            return `<a class="list-item doc-item ${active && active.id === d.id ? 'active' : ''}" style="padding:9px 11px" href="#/mentors/${esc(m.id)}?doc=${encodeURIComponent(d.id)}">
              <div class="li-main"><b class="small">${esc(d.title)}</b><div class="li-sub">${esc(date(d.createdAt))}</div></div></a>`;
          }).join('') || '<p class="muted small">暂无文档</p>'}</div></div>
        <div class="aside-card"><div class="panel-title">怎么用这个模块</div>
          <p class="muted small">先上传大咖的头像与名字，再把他的 HTML 讲稿、访谈整理或课程笔记挂到名下；同一位大咖可以有多份文档，左侧逐个阅读。</p></div>
        <div class="notice">内容仅用于学习交流，不代表本人观点，不构成商业、投资或财务建议。</div>
      </aside></div>`;
  }
  function mentorFormView(mode, id) {
    var m = id ? S.getMentor(id) : null;
    if (id && !m) return notFound();
    if (m && m.builtin) return `<div class="section" style="margin-top:40px">${empty('内置示例不可编辑，你可以上传自己的大咖资料。', '#/mentors/new', '去上传')}</div>`;
    if (!mentorDraft || mentorDraft.mode !== mode || mentorDraft.mentorId !== (id || null)) {
      mentorDraft = {
        mode: mode, mentorId: id || null, name: m ? m.name : '', title: m ? m.title : '',
        intro: m ? m.intro : '', tags: m ? (m.tags || []).slice() : [],
        avatar: m ? m.avatar : '', doc: null, consent: false
      };
    }
    var d = mentorDraft;
    var titles = { 'new': '上传大咖资料', 'add-doc': '为「' + (m ? m.name : '') + '」添加 HTML 文档', 'edit': '编辑大咖资料' };
    var needDoc = mode !== 'edit';
    var profileCard = mode === 'add-doc' ? '' : `<div class="card"><div class="panel-title">1 · 大咖资料</div>
      <div class="form-grid">
        <div class="field"><label for="mt-name">名字 *</label><input type="text" id="mt-name" maxlength="30" value="${esc(d.name)}" placeholder="例如：某增长导师"></div>
        <div class="field"><label for="mt-title">头衔 / 擅长领域</label><input type="text" id="mt-title" maxlength="40" value="${esc(d.title)}" placeholder="例如：增长与留存"></div>
      </div>
      <div class="field"><label for="mt-intro">一句话简介</label><textarea id="mt-intro" maxlength="200" style="min-height:64px" placeholder="这位大咖主要讲什么、适合跟谁学">${esc(d.intro)}</textarea></div>
      <div class="field"><label for="mt-tags">领域标签（逗号分隔）</label><input type="text" id="mt-tags" value="${esc(d.tags.join(', '))}" placeholder="增长, 商业模式"></div>
      <div class="field"><label>头像</label>
        <div class="row">${avatarHtml({ name: d.name, avatar: d.avatar }, 'lg')}
          <div><input type="file" id="mt-avatar" accept="image/png,image/jpeg,image/gif,image/webp" style="display:none">
            <button class="btn btn-sm" data-action="pick-avatar">选择头像</button>
            <div class="hint muted small" style="margin-top:5px">PNG / JPEG / GIF / WebP，≤ 2 MB；不上传则用名字首字生成头像</div></div></div></div></div>`;
    var docCard = `<div class="card" style="margin-top:20px"><div class="panel-title">${mode === 'add-doc' ? '1' : '2'} · HTML 文档${needDoc ? ' *' : '（可选，用于追加一份文档）'}</div>
      <div class="dropzone" id="mentor-dropzone" data-file-input="#mt-doc"><span class="dz-icon">⇪</span>
        <b>拖拽或选择 ${mode === 'edit' ? '要追加的' : ''} HTML 文档</b>
        <p>支持 .html / .md / .zip（含 assets），解析后自动提取标题</p>
        <input type="file" id="mt-doc" accept=".html,.htm,.md,.markdown,.zip" style="display:none">
        <button class="btn btn-sm" data-action="pick-mentor-doc">选择文档</button></div>
      ${d.doc ? `<div class="field" style="margin-top:14px"><label for="mt-doc-title">文档标题</label><input type="text" id="mt-doc-title" maxlength="120" value="${esc(d.doc.title)}"></div>
        ${d.doc.warnings.length ? `<div class="notice warn"><b>解析与清洗提示（${d.doc.warnings.length}）</b><ul style="margin:8px 0 0">${d.doc.warnings.map(function (w) { return `<li>${esc(w)}</li>`; }).join('')}</ul></div>` : '<div class="notice">解析通过，未发现需要拦截的内容。</div>'}
        <div style="margin-top:14px"><div class="panel-title">文档预览（与正式阅读使用同一渲染器）</div>
          <iframe class="user-frame" title="文档预览" sandbox="allow-same-origin" data-mentor-preview></iframe></div>` : ''}
    </div>`;
    return `<div class="section-head" style="margin-top:26px"><div><h1>${esc(titles[mode])}</h1>
      <p>头像 + 名字 + HTML 文档，组成一位可以跟着学的大咖</p></div><a class="btn btn-sm" href="${id ? '#/mentors/' + esc(id) : '#/mentors'}">返回</a></div>
      ${S.isLoggedIn() ? '' : '<div class="notice warn">上传需要本地学习档案，<a href="#/settings"><b>去设置创建</b></a>（本地演示账号）。</div>'}
      ${profileCard}${docCard}
      <div class="card" style="margin-top:20px"><label class="check"><input type="checkbox" id="mt-consent" ${d.consent ? 'checked' : ''}>
        <span>我确认有权上传并保存该头像与文档资料，且已标注来源；仅用于个人学习。</span></label>
        <div class="btn-row" style="margin-top:14px"><button class="btn btn-primary" data-action="save-mentor">${mode === 'edit' ? '保存资料' : '保存并创建'}</button>
        <a class="btn btn-ghost" href="${id ? '#/mentors/' + esc(id) : '#/mentors'}">取消</a></div></div>`;
  }
  function notFound() { return `<div class="section" style="margin-top:40px">${empty('这个页面不存在或内容已下架。', '#/', '回到首页')}</div>`; }

  /* ---------------- 路由 ---------------- */
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '') || '';
    var qi = h.indexOf('?');
    var pathname = qi >= 0 ? h.slice(0, qi) : h;
    var query = new URLSearchParams(qi >= 0 ? h.slice(qi + 1) : '');
    return { parts: pathname.split('/').filter(Boolean), query: query };
  }
  function render() {
    var r = parseHash(), parts = r.parts, q = r.query, html, nav = parts[0] || 'home';
    var onMentorForm = parts[0] === 'mentors' && (parts[1] === 'new' || parts[2] === 'add-doc' || parts[2] === 'edit');
    if (!onMentorForm) mentorDraft = null;
    switch (parts[0]) {
      case undefined: case '': html = homeView(); nav = 'home'; break;
      case 'frameworks': html = parts[1] ? frameworkView(parts[1]) : frameworksView(q); break;
      case 'paths': html = parts[1] ? pathView(parts[1]) : pathsView(); break;
      case 'contents': html = parts[1] ? contentView(parts[1]) : contentsView(q); break;
      case 'upload': html = uploadView(q); nav = 'contents'; break;
      case 'tools': html = toolsView(parts[1]); break;
      case 'mentors':
        if (!parts[1]) html = mentorsView();
        else if (parts[1] === 'new') html = mentorFormView('new');
        else if (parts[2] === 'add-doc') html = mentorFormView('add-doc', parts[1]);
        else if (parts[2] === 'edit') html = mentorFormView('edit', parts[1]);
        else html = mentorView(parts[1], q);
        break;
      case 'me': html = meView(q); break;
      case 'settings': html = settingsView(); break;
      case 'admin': html = adminView(); break;
      case 'search': html = searchView(q); break;
      default: html = notFound();
    }
    app.innerHTML = html;
    $$('.nav a').forEach(function (a) { a.classList.toggle('active', a.dataset.nav === nav); });
    $('#account-btn').textContent = S.isLoggedIn() ? S.state.profile.name + ' · 我的' : '登录 / 设置';
    postRender();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function postRender() {
    // 用户内容：预览与发布共用 srcdoc()
    $$('[data-user-content]').forEach(function (fr) {
      var c = S.getContent(fr.dataset.userContent);
      if (c) fr.srcdoc = Z.srcdoc(c.body, c.styles || []);
    });
    var preview = $('[data-upload-preview]');
    if (preview && uploadDraft) preview.srcdoc = Z.srcdoc(uploadDraft.body, uploadDraft.styles || []);
    // 跟谁学：正式阅读与表单预览共用 srcdoc()
    $$('[data-mentor-doc]').forEach(function (fr) {
      var m = S.getMentor(fr.dataset.mentorDoc);
      var doc = m && (m.docs || []).filter(function (x) { return x.id === fr.dataset.doc; })[0];
      if (doc) fr.srcdoc = Z.srcdoc(doc.body, doc.styles || []);
    });
    var mPreview = $('[data-mentor-preview]');
    if (mPreview && mentorDraft && mentorDraft.doc) mPreview.srcdoc = Z.srcdoc(mentorDraft.doc.body, mentorDraft.doc.styles || []);
    updateReadProgress();
  }
  function updateReadProgress() {
    var bar = $('#read-progress');
    if (!bar) return;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.width = (max > 0 ? Math.min(100, Math.round(window.scrollY / max * 100)) : 100) + '%';
  }
  window.addEventListener('scroll', updateReadProgress, { passive: true });

  /* ---------------- 交互 ---------------- */
  var handlers = {
    'toggle-theme': function () { toast('已切换到「' + (S.toggleTheme() === 'cyber' ? '赛博朋克' : '漫画清新风') + '」'); render(); },
    'set-theme': function (el) { S.setTheme(el.dataset.theme); render(); },
    'pick-file': function () { $('#up-file').click(); },
    'reset-upload': function () { uploadDraft = null; location.hash = '#/upload'; render(); },
    'favorite': function (el) { toast(S.toggleFavorite(el.dataset.id) ? '已收藏' : '已取消收藏'); render(); },
    'learned': function (el) { toast(S.toggleLearned(el.dataset.id) ? '已标记为已学' : '已取消已学'); render(); },
    'toggle-node': function (el) {
      var p = path(el.dataset.path), i = +el.dataset.index;
      S.setDone(p.id, i, !S.isDone(p.id, i)); render();
    },
    'save-generic': function (el) {
      var id = el.dataset.id, data = {};
      $$('[data-generic-field="' + id + '"]').forEach(function (t) { data['g' + t.dataset.index] = t.value; });
      S.setArtifact('steps:' + id, { data: data }); toast('模板已保存到「我的 → 实操成果」');
    },
    'save-canvas': function () {
      var data = {};
      $$('[data-canvas]').forEach(function (t) { data[t.dataset.canvas] = t.value; });
      S.setArtifact('canvas', { data: data }); toast('画布已保存');
    },
    'export-canvas': function () {
      var data = {}, self = this;
      $$('[data-canvas]').forEach(function (t) { data[t.dataset.canvas] = t.value; });
      S.setArtifact('canvas', { data: data });
      var md = '# 商业模式画布\n\n' + CANVAS_FIELDS.map(function (f, i) { return '## ' + (i + 1) + '. ' + f + '\n\n' + (data[i] || '（未填写）') + '\n'; }).join('\n');
      download('商业模式画布.md', md, 'text/markdown');
    },
    'save-calc': function () {
      var v = calcValues();
      if (!$('#calc-result').querySelector('.calc-out')) { toast('请先修正输入'); return; }
      S.setArtifact('unit', { data: v }); toast('测算已保存到「我的 → 实操成果」');
    },
    'del-note': function (el) { S.removeNote(el.dataset.id); render(); },
    'rollback': function (el) { toast(S.rollback(el.dataset.id, el.dataset.version) ? '已回滚到该版本' : '版本不存在'); render(); },
    'del-content': function (el) { if (confirm('确定删除这篇内容吗？')) { S.deleteContent(el.dataset.id); render(); } },
    'quick-publish': function (el) { S.updateContent(el.dataset.id, { status: 'published' }); toast('已发布'); render(); },
    'approve': function (el) { S.updateContent(el.dataset.id, { status: 'published' }); toast('审核通过'); render(); },
    'takedown': function (el) { S.updateContent(el.dataset.id, { status: 'taken-down' }); toast('已下架'); render(); },
    'publish-upload': publishUpload,
    'draft-upload': function () { saveUpload('draft'); },
    'pick-avatar': function () { $('#mt-avatar').click(); },
    'pick-mentor-doc': function () { $('#mt-doc').click(); },
    'save-mentor': saveMentor,
    'del-mentor': function (el) {
      if (confirm('确定删除这位大咖及其全部文档吗？')) {
        S.deleteMentor(el.dataset.id); mentorDraft = null; location.hash = '#/mentors'; render(); toast('已删除');
      }
    },
    'del-mentor-doc': function (el) {
      if (confirm('确定删除这份文档吗？')) { S.deleteMentorDoc(el.dataset.id, el.dataset.doc); render(); toast('文档已删除'); }
    },
    'logout': function () { S.logout(); render(); toast('已退出本地档案'); },
    'export-data': function () { download('bizschool-backup.json', S.exportData(), 'application/json'); },
    'clear-data': function () {
      if (confirm('将清空所有本地内容、大咖资料、进度与笔记（主题设置保留），确定吗？')) { S.clearAll(); uploadDraft = null; mentorDraft = null; render(); toast('本地数据已清空'); }
    }
  };

  function saveUpload(status) {
    if (!uploadDraft) return;
    if (!S.requireLogin()) return;
    var f = collectUploadForm();
    if (!f.title) { toast('请填写标题'); $('#up-title').focus(); return; }
    if (!f.consent) { toast('请确认来源与授权声明'); return; }
    var patch = {
      title: f.title, summary: f.summary, tags: f.tags, frameworkIds: f.frameworkIds,
      visibility: f.visibility, license: f.license, body: uploadDraft.body,
      styles: uploadDraft.styles, sourceType: uploadDraft.sourceType,
      status: status === 'draft' ? 'draft' : (f.visibility === 'public' ? 'pending' : 'published'),
      minutes: Math.max(2, Math.round(plain(uploadDraft.body).length / 400))
    };
    if (uploadDraft.editId) {
      S.updateContent(uploadDraft.editId, patch, status === 'draft' ? '' : '重新发布');
      S.audit('内容清洗', '拦截/提示 ' + (uploadDraft.warnings || []).length + ' 项 · ' + f.title);
    } else {
      S.addContent(patch);
      S.audit('内容清洗', '拦截/提示 ' + (uploadDraft.warnings || []).length + ' 项 · ' + f.title);
    }
    uploadDraft = null;
    toast(status === 'draft' ? '已保存草稿' : (patch.visibility === 'public' ? '已提交，等待审核' : '已发布（仅自己可见）'));
    location.hash = '#/me?tab=contents';
    render();
  }
  function publishUpload() { saveUpload('publish'); }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ---------------- 跟谁学：表单同步与保存 ---------------- */
  function syncMentorForm() {
    if (!mentorDraft) return;
    var map = { 'mt-name': 'name', 'mt-title': 'title', 'mt-intro': 'intro' };
    Object.keys(map).forEach(function (id) { var el = $('#' + id); if (el) mentorDraft[map[id]] = el.value; });
    var tags = $('#mt-tags'); if (tags) mentorDraft.tags = tags.value.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 6);
    var consent = $('#mt-consent'); if (consent) mentorDraft.consent = consent.checked;
    var docTitle = $('#mt-doc-title'); if (docTitle && mentorDraft.doc) mentorDraft.doc.title = docTitle.value.trim();
  }
  function docFromDraft(doc) {
    return {
      id: S.uid('mdoc'), title: doc.title || '未命名文档', body: doc.body, styles: doc.styles || [],
      sourceType: doc.sourceType, fileName: doc.fileName || '', warnings: doc.warnings || [], createdAt: S.now()
    };
  }
  function saveMentor() {
    if (!mentorDraft) return;
    if (!S.requireLogin()) return;
    syncMentorForm();
    var d = mentorDraft;
    if (!d.consent) { toast('请确认来源与授权声明'); return; }
    if ((d.mode === 'new' || d.mode === 'edit') && !d.name.trim()) { toast('请填写大咖名字'); return; }
    if (d.mode === 'new' && !d.doc) { toast('请先上传一份 HTML 文档'); return; }
    if (d.mode === 'add-doc' && !d.doc) { toast('请先上传一份 HTML 文档'); return; }
    if (d.doc && !d.doc.title.trim()) { toast('请填写文档标题'); return; }
    var profile = { name: d.name.trim(), title: d.title.trim(), intro: d.intro.trim(), tags: d.tags, avatar: safeAvatar(d.avatar) };
    var target, msg;
    if (d.mode === 'new') {
      var m = S.addMentor(Object.assign({}, profile, { docs: [docFromDraft(d.doc)] }));
      target = '#/mentors/' + m.id; msg = '已创建大咖资料';
      S.audit('文档清洗', '拦截/提示 ' + (d.doc.warnings || []).length + ' 项 · ' + d.doc.title);
    } else if (d.mode === 'edit') {
      S.updateMentor(d.mentorId, profile);
      if (d.doc) {
        var added = S.addMentorDoc(d.mentorId, docFromDraft(d.doc));
        target = '#/mentors/' + d.mentorId + '?doc=' + added.id;
        S.audit('文档清洗', '拦截/提示 ' + (d.doc.warnings || []).length + ' 项 · ' + d.doc.title);
      } else target = '#/mentors/' + d.mentorId;
      msg = '资料已保存';
    } else {
      var doc = S.addMentorDoc(d.mentorId, docFromDraft(d.doc));
      target = '#/mentors/' + d.mentorId + '?doc=' + doc.id; msg = '文档已添加';
      S.audit('文档清洗', '拦截/提示 ' + (d.doc.warnings || []).length + ' 项 · ' + d.doc.title);
    }
    mentorDraft = null;
    location.hash = target; render(); toast(msg);
  }
  async function handleMentorDoc(file) {
    try {
      toast('正在解析 ' + file.name + ' …');
      var p = await Z.parseFile(file);
      syncMentorForm();
      mentorDraft.doc = { title: p.title, body: p.body, styles: p.styles, sourceType: p.sourceType,
                          fileName: p.fileName, warnings: p.warnings };
      render(); toast('解析完成，请确认标题并预览');
    } catch (e) {
      toast('解析失败：' + (e && e.message ? e.message : '未知错误'));
      console.error('[BizSchool] 大咖文档解析失败', e);
    }
  }
  async function handleMentorAvatar(file) {
    try {
      syncMentorForm();
      mentorDraft.avatar = await Z.readImage(file);
      render(); toast('头像已选择');
    } catch (e) { toast('头像上传失败：' + (e && e.message ? e.message : '未知错误')); }
  }

  async function handleFile(file) {
    try {
      toast('正在解析 ' + file.name + ' …');
      var parsed = await Z.parseFile(file);
      uploadDraft = Object.assign(parsed, {
        frameworkIds: [], tags: [], visibility: 'private', license: '原创',
        editId: uploadDraft && uploadDraft.editId ? uploadDraft.editId : null
      });
      // 编辑态保留原有关联与元数据
      if (uploadDraft.editId) {
        var old = S.getContent(uploadDraft.editId);
        if (old) {
          uploadDraft.frameworkIds = (old.frameworkIds || []).slice();
          uploadDraft.tags = (old.tags || []).slice();
          uploadDraft.visibility = old.visibility;
          uploadDraft.license = old.license;
          uploadDraft.title = old.title; uploadDraft.summary = old.summary;
        }
      }
      render();
      toast('解析完成，请补全元数据并预览');
    } catch (e) {
      toast('解析失败：' + (e && e.message ? e.message : '未知错误'));
      console.error('[BizSchool] 上传解析失败', e);
    }
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var fn = handlers[el.dataset.action];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.id === 'up-file' && el.files && el.files[0]) handleFile(el.files[0]);
    if (el.id === 'mt-avatar' && el.files && el.files[0]) handleMentorAvatar(el.files[0]);
    if (el.id === 'mt-doc' && el.files && el.files[0]) handleMentorDoc(el.files[0]);
    if (el.id === 'fw-filter') location.hash = '#/contents' + (el.value ? '?framework=' + el.value : '');
    if (el.hasAttribute && el.hasAttribute('data-action') && el.dataset.action === 'toggle-motion') S.setMotion(el.checked);
  });
  document.addEventListener('input', function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute('data-calc-input')) {
      calcState = calcValues();
      var out = $('#calc-result'); if (out) out.innerHTML = calcHtml(calcState);
    }
    if (['mt-name', 'mt-title', 'mt-intro', 'mt-tags', 'mt-doc-title', 'mt-consent'].indexOf(e.target.id) >= 0) syncMentorForm();
  });
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.dataset.form) return;
    e.preventDefault();
    if (form.dataset.form === 'login') { S.login(form.elements.name.value.trim() || '学习者'); render(); toast('本地学习档案已创建'); }
    if (form.dataset.form === 'note') {
      var body = form.elements.body.value.trim();
      if (!body) { toast('笔记内容不能为空'); return; }
      S.addNote(form.dataset.id, form.elements.quote.value.trim(), body); render(); toast('笔记已添加');
    }
  });
  $('#topsearch').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = this.elements.q.value.trim();
    location.hash = '#/search?q=' + encodeURIComponent(q);
    render();
  });
  // 拖拽上传（内容中心与跟谁学共用）
  document.addEventListener('dragover', function (e) {
    var dz = e.target.closest && e.target.closest('.dropzone[data-file-input]'); if (!dz) return;
    e.preventDefault(); dz.classList.add('drag');
  });
  document.addEventListener('dragleave', function (e) {
    var dz = e.target.closest && e.target.closest('.dropzone[data-file-input]'); if (dz) dz.classList.remove('drag');
  });
  document.addEventListener('drop', function (e) {
    var dz = e.target.closest && e.target.closest('.dropzone[data-file-input]'); if (!dz) return;
    e.preventDefault(); dz.classList.remove('drag');
    var file = e.dataTransfer.files && e.dataTransfer.files[0]; if (!file) return;
    if (dz.dataset.fileInput === '#mt-doc') handleMentorDoc(file); else handleFile(file);
  });
  document.addEventListener('click', function (e) {
    var dz = e.target.closest && e.target.closest('.dropzone[data-file-input]');
    if (dz && !e.target.closest('button')) {
      var fi = $(dz.dataset.fileInput); if (fi) fi.click();
    }
  });
  window.addEventListener('hashchange', render);

  window.App = { toast: toast, render: render };
  render();
})();
