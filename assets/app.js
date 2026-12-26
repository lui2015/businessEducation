/* ============================================================
   应用路由与视图
   ============================================================ */
(function () {
  var D = window.BIZ_DATA, S = window.Store, Z = window.Sanitize, C = window.Cloud;
  var app = document.getElementById('app');
  var esc = Z.esc;
  var uploadDraft = null;   // 上传/编辑草稿（会话内）
  var mentorDraft = null;   // 跟谁学表单草稿（会话内）
  var calcState = null;

  /* ---------------- 通用工具 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function stage(id) { return D.stages.filter(function (s) { return s.id === id; })[0] || { name: '其他', question: '' }; }
  /* ---- 体系骨架查询 ---- */
  function layer(id) { return D.layers.filter(function (x) { return x.id === id; })[0] || null; }
  function moduleById(id) { return D.modules.filter(function (x) { return x.id === id; })[0] || null; }
  function modulesInLayer(id) { return D.modules.filter(function (m) { return m.layerId === id; }).sort(function (a, b) { return a.order - b.order; }); }
  function moduleOf(fwId) {
    return D.modules.filter(function (m) { return m.frameworkIds.indexOf(fwId) >= 0; })[0] || null;
  }
  function relationsOf(id) { return D.relations.filter(function (r) { return r.from === id || r.to === id; }); }
  function relName(type) { return (D.relationTypes[type] || {}).label || type; }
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
    if (n.type === 'tool') { var t = toolOf(n.ref); return t ? { title: t.name, href: t.href, desc: n.note || '按环节填写并保存为实操成果', label: '实操工具' } : null; }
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
  function contentKind(c) {
    return c.isCase || c.sourceType === 'case' ? '案例' : c.sourceType === 'md' ? 'Markdown'
      : c.sourceType === 'html' ? 'HTML' : '文章';
  }
  function cardContentGrid(c) {
    return `<a class="card card-hover card-outlined ct-card" href="#/contents/${esc(c.id)}">
      <div class="spread"><span class="chip tag-2">${esc(contentKind(c))}</span>
        ${c.kind === 'user' ? statusChip(c) : '<span class="badge-num">官方内容</span>'}</div>
      <h3>${esc(c.title)}</h3>
      <p class="ct-summary">${esc(c.summary || plain(c.body).slice(0, 100))}</p>
      <div class="ct-tags">${(c.frameworkIds || []).slice(0, 2).map(function (id) {
        return `<span class="chip">${esc(fw(id) ? fw(id).name : id)}</span>`;
      }).join('')}</div>
      <div class="ct-foot"><span class="muted">${esc(c.author)}</span><span class="badge-num">${esc(date(c.createdAt))}</span></div></a>`;
  }
  function safeAvatar(src) {
    var s = String(src || '');
    if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(s)) return s;
    return C.cosUrlAllowed(s) ? s : '';
  }
  function cloudBadge(cos) {
    return cos && cos.url ? `<a class="btn btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(cos.url)}">云端原件（COS）↗</a>` : '';
  }
  function cloudStatusLine() {
    if (!C.state.checked) return '正在检测云端服务…';
    if (!C.state.available) return '当前为离线原型：云端服务未连接，文件仅保存在本浏览器。';
    if (C.isAdmin()) return `管理员 <b>${esc(C.state.username)}</b> 已登录 · 上传文件将写入 COS ${esc(C.state.bucket)}`;
    return '云端服务已连接，<b>上传文件需要管理员登录</b>。';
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
    <section class="section">
      <div class="section-head"><div><h2>互联网商业的四层结构</h2><p>从外部结构到长期经营，每一层的产出是下一层的输入</p></div><a class="btn btn-sm" href="#/frameworks">查看体系骨架</a></div>
      <div class="stage-strip">${D.layers.map(function (l) {
        var n = modulesInLayer(l.id).reduce(function (sum, m) { return sum + m.frameworkIds.length; }, 0);
        return `<a class="stage-cell" href="${esc(fwHref('structure', l.id))}"><span class="num">L${l.order} / ${n} 个框架</span><b>${esc(l.name)}</b><small>${esc(l.question)}</small></a>`;
      }).join('')}</div>
    </section>

    <section class="section">
      <div class="section-head"><div><h2>按阶段走完三阶段路径</h2><p>初级看懂生意 → 中级做出一门小生意 → 高级放大与持续经营</p></div><a class="btn btn-sm" href="#/paths">全部阶段</a></div>
      <div class="grid grid-3">${D.paths.map(function (p) {
        var pr = S.pathProgress(p);
        return `<a class="card card-hover card-outlined" href="#/paths/${esc(p.id)}">
          <div class="spread"><span class="chip">${esc(p.level.split(' · ')[0])}</span><span class="badge-num">${p.nodes.length} 节点 · ${p.minutes} min</span></div>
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

  /* ---------------- 框架体系：骨架 / 路径 / 关系 / 列表 ---------------- */
  var STAGE_LAYER = { understand: 'context', design: 'design', validate: 'validate', grow: 'scale', operate: 'scale' };
  function fwHref(view, lay) {
    var p = [];
    if (view && view !== 'structure') p.push('view=' + view);
    if (lay) p.push('layer=' + lay);
    return '#/frameworks' + (p.length ? '?' + p.join('&') : '');
  }
  function frameworksView(q) {
    var view = q.get('view') || 'structure';
    if (q.get('view') === 'graph') view = 'structure';           // 兼容旧链接
    if (!['structure', 'path', 'relations', 'list'].includes(view)) view = 'structure';
    var layerScoped = view === 'structure' || view === 'list';  // 只有这两个视图按层级收窄
    var lay = STAGE_LAYER[q.get('layer') || q.get('stage') || ''] || q.get('layer') || q.get('stage') || '';
    if (!layerScoped || (lay && !layer(lay))) lay = '';
    var tabs = [{ value: 'structure', label: '体系骨架' }, { value: 'path', label: '认知路径' },
                { value: 'relations', label: '关系清单' }, { value: 'list', label: '框架列表' }];
    var body = view === 'structure' ? blueprintView(lay)
             : view === 'path' ? cognitivePathView()
             : view === 'relations' ? relationsView()
             : groupedListView(lay);
    var viewName = tabs.filter(function (t) { return t.value === view; })[0].label;
    var mods = lay ? modulesInLayer(lay) : D.modules;
    var nFw = mods.reduce(function (s, m) { return s + m.frameworkIds.length; }, 0);
    var state = layerScoped
      ? viewName + ' › ' + (lay ? layer(lay).name : '全部层级') + ' · ' + mods.length + ' 模块 / ' + nFw + ' 框架'
      : viewName + ' · 覆盖全部 ' + D.layers.length + ' 层';
    var layerFilter = layerScoped
      ? chips([{ value: '', label: '全部层级' }].concat(D.layers.map(function (l) {
          return { value: l.id, label: 'L' + l.order + ' ' + l.short };
        })), lay, function (v) { return fwHref(view, v); })
      : '<span class="fw-filter-hint">该视图看完整链路，不按层级收窄</span>';
    return `<div class="section-head" style="margin-top:26px"><div><h1>互联网商业框架体系</h1>
      <p>${D.layers.length} 层 · ${D.modules.length} 模块 · ${D.frameworks.length} 个框架 · ${D.relations.length} 条关系，先看结构，再看内容</p></div></div>
      <div class="fw-filter-bar">
        <div class="fw-filter-group"><span class="fw-filter-label">视图</span>
          ${chips(tabs, view, function (v) { return fwHref(v, (v === 'structure' || v === 'list') ? lay : ''); })}</div>
        <span class="fw-filter-sep" aria-hidden="true">›</span>
        <div class="fw-filter-group"><span class="fw-filter-label">该视图内 · 层级</span>${layerFilter}</div>
        <span class="fw-filter-state">${esc(state)}</span>
      </div>${body}`;
  }

  function mainlineHtml() {
    return `<div class="bp-mainline">${D.layers.map(function (l, i) {
      return `${i ? '<span class="bp-main-arrow" aria-hidden="true">→</span>' : ''}
        <a class="bp-chain-node" data-layer="${esc(l.id)}" href="${esc(fwHref('structure', l.id))}">
          <span class="bp-chain-no">L${l.order}</span><b>${esc(l.name)}</b><small>${esc(l.short)} · ${esc(l.question)}</small></a>`;
    }).join('')}</div>
    <div class="bp-loop">↺ 反馈回路：增长与经营数据回流到「验证与单位经济」「价值与模式设计」，修正假设后重走主线（非一次性流程）</div>`;
  }
  function legendHtml() {
    return `<div class="bp-legend">${['flow', 'support', 'feedback'].map(function (t) {
      return `<div class="bp-legend-item"><span class="bp-line-sample rel-${t}"></span>
        <div><b>${esc(relName(t))}</b><span class="muted small">${esc(D.relationTypes[t].desc)}</span></div></div>`;
    }).join('')}</div>`;
  }
  function blueprintView(lay) {
    var layers = D.layers.filter(function (l) { return !lay || l.id === lay; });
    return `<div class="notice">结构骨架先行：每层回答一类问题并产出下一层的输入；模块之间用连线表达流向、支撑与反馈。点击模块看它的上下游关系，点击框架名进入详情，后续内容按模块逐步补充。</div>
      <section class="section"><div class="section-head"><div><h2>主干路径</h2><p>从外部结构到长期经营，四层依次递进</p></div></div>${mainlineHtml()}</section>
      <div class="section-head" style="margin-top:26px"><div><h2>体系骨架</h2><p>层级 → 模块 → 框架，连线表示模块间的逻辑关系</p></div>
        ${lay ? `<a class="btn btn-sm" href="${esc(fwHref('structure', ''))}">查看完整骨架</a>` : ''}</div>
      ${legendHtml()}
      <div class="blueprint" id="blueprint">
        <svg class="bp-links" aria-hidden="true"></svg>
        ${layers.map(function (l) {
          return `<div class="bp-layer" data-layer="${esc(l.id)}" style="--lc:var(--layer-${l.order})">
            <div class="bp-layer-label"><span class="bp-layer-no">L${l.order}</span><b>${esc(l.name)}</b>
              <small>${esc(l.question)}</small><div class="bp-layer-logic">${esc(l.logic)}</div>
              <div class="bp-layer-out">产出：${esc(l.output)}</div></div>
            <div class="bp-modules">${modulesInLayer(l.id).map(function (m) {
              return `<a class="bp-module" data-module="${esc(m.id)}" href="#/frameworks/module/${esc(m.id)}">
                <div class="spread"><b>${esc(m.name)}</b><span class="chip tag-2">${m.frameworkIds.length} 框架</span></div>
                <div class="muted small">${esc(m.question)}</div>
                <div class="bp-fw">${m.frameworkIds.map(function (id) { return `<span>${esc(fw(id) ? fw(id).name : id)}</span>`; }).join('')}</div>
                ${m.frameworkIds.length < 3 ? '<div class="bp-todo">骨架已定 · 内容待补充</div>' : ''}</a>`;
            }).join('')}</div></div>`;
        }).join('')}
      </div>
      <p class="muted small" style="margin-top:10px">悬停连线可查看该关系的逻辑说明；回环虚线为反馈关系，不表示执行顺序。</p>`;
  }

  function cognitivePathView() {
    return `<div class="notice">认知路径按「输入 → 回答的问题 → 产出 → 与下一步的衔接」串起 ${D.cognitivePath.length} 个模块，每一步都能回到骨架里定位。</div>
      <div class="cp-chain">${D.cognitivePath.map(function (p) {
        var m = moduleById(p.moduleId), l = layer(m.layerId);
        return `<div class="cp-step" style="--lc:var(--layer-${l.order})">
          <div class="cp-no">${String(p.step).padStart(2, '0')}<small>L${l.order}</small></div>
          <div class="cp-body"><div class="spread"><b>${esc(p.question)}</b>
            <a class="chip" href="#/frameworks/module/${esc(m.id)}">${esc(m.name)} ↗</a></div>
            <div class="cp-io"><span><i>输入</i>${esc(p.input)}</span><span class="cp-arrow" aria-hidden="true">→</span><span><i>输出</i>${esc(p.output)}</span></div>
            <div class="cp-bridge">↳ 衔接下一步：${esc(p.bridge)}</div></div></div>`;
      }).join('')}</div>`;
  }

  function relationsView() {
    var byType = function (t) { return D.relations.filter(function (r) { return r.type === t; }); };
    var rows = D.relations.map(function (r) {
      return `<tr><td><a href="#/frameworks/module/${esc(r.from)}">${esc(moduleById(r.from).name)}</a></td>
        <td><span class="rel-tag rel-${r.type}">${esc(relName(r.type))}</span></td>
        <td><a href="#/frameworks/module/${esc(r.to)}">${esc(moduleById(r.to).name)}</a></td><td class="muted">${esc(r.logic)}</td></tr>`;
    }).join('');
    return `<div class="section-head"><div><h2>模块关系清单</h2><p>${D.relations.length} 条关系：${['flow', 'support', 'feedback'].map(function (t) { return relName(t) + ' ' + byType(t).length + ' 条'; }).join(' · ')}</p></div></div>
      ${legendHtml()}
      <div class="table-wrap"><table class="table"><thead><tr><th>来源模块</th><th>关系</th><th>目标模块</th><th>逻辑说明</th></tr></thead><tbody>${rows}</tbody></table></div>
      <section class="section"><div class="section-head"><div><h2>各模块上下游</h2><p>上游提供输入，下游接收产出；反馈关系单独标注</p></div></div>
      <div class="grid grid-2">${D.modules.map(function (m) {
        var up = D.relations.filter(function (r) { return r.to === m.id; });
        var down = D.relations.filter(function (r) { return r.from === m.id; });
        return `<div class="card"><div class="spread"><b>${esc(m.name)}</b><span class="chip tag-2">L${layer(m.layerId).order}</span></div>
          <div class="small" style="margin-top:8px"><span class="muted">上游：</span>${up.length ? up.map(function (r) {
            return `<a class="chip tag-2" href="#/frameworks/module/${esc(r.from)}">${esc(moduleById(r.from).name)}${r.type === 'feedback' ? ' ↺' : ''}</a>`;
          }).join(' ') : '<span class="muted">起点</span>'}</div>
          <div class="small" style="margin-top:8px"><span class="muted">下游：</span>${down.map(function (r) {
            return `<a class="chip tag-2" href="#/frameworks/module/${esc(r.to)}">${esc(moduleById(r.to).name)}${r.type === 'feedback' ? ' ↺' : ''}</a>`;
          }).join(' ') || '<span class="muted">终点</span>'}</div></div>`;
      }).join('')}</div></section>`;
  }

  function groupedListView(lay) {
    var layers = D.layers.filter(function (l) { return !lay || l.id === lay; });
    return `<div class="notice">框架按「层级 → 模块」分组；每个模块标明回答的问题与输入输出，缺内容的模块保留骨架位置，后续按模块补充。</div>
      ${layers.map(function (l) {
        return `<section class="section"><div class="section-head"><div><h2>L${l.order} ${esc(l.name)}</h2>
          <p>${esc(l.question)} · 产出：${esc(l.output)}</p></div><a class="btn btn-sm" href="${esc(fwHref('structure', l.id))}">看骨架位置</a></div>
          ${modulesInLayer(l.id).map(function (m) {
            return `<div class="bp-group"><div class="spread"><div><b>${esc(m.name)}</b>
              <span class="muted small"> · ${esc(m.question)}</span></div>
              <a class="btn btn-sm" href="#/frameworks/module/${esc(m.id)}">模块详情</a></div>
              <div class="grid grid-3" style="margin-top:12px">${m.frameworkIds.map(function (id) { return cardFramework(fw(id)); }).join('')}</div>
              ${m.frameworkIds.length < 3 ? '<div class="bp-todo" style="margin-top:10px">骨架已定 · 后续补充该模块的更多框架与案例</div>' : ''}</div>`;
          }).join('')}</section>`;
      }).join('')}`;
  }

  function moduleView(id) {
    var m = moduleById(id); if (!m) return notFound();
    var l = layer(m.layerId);
    var up = D.relations.filter(function (r) { return r.to === m.id; });
    var down = D.relations.filter(function (r) { return r.from === m.id; });
    var step = D.cognitivePath.filter(function (p) { return p.moduleId === m.id; })[0];
    var relRows = function (list, label) {
      return list.length ? list.map(function (r) {
        var other = moduleById(label === '上游' ? r.from : r.to);
        return `<div class="list-item"><div class="li-main"><b>${label} · ${esc(other.name)}
          <span class="rel-tag rel-${r.type}">${esc(relName(r.type))}</span></b><div class="li-sub">${esc(r.logic)}</div></div>
          <a class="btn btn-sm" href="#/frameworks/module/${esc(other.id)}">查看模块</a></div>`;
      }).join('') : '<p class="muted small">无</p>';
    };
    return `<div style="margin-top:22px"><a class="muted small" href="#/frameworks">← 返回框架体系</a> ·
      <a class="muted small" href="${esc(fwHref('structure', l.id))}">L${l.order} ${esc(l.name)}</a></div>
      <div class="spread" style="margin:14px 0 20px"><div>
        <div class="chip-row" style="margin-bottom:8px"><span class="chip">L${l.order} ${esc(l.short)}</span>
          <span class="chip tag-2">第 ${step ? step.step : '-'} 步 · 认知路径</span>
          <span class="chip tag-2">${m.frameworkIds.length} 个框架</span></div>
        <h1 style="margin:0">${esc(m.name)}</h1><p class="muted" style="margin:6px 0 0">${esc(m.question)}</p></div>
        <a class="btn btn-sm btn-primary" href="${esc(fwHref('structure', l.id))}">在骨架中定位 →</a></div>
      <div class="layout"><div class="stack">
        <div class="card"><div class="panel-title">这一模块在体系中做什么</div>
          <div class="cp-io"><span><i>输入</i>${esc(m.input)}</span><span class="cp-arrow" aria-hidden="true">→</span><span><i>输出</i>${esc(m.output)}</span></div>
          <p class="muted small" style="margin:12px 0 0"><b>层级逻辑：</b>${esc(l.logic)}</p></div>
        <div class="card"><div class="panel-title">包含框架（${m.frameworkIds.length}）</div>
          <div class="grid grid-2">${m.frameworkIds.map(function (fid) { return cardFramework(fw(fid)); }).join('')}</div>
          ${m.frameworkIds.length < 3 ? '<div class="bp-todo" style="margin-top:12px">骨架已定 · 内容按模块逐步补充</div>' : ''}</div>
        <div class="card"><div class="panel-title">上游：谁给我输入 / 谁回流给我</div><div class="list">${relRows(up, '上游')}</div></div>
        <div class="card"><div class="panel-title">下游：我的产出给谁 / 我回流给谁</div><div class="list">${relRows(down, '下游')}</div></div>
      </div><aside class="stack">
        <div class="aside-card"><div class="panel-title">认知路径中的位置</div>
          ${step ? `<p class="small"><b>第 ${step.step} 步：${esc(step.question)}</b></p>
            <p class="muted small">输入 ${esc(step.input)} → 输出 ${esc(step.output)}</p>
            <div class="notice">衔接下一步：${esc(step.bridge)}</div>
            <a class="btn btn-sm" href="${esc(fwHref('path', ''))}" style="margin-top:12px">查看完整认知路径</a>` : '<p class="muted small">暂无</p>'}</div>
        <div class="aside-card"><div class="panel-title">四层结构</div><div class="stack">${D.layers.map(function (x) {
          return `<a class="muted small" href="${esc(fwHref('structure', x.id))}">L${x.order} ${esc(x.name)} →</a>`;
        }).join('')}</div></div>
        <div class="aside-card"><div class="panel-title">关系图例</div>${legendHtml()}</div>
      </aside></div>`;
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
             <textarea data-generic-field="${esc(id)}" data-index="${i}" placeholder="写下你的答案…">${esc(((steps.data || {})['g' + i]) || '')}</textarea></div>`;
         }).join('')}</div><div class="btn-row"><button class="btn btn-primary btn-sm" data-action="save-generic" data-id="${esc(id)}">保存模板</button>
         <a class="btn btn-sm" href="#/tools/t/${esc(id)}">在工具工作台打开 →</a></div>`
      : `<div class="notice">该框架配套专门的实操工具，填写结果会自动保存。</div>
         <a class="btn btn-primary" href="#/tools/${tpl.type === 'unit' ? 'unit' : 'canvas'}">打开${tpl.type === 'unit' ? '单位经济计算器' : '商业模式画布'} →</a>`;
    var mod = moduleOf(f.id), lay = mod ? layer(mod.layerId) : null;
    return `<div style="margin-top:22px"><a class="muted small" href="#/frameworks">← 返回框架体系</a>${mod ? ` · <a class="muted small" href="#/frameworks/module/${esc(mod.id)}">L${lay.order} ${esc(lay.name)} / ${esc(mod.name)}</a>` : ''}</div>
    <div class="spread" style="margin:12px 0 20px">
      <div><div class="chip-row" style="margin-bottom:8px">${mod ? `<a class="chip" href="${esc(fwHref('structure', lay.id))}">L${lay.order} ${esc(lay.short)} · ${esc(mod.name)}</a>` : ''}${stageChip(f.stage)}<span class="chip tag-2">${esc(f.difficulty)}</span><span class="chip tag-2">约 ${f.minutes} 分钟</span></div>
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
        ${mod ? `<div class="aside-card"><div class="panel-title">在体系中的位置</div>
          <p class="small"><b>L${lay.order} ${esc(lay.name)} → ${esc(mod.name)}</b></p>
          <p class="muted small">${esc(mod.question)}</p>
          <p class="muted small">输入：${esc(mod.input)}<br>输出：${esc(mod.output)}</p>
          <div class="chip-row">${mod.frameworkIds.filter(function (x) { return x !== f.id; }).map(function (x) {
            return `<a class="chip tag-2" href="#/frameworks/${esc(x)}">${esc(fw(x).name)}</a>`;
          }).join('')}</div>
          <div class="divider"></div>
          <div class="small"><span class="muted">模块上游：</span>${D.relations.filter(function (r) { return r.to === mod.id; }).map(function (r) {
            return `<a class="chip tag-2" href="#/frameworks/module/${esc(r.from)}">${esc(moduleById(r.from).name)}${r.type === 'feedback' ? ' ↺' : ''}</a>`;
          }).join('')}</div>
          <div class="small" style="margin-top:8px"><span class="muted">模块下游：</span>${D.relations.filter(function (r) { return r.from === mod.id; }).map(function (r) {
            return `<a class="chip tag-2" href="#/frameworks/module/${esc(r.to)}">${esc(moduleById(r.to).name)}${r.type === 'feedback' ? ' ↺' : ''}</a>`;
          }).join('')}</div>
          <a class="btn btn-sm" style="margin-top:12px" href="#/frameworks/module/${esc(mod.id)}">查看模块详情</a></div>` : ''}
        <div class="aside-card"><div class="panel-title">四层结构</div><div class="stack">${D.layers.map(function (l) {
          return `<a class="muted small" href="${esc(fwHref('structure', l.id))}">L${l.order} ${esc(l.name)} →</a>`;
        }).join('')}</div></div>
      </aside>
    </div>`;
  }

  /* ---------------- 学习路径：初级 / 中级 / 高级 ---------------- */
  function stageById(id) { return D.pathStages.filter(function (s) { return s.id === id; })[0] || null; }
  function pathOfStage(id) { return D.paths.filter(function (p) { return p.stageId === id; })[0] || null; }
  function stageLayersHtml(st) {
    return st.layers.map(function (id) {
      var l = layer(id);
      return `<a class="chip" href="${esc(fwHref('structure', id))}">L${l.order} ${esc(l.short)} · ${esc(l.name)}</a>`;
    }).join('');
  }
  function stageModulesHtml(st) {
    return st.modules.map(function (id) {
      var m = moduleById(id);
      return m ? `<a class="chip" href="#/frameworks/module/${esc(id)}">${esc(m.name)} ↗</a>` : '';
    }).join('');
  }
  function objectivesHtml(p) {
    return `<div class="ps-tasks">${(p.objectives || []).map(function (o, i) {
      return `<div class="ps-task"><span class="ps-task-no">${String(i + 1).padStart(2, '0')}</span>
        <div><b>${esc(o.title)}</b><p class="muted small">${esc(o.detail)}</p>
        <div class="ps-out">↳ 产出：${esc(o.output)}</div></div></div>`;
    }).join('')}</div>`;
  }
  function pathsView() {
    var totalNodes = D.paths.reduce(function (s, p) { return s + p.nodes.length; }, 0);
    var doneAll = D.paths.reduce(function (s, p) { return s + S.pathProgress(p).done; }, 0);
    return `<div class="section-head" style="margin-top:26px"><div><h1>学习路径</h1>
      <p>3 阶段 · ${D.paths.length} 条路径 · ${totalNodes} 个节点，与四层九模块体系逐级对应，按阶段循序渐进</p></div>
      <a class="btn btn-sm" href="#/frameworks">查看体系骨架</a></div>
      <div class="ps-mainline">${D.pathStages.map(function (st, i) {
        var p = pathOfStage(st.id), pr = S.pathProgress(p);
        return `${i ? '<span class="ps-arrow" aria-hidden="true">→</span>' : ''}
          <a class="ps-node" style="--lc:var(--layer-${st.order})" href="#/paths/${esc(p.id)}">
            <span class="ps-node-no">阶段 ${st.order}</span><b>${esc(st.name)} · ${esc(st.label)}</b>
            <small>${esc(st.goal.slice(0, 34))}…</small>
            <div class="progress"><i style="width:${pr.pct}%"></i></div>
            <span class="badge-num">${pr.done}/${pr.total} 节点 · ${p.minutes} min</span></a>`;
      }).join('')}</div>
      <div class="ps-list">${D.pathStages.map(function (st) {
        var p = pathOfStage(st.id), pr = S.pathProgress(p);
        return `<section class="ps-stage" style="--lc:var(--layer-${st.order})">
          <div class="ps-head">
            <div class="spread"><span class="ps-no">阶段 ${st.order} · ${esc(st.name)}</span>
              <span class="badge-num">${p.nodes.length} 个节点 · 约 ${p.minutes} min</span></div>
            <h2>${esc(st.label)}</h2><p class="muted">${esc(st.subtitle)}</p>
            <div class="chip-row">${stageLayersHtml(st)}<span class="chip tag-2">${st.modules.length} 个体系模块</span></div>
          </div>
          <div class="ps-grid"><div class="stack">
            <div class="card"><div class="panel-title">关键学习任务（${(p.objectives || []).length}）</div>${objectivesHtml(p)}</div>
            <div class="card"><div class="panel-title">学习目标与晋级标准</div>
              <p><b>学完能做到：</b>${esc(st.goal)}</p>
              <p><b>晋级标准：</b>${esc(st.criteria)}</p>
              <p style="margin:0"><b>学完产出：</b>${esc(st.outcome)}</p></div>
          </div><aside class="stack">
            <div class="aside-card"><div class="panel-title">阶段信息</div>
              <div class="ps-facts"><span>适合谁</span><b>${esc(st.audience)}</b>
                <span>前置要求</span><b>${esc(st.prerequisite)}</b></div></div>
            <div class="aside-card"><div class="panel-title">对应体系模块</div><div class="chip-row">${stageModulesHtml(st)}</div></div>
            <div class="aside-card"><div class="panel-title">覆盖框架</div>
              <div class="chip-row">${p.frameworkIds.map(function (id) {
                return `<a class="chip tag-2" href="#/frameworks/${esc(id)}">${esc(fw(id) ? fw(id).name : id)}</a>`;
              }).join('')}</div></div>
            <div class="card"><div class="panel-title">${esc(p.title)}</div>
              <p class="muted small">${esc(p.summary)}</p>
              <div class="progress"><i style="width:${pr.pct}%"></i></div>
              <p class="progress-label">已完成 ${pr.done}/${pr.total}（${pr.pct}%）</p>
              <a class="btn btn-primary btn-sm" href="#/paths/${esc(p.id)}">${pr.done ? '继续学习' : '开始学习'} →</a></div>
          </aside></div>
          <div class="ps-bridge">↳ 衔接下一阶段：${esc(st.bridge)}</div></section>`;
      }).join('')}</div>
      <div class="notice" style="margin-top:20px">总体进度 ${doneAll}/${totalNodes} 个节点。勾选节点即更新进度，保存在本浏览器；实操节点会打开工具，成果存到「我的 → 实操成果」。</div>`;
  }
  function pathView(id) {
    var p = path(id); if (!p) return notFound();
    var st = stageById(p.stageId), pr = S.pathProgress(p);
    var others = D.paths.filter(function (x) { return x.id !== p.id; });
    return `<div style="margin-top:22px"><a class="muted small" href="#/paths">← 返回三阶段路径</a>
      ${st ? ` · <span class="muted small">阶段 ${st.order} ${esc(st.name)} / ${esc(st.label)}</span>` : ''}</div>
      <div class="section-head" style="margin-top:14px"><div><h1>${esc(p.title)}</h1><p>${esc(p.summary)}</p></div>
        <span class="chip">${esc(p.level)}</span></div>
      ${st ? `<div class="ps-intro" style="--lc:var(--layer-${st.order})">
        <div class="chip-row">${stageLayersHtml(st)}<span class="chip tag-2">${p.nodes.length} 节点 · 约 ${p.minutes} min</span></div>
        <p><b>学完能做到：</b>${esc(st.goal)}</p>
        <p><b>晋级标准：</b>${esc(st.criteria)}</p>
        <p style="margin:0"><b>学完产出：</b>${esc(st.outcome)}</p></div>` : ''}
      <div class="card" style="margin-bottom:18px"><div class="spread" style="margin-bottom:8px"><b>学习进度</b><span class="progress-label">${pr.done}/${pr.total} · ${pr.pct}%</span></div>
        <div class="progress"><i style="width:${pr.pct}%"></i></div></div>
      <div class="card" style="margin-bottom:22px"><div class="panel-title">关键学习任务（${(p.objectives || []).length}）</div>${objectivesHtml(p)}</div>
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
      <aside class="stack">
        ${st ? `<div class="aside-card"><div class="panel-title">阶段信息</div>
          <div class="ps-facts"><span>适合谁</span><b>${esc(st.audience)}</b><span>前置要求</span><b>${esc(st.prerequisite)}</b></div>
          <p class="muted small" style="margin-top:10px">${esc(st.bridge)}</p></div>
        <div class="aside-card"><div class="panel-title">对应体系模块</div><div class="chip-row">${stageModulesHtml(st)}</div></div>` : ''}
        <div class="aside-card"><div class="panel-title">覆盖框架</div>
          <div class="chip-row">${(p.frameworkIds || []).map(function (fid) {
            return `<a class="chip tag-2" href="#/frameworks/${esc(fid)}">${esc(fw(fid) ? fw(fid).name : fid)}</a>`;
          }).join('')}</div></div>
        <div class="aside-card"><div class="panel-title">建议节奏</div>
          <p class="muted small">共 ${p.nodes.length} 个节点，约 ${p.minutes} 分钟。每天 2–3 个节点，学完立刻用画布、计算器或工作表做一遍；节点可跳读。</p>
          <a class="btn btn-sm" href="#/tools">打开实操工具</a></div>
        <div class="aside-card"><div class="panel-title">其他阶段</div>
          <div class="stack">${others.map(function (x) {
            return `<a class="muted small" href="#/paths/${esc(x.id)}">${esc(x.level)} →</a>`;
          }).join('')}</div></div>
      </aside></div>`;
  }

  /* 云端环境只有管理员能上传；无后端的离线原型沿用本地档案 */
  function canUpload() { return C.isAdmin() || (!C.state.available && S.isLoggedIn()); }
  function contentsHref(type, fwId, view) {
    var p = [];
    if (type && type !== 'all') p.push('type=' + type);
    if (fwId) p.push('framework=' + fwId);
    if (view && view !== 'grid') p.push('view=' + view);
    return '#/contents' + (p.length ? '?' + p.join('&') : '');
  }

  /* ---------------- 内容中心 / 阅读 ---------------- */
  function contentsView(q) {
    var type = q.get('type') || 'all', fwFilter = q.get('framework') || '';
    var view = q.get('view') || 'grid';
    if (fwFilter && !fw(fwFilter)) fwFilter = '';
    if (['grid', 'list'].indexOf(view) < 0) view = 'grid';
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
    return `<div class="section-head" style="margin-top:26px"><div><h1>内容中心</h1>
      <p>官方文章、案例拆解与管理员上传的资料，统一挂载到框架节点</p></div>
      ${canUpload() ? '<a class="btn btn-primary btn-sm" href="#/upload">+ 上传内容</a>' : '<span class="badge-num">仅管理员可上传</span>'}</div>
      <div class="ct-filter-bar">
        ${chips(filters, type, function (v) { return contentsHref(v, fwFilter, view); })}
        <div class="ct-filter-right">
          <div class="chip-row">${[{ value: 'grid', label: '▦ 九宫格' }, { value: 'list', label: '☰ 列表' }].map(function (v) {
            return `<a class="chip ${v.value === view ? 'active' : ''}" href="${esc(contentsHref(type, fwFilter, v.value))}">${v.label}</a>`;
          }).join('')}</div>
          <label class="ct-select"><span>框架</span><select id="fw-filter"><option value="">全部框架</option>
          ${D.layers.map(function (l) { return `<optgroup label="L${l.order} ${esc(l.name)}">${modulesInLayer(l.id).map(function (m) {
            return m.frameworkIds.map(function (id) { return `<option value="${esc(id)}" ${fwFilter === id ? 'selected' : ''}>${esc(m.name)} · ${esc(fw(id).name)}</option>`; }).join('');
          }).join('')}</optgroup>`; }).join('')}</select></label>
          <span class="badge-num nowrap">${list.length} 篇</span>
        </div>
      </div>
      ${list.length ? (view === 'grid' ? `<div class="ct-grid">${list.map(cardContentGrid).join('')}</div>`
        : `<div class="list">${list.map(cardContent).join('')}</div>`)
        : empty(canUpload() ? '当前筛选没有内容，换一个框架或上传一篇资料吧。' : '当前筛选没有内容，换一个框架试试。',
                canUpload() ? '#/upload' : '#/contents', canUpload() ? '去上传' : '查看全部')}`;
  }
  function contentView(id) {
    var c = S.getContent(id);
    if (!c) return notFound();
    if (!S.canView(c)) return `<div class="section" style="margin-top:40px">${empty('这是仅自己可见的内容，请以管理员账号登录。', '#/settings', '去登录')}</div>`;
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
            }).join('')}</div>
            ${c.cos ? `<div class="btn-row" style="margin-top:12px">${cloudBadge(c.cos)}</div><p class="muted small" style="margin-top:6px">原始文件存储于 COS · ${esc(c.cos.key || '')}</p>` : ''}</div>` : ''}
          <div class="notice">内容仅用于学习交流，不构成商业、投资或财务建议。</div>
        </aside>
      </div>`;
  }

  /* ---------------- 上传 ---------------- */
  function uploadView(q) {
    if (!canUpload()) return `<div class="section-head" style="margin-top:26px"><div><h1>上传内容</h1>
      <p>上传商业知识内容、头像与文档仅对管理员开放</p></div></div>
      ${empty('请先以管理员账号登录，再上传内容。', '#/settings', '去登录')}`;
    var editId = q.get('edit');
    if (editId && (!uploadDraft || uploadDraft.editId !== editId)) {
      var c = S.getContent(editId);
      if (c && c.kind === 'user') uploadDraft = {
        sourceType: c.sourceType, body: c.body, styles: c.styles || [], warnings: [],
        cos: c.cos || null, title: c.title, summary: c.summary, fileName: '', editId: c.id,
        frameworkIds: (c.frameworkIds || []).slice(), tags: (c.tags || []).slice(),
        visibility: c.visibility, license: c.license || '原创'
      };
    }
    var d = uploadDraft;
    var loginNotice = `<div class="notice">${cloudStatusLine()}</div>`;
    var form = d ? `
      <div class="card" style="margin-top:20px"><div class="panel-title">2 · 补全元数据</div>
        <div class="form-grid">
          <div class="field"><label>标题 *</label><input type="text" id="up-title" value="${esc(d.title)}" maxlength="120"></div>
          <div class="field"><label>标签（逗号分隔）</label><input type="text" id="up-tags" value="${esc((d.tags || []).join(', '))}" placeholder="增长, 案例拆解"></div>
        </div>
        <div class="field"><label>摘要</label><textarea id="up-summary" style="min-height:60px" maxlength="160" placeholder="一句话说明这份内容讲了什么">${esc(d.summary)}</textarea></div>
        <div class="field"><label>绑定框架（最多 5 个，至少建议 1 个）</label>
          <div style="max-height:210px;overflow:auto;border:var(--border-soft);border-radius:var(--radius-sm);padding:12px">
          ${D.layers.map(function (l) {
            return `<div style="margin-bottom:10px"><b class="small">L${l.order} ${esc(l.name)}</b>
              ${modulesInLayer(l.id).map(function (m) {
                return `<div class="small muted" style="margin:6px 0 2px">${esc(m.name)}</div><div class="chip-row">
                  ${m.frameworkIds.map(function (id) {
                    return `<label class="chip" style="cursor:pointer"><input type="checkbox" data-fw-check="${esc(id)}" ${(d.frameworkIds || []).indexOf(id) >= 0 ? 'checked' : ''}> ${esc(fw(id).name)}</label>`;
                  }).join('')}</div>`;
              }).join('')}</div>`;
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
          ${cloudBadge(d.cos)}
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

  /* ---------------- 实操工具：按「层级 → 模块 → 框架模板」归类 ---------------- */
  function toolType(f) { return (f && f.template && f.template.type) || 'generic'; }
  function toolName(f) {
    var t = toolType(f);
    return t === 'canvas' ? '商业模式画布' : t === 'unit' ? '单位经济计算器' : f.name + ' · 工作表';
  }
  function toolArtifactKey(f) {
    var t = toolType(f);
    return t === 'canvas' ? 'canvas' : t === 'unit' ? 'unit' : 'steps:' + f.id;
  }
  function toolHref(f) {
    var t = toolType(f);
    return t === 'canvas' ? '#/tools/canvas' : t === 'unit' ? '#/tools/unit' : '#/tools/t/' + f.id;
  }
  function toolOf(fid) {
    var f = fw(fid), m = moduleOf(fid);
    if (!f || !f.template || !m) return null;
    var l = layer(m.layerId);
    return { id: f.id, name: toolName(f), type: toolType(f), href: toolHref(f), key: toolArtifactKey(f),
      framework: f, moduleId: m.id, layerId: m.layerId, layerOrder: l.order,
      fields: f.template.fields || [], input: m.input, output: m.output,
      done: !!S.getArtifact(toolArtifactKey(f)) };
  }
  function allTools() {
    return D.modules.reduce(function (acc, m) {
      return acc.concat(m.frameworkIds.map(toolOf).filter(Boolean));
    }, []);
  }
  function toolsInModule(mid, typ) {
    var m = moduleById(mid);
    var list = m ? m.frameworkIds.map(toolOf).filter(Boolean) : [];
    return typ ? list.filter(function (t) { return t.type === typ; }) : list;
  }
  function tmHref(view, lay, typ) {
    var p = [];
    if (view && view !== 'map') p.push('view=' + view);
    if (lay) p.push('layer=' + lay);
    if (typ) p.push('type=' + typ);
    return '#/tools' + (p.length ? '?' + p.join('&') : '');
  }
  function toolCard(t) {
    var x = D.toolTypes[t.type], f = t.framework;
    return `<a class="tm-tool ${t.done ? 'done' : ''}" href="${esc(t.href)}">
      <div class="spread"><span class="tm-glyph type-${t.type}">${x.glyph}</span><span class="tm-type type-${t.type}">${esc(x.label)}</span></div>
      <b>${esc(t.name)}</b><p class="muted small">${esc(f.oneLine)}</p>
      <div class="tm-tool-foot"><span class="tm-state">${t.done ? '✓ 已有成果' : '尚未开始'}</span><span>约 ${f.minutes} min</span></div></a>`;
  }
  function toolsView(which, q) {
    if (which === 'canvas') return canvasView();
    if (which === 'unit') return unitView();
    q = q || new URLSearchParams();
    var view = q.get('view') || 'map';
    if (['map', 'list', 'flow'].indexOf(view) < 0) view = 'map';
    var lay = q.get('layer') || '', typ = q.get('type') || '';
    if (lay && !layer(lay)) lay = '';
    if (typ && !D.toolTypes[typ]) typ = '';
    var tabs = [{ value: 'map', label: '体系地图' }, { value: 'flow', label: '使用顺序' }, { value: 'list', label: '工具清单' }];
    var body = view === 'map' ? toolsMapView(lay, typ)
             : view === 'flow' ? toolsFlowView(lay, typ) : toolsListView(lay, typ);
    var shown = allTools().filter(function (t) { return (!lay || t.layerId === lay) && (!typ || t.type === typ); }).length;
    var selectHtml = function (id, label, opts, active) {
      return `<label class="tm-select"><span>${esc(label)}</span><select id="${id}" data-tm-filter>
        ${opts.map(function (o) { return `<option value="${esc(o.value)}" ${o.value === active ? 'selected' : ''}>${esc(o.label)}</option>`; }).join('')}</select></label>`;
    };
    var layerOpts = [{ value: '', label: '全部层级' }].concat(D.layers.map(function (l) {
      return { value: l.id, label: 'L' + l.order + ' ' + l.short };
    }));
    var typeOpts = [{ value: '', label: '全部类型' }].concat(['canvas', 'unit', 'generic'].map(function (t) {
      return { value: t, label: D.toolTypes[t].glyph + ' ' + D.toolTypes[t].label };
    }));
    return `<div class="section-head" style="margin-top:26px"><div><h1>实操工具</h1>
      <p>${D.layers.length} 层 · ${D.modules.length} 环节 · ${allTools().length} 个工具：走到哪一步，就用哪一步的工具</p></div>
      <a class="btn btn-sm" href="#/frameworks">查看体系骨架</a></div>
      <div class="tm-filter-bar">
        ${chips(tabs, view, function (v) { return tmHref(v, lay, typ); })}
        <div class="tm-filter-right">
          ${selectHtml('tm-layer', '层级', layerOpts, lay)}
          ${selectHtml('tm-type', '类型', typeOpts, typ)}
          <span class="badge-num nowrap">${shown} / ${allTools().length} 个工具</span>
        </div>
      </div>
      ${body}`;
  }
  /* 体系地图：四层泳道 → 九模块 → 各自的工具 */
  function toolsMapView(lay, typ) {
    var stage = function (id) { return D.toolStages.filter(function (s) { return s.layerId === id; })[0] || {}; };
    var layers = D.layers.filter(function (l) {
      return (!lay || l.id === lay) && modulesInLayer(l.id).some(function (m) { return toolsInModule(m.id, typ).length; });
    });
    return `<div class="tm-map">${layers.length ? layers.map(function (l) {
      var mods = modulesInLayer(l.id).filter(function (m) { return toolsInModule(m.id, typ).length; });
      var ts = stage(l.id);
      return `<section class="tm-layer" style="--lc:var(--layer-${l.order})">
        <div class="tm-layer-head">
          <div class="spread"><span class="tm-layer-no">L${l.order} · ${esc(l.short)}</span>
            <a class="chip" href="${esc(fwHref('structure', l.id))}">看该层骨架 ↗</a></div>
          <h2>${esc(l.name)}</h2><p class="muted">${esc(l.question)}</p>
          <div class="tm-stage"><b>${esc(ts.focus)}</b> · ${esc(ts.usage)}</div>
          <div class="tm-gate">${esc(ts.gate)}</div>
        </div>
        <div class="tm-modules">${mods.map(function (m) {
          var list = toolsInModule(m.id, typ);
          return `<div class="tm-module">
            <div class="spread"><a href="#/frameworks/module/${esc(m.id)}"><b>${esc(m.name)} ↗</b></a>
              <span class="chip tag-2">${list.length} 个工具</span></div>
            <div class="muted small">${esc(m.question)}</div>
            <div class="tm-io"><span><i>输入</i>${esc(m.input)}</span><span class="tm-arrow">→</span><span><i>产出</i>${esc(m.output)}</span></div>
            <div class="tm-tools">${list.map(toolCard).join('')}</div></div>`;
        }).join('')}</div></section>`;
    }).join('') : empty('当前筛选没有匹配的工具。', '#/tools', '查看全部工具')}</div>`;
  }
  /* 使用顺序：沿认知路径 9 步列出「这一步该用哪个工具」 */
  function toolsFlowView(lay, typ) {
    var steps = D.cognitivePath.filter(function (p) {
      var m = moduleById(p.moduleId);
      return (!lay || m.layerId === lay) && toolsInModule(m.id, typ).length;
    });
    return `<div class="notice">沿认知路径走 ${D.cognitivePath.length} 步：每一步先看清输入与要回答的问题，再用本环节的工具把输入变成产出，产出即下一步的输入。</div>
      ${steps.length ? `<div class="cp-chain" style="margin-top:18px">${steps.map(function (p) {
        var m = moduleById(p.moduleId), l = layer(m.layerId);
        var list = toolsInModule(m.id, typ);
        return `<div class="cp-step" style="--lc:var(--layer-${l.order})">
          <div class="cp-no">${String(p.step).padStart(2, '0')}<small>L${l.order}</small></div>
          <div class="cp-body"><div class="spread"><b>${esc(p.question)}</b>
            <a class="chip" href="#/frameworks/module/${esc(m.id)}">${esc(m.name)} ↗</a></div>
            <div class="cp-io"><span><i>输入</i>${esc(p.input)}</span><span class="cp-arrow">→</span><span><i>产出</i>${esc(p.output)}</span></div>
            <div class="tm-flow-tools">${list.map(function (t) {
              return `<a class="tm-mini" href="${esc(t.href)}"><span class="tm-glyph type-${t.type}">${D.toolTypes[t.type].glyph}</span>
                <b>${esc(t.name)}</b><span class="tm-state">${t.done ? '✓ 已有成果' : '尚未开始'}</span></a>`;
            }).join('')}</div>
            <div class="cp-bridge">↳ 衔接下一步：${esc(p.bridge)}</div></div></div>`;
      }).join('')}</div>` : empty('当前筛选没有匹配的工具。', '#/tools', '查看全部工具')}`;
  }
  /* 工具清单：按认知顺序的扁平表格，便于按类型/层级检索 */
  function toolsListView(lay, typ) {
    var list = allTools().filter(function (t) { return (!lay || t.layerId === lay) && (!typ || t.type === typ); });
    if (!list.length) return empty('当前筛选没有匹配的工具。', '#/tools', '查看全部工具');
    return `<div class="card"><div class="table-wrap"><table class="table"><thead><tr>
      <th style="width:6%">顺序</th><th style="width:10%">层级</th><th style="width:16%">环节</th>
      <th style="width:20%">工具</th><th style="width:11%">类型</th><th>解决什么</th><th style="width:12%">状态</th></tr></thead>
      <tbody>${list.map(function (t, i) {
        var l = layer(t.layerId), m = moduleById(t.moduleId);
        return `<tr><td class="mono">${String(i + 1).padStart(2, '0')}</td>
          <td><span class="tm-layer-tag" style="--lc:var(--layer-${l.order})">L${l.order} ${esc(l.short)}</span></td>
          <td><a href="#/frameworks/module/${esc(m.id)}">${esc(m.name)}</a></td>
          <td><a href="${esc(t.href)}"><b>${esc(t.name)} →</b></a></td>
          <td><span class="tm-type type-${t.type}">${esc(D.toolTypes[t.type].label)}</span></td>
          <td class="muted small">${esc(t.framework.oneLine)}</td>
          <td><span class="tm-state">${t.done ? '✓ 已有成果' : '尚未开始'}</span></td></tr>`;
      }).join('')}</tbody></table></div></div>`;
  }
  /* 工作表详情：把某个框架模板放回它所在的环节来用 */
  function toolView(fid) {
    var t = toolOf(fid);
    if (!t || t.type !== 'generic') return notFound();
    var f = t.framework, m = moduleById(t.moduleId), l = layer(t.layerId);
    var saved = (S.getArtifact(t.key) || {}).data || {};
    var step = D.cognitivePath.filter(function (p) { return p.moduleId === m.id; })[0];
    var others = toolsInModule(m.id).filter(function (x) { return x.id !== f.id; });
    var next = D.cognitivePath.filter(function (p) { return p.step === (step ? step.step + 1 : 99); })[0];
    var nextTools = next ? toolsInModule(next.moduleId) : [];
    return `<div style="margin-top:22px"><a class="muted small" href="#/tools">← 返回工具地图</a>
      · <a class="muted small" href="${esc(tmHref('map', l.id, ''))}">L${l.order} ${esc(l.name)}</a>
      · <a class="muted small" href="#/frameworks/module/${esc(m.id)}">${esc(m.name)}</a></div>
      <div class="section-head" style="margin-top:14px"><div><h1>${esc(t.name)}</h1><p>${esc(f.oneLine)}</p></div>
        <a class="btn btn-sm" href="#/frameworks/${esc(f.id)}">查看配套框架</a></div>
      <div class="chip-row" style="margin-bottom:18px"><span class="chip">L${l.order} ${esc(l.short)} · ${esc(m.name)}</span>
        <span class="chip tag-2">${esc(D.toolTypes[t.type].label)}</span>
        <span class="chip tag-2">第 ${step ? step.step : '—'} 步 · 约 ${f.minutes} min</span></div>
      <div class="layout"><div class="stack">
        <div class="card"><div class="panel-title">这个环节为什么用它</div>
          <p><b>要回答：</b>${esc(m.question)}</p>
          <div class="cp-io"><span><i>输入</i>${esc(m.input)}</span><span class="cp-arrow">→</span><span><i>产出</i>${esc(m.output)}</span></div>
          <p style="margin-top:14px"><b>适合：</b>${esc(f.whenToUse)}</p><p style="margin:0"><b>不适合：</b>${esc(f.whenNot)}</p></div>
        <div class="card"><div class="panel-title">填写工作表（${t.fields.length} 项，自动保存为实操成果）</div>
          <div class="stack">${t.fields.map(function (fld, i) {
            return `<div class="field"><label>${esc(fld[0])}</label><span class="hint">${esc(fld[1])}</span>
              <textarea data-generic-field="${esc(f.id)}" data-index="${i}" placeholder="写下你的答案…">${esc(saved['g' + i] || '')}</textarea></div>`;
          }).join('')}</div>
          <div class="btn-row" style="margin-top:14px"><button class="btn btn-primary btn-sm" data-action="save-generic" data-id="${esc(f.id)}">保存成果</button>
            <button class="btn btn-sm" data-action="export-generic" data-id="${esc(f.id)}">导出 Markdown</button></div></div>
        <div class="card"><div class="panel-title">使用步骤</div><ol>${f.steps.map(function (s) { return `<li style="margin-bottom:6px">${esc(s)}</li>`; }).join('')}</ol></div>
        <div class="card"><div class="panel-title">常见误区</div><ul style="margin:0">${f.misconceptions.map(function (x) { return `<li style="margin-bottom:6px">${esc(x)}</li>`; }).join('')}</ul></div>
      </div><aside class="stack">
        <div class="aside-card"><div class="panel-title">所在环节</div>
          <p class="small"><b>L${l.order} ${esc(l.name)}</b> / ${esc(m.name)}</p>
          <p class="muted small">${esc(l.question)}</p>
          <a class="btn btn-sm" href="${esc(tmHref('map', l.id, ''))}">看这一层的工具</a></div>
        <div class="aside-card"><div class="panel-title">同环节的其他工具</div>
          <div class="stack">${others.map(function (x) { return `<a class="muted small" href="${esc(x.href)}">${esc(x.name)} →</a>`; }).join('') || '<span class="muted small">暂无</span>'}</div></div>
        ${nextTools.length ? `<div class="aside-card"><div class="panel-title">下一步：${esc(step ? '第 ' + (step.step + 1) + ' 步' : '')}</div>
          <p class="muted small">${esc(next ? next.bridge : '')}</p>
          <div class="stack">${nextTools.slice(0, 3).map(function (x) { return `<a class="muted small" href="${esc(x.href)}">${esc(x.name)} →</a>`; }).join('')}</div></div>` : ''}
        <div class="notice">成果保存在本浏览器的「我的 → 实操成果」，可导出 Markdown 备份；学习用途，不构成商业或财务建议。</div>
      </aside></div>`;
  }
  var CANVAS_FIELDS = ['客户细分', '价值主张', '渠道通路', '客户关系', '关键活动', '关键资源', '重要伙伴', '成本结构', '收入来源'];
  function canvasView() {
    var a = (S.getArtifact('canvas') || {}).data || {};
    return `<div style="margin-top:22px"><a class="muted small" href="#/tools">← 返回工具地图</a>
      · <span class="muted small">L2 做设计 / 商业模式与收入</span></div>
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
    return `<div style="margin-top:22px"><a class="muted small" href="#/tools">← 返回工具地图</a>
      · <span class="muted small">L3 做验证 / 单位经济与财务</span></div>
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
          <a class="btn btn-sm" href="${k === 'canvas' ? '#/tools/canvas' : k === 'unit' ? '#/tools/unit' : '#/tools/t/' + esc(k.slice(6))}">打开工具</a></div>`;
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
      <p>${C.isAdmin() ? '当前管理员：' + esc(C.state.username) + ' · 学习进度保存在本浏览器'
        : (S.isLoggedIn() ? '当前档案：' + esc(S.state.profile.name) : '未登录，进度仅保存在本浏览器')}</p></div></div>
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
        <div class="card"><div class="panel-title">管理员账号登录</div>
          <p class="muted small">${cloudStatusLine()}</p>
          ${C.state.available
            ? (C.isAdmin()
              ? `<p>当前管理员：<b>${esc(C.state.username)}</b>（角色 ${esc(C.state.role)}）</p>
                 <div class="btn-row"><button class="btn btn-sm" data-action="admin-logout">退出登录</button><a class="btn btn-sm" href="#/admin">云端文件管理</a></div>`
              : `<form data-form="admin-login">
                   <div class="field"><label for="adm-user">账号</label><input type="text" id="adm-user" name="username" autocomplete="username" placeholder="管理员账号" required></div>
                   <div class="field"><label for="adm-pass">密码</label><input type="password" id="adm-pass" name="password" autocomplete="current-password" placeholder="管理员密码" required></div>
                   <button class="btn btn-primary btn-sm" type="submit">登录</button></form>`)
            : (S.isLoggedIn()
              ? `<p>离线档案：<b>${esc(S.state.profile.name)}</b></p><button class="btn btn-sm" data-action="logout">退出档案</button>`
              : `<form data-form="login"><div class="field"><label>昵称</label><input type="text" name="name" maxlength="24" placeholder="例如：小林" required></div>
                 <button class="btn btn-primary btn-sm" type="submit">创建离线档案</button></form>`)}
          <div class="notice" style="margin-top:14px">管理员会话由服务端签发 HMAC 签名令牌，存放于 HttpOnly + Secure Cookie；上传接口在服务端强制校验登录态，密码不进入前端存储。</div></div>
        <div class="card"><div class="panel-title">数据管理</div>
          <p class="muted small">导出包含内容、版本、进度、成果与审计日志的 JSON 备份。</p>
          <div class="btn-row"><button class="btn btn-sm" data-action="export-data">导出全部数据</button>
            <a class="btn btn-sm" href="#/admin">后台与日志</a>
            <button class="btn btn-sm btn-danger" data-action="clear-data">清空本地数据</button></div></div>
      </div>
      <div class="notice" style="margin-top:20px">实现边界：管理员账号与上传文件走服务端 / COS；净化后的正文与学习进度仍存于本浏览器 localStorage，因此暂无跨设备同步（可导出备份迁移）；无 PDF / URL 快照。</div>`;
  }
  function adminView() {
    var pending = S.userContents().filter(function (c) { return c.status === 'pending'; });
    var all = S.userContents().filter(function (c) { return !c.deleted; });
    return `<div class="section-head" style="margin-top:26px"><div><h1>后台管理</h1><p>管理员专属：云端文件（COS）、内容审核、框架库统计与审计日志</p></div></div>
      ${C.isAdmin() ? '' : `<div class="notice warn">云端文件管理需要管理员登录，<a href="#/settings"><b>去设置登录</b></a>。</div>`}
      <div class="grid grid-4" style="margin-bottom:22px">${[
        ['框架', D.frameworks.length], ['案例', D.cases.length], ['用户内容', all.length], ['待审核', pending.length]
      ].map(function (x) { return `<div class="card"><div class="badge-num">${x[0]}</div><b style="font-size:26px;font-family:var(--font-title)">${x[1]}</b></div>`; }).join('')}</div>
      <div class="layout"><div class="stack">
        <div class="card"><div class="spread"><div class="panel-title" style="margin:0">云端文件（COS · ${esc(C.state.bucket || 'lyman-1258661753')}）</div>
          <button class="btn btn-sm" data-action="cloud-refresh">刷新列表</button></div>
          <div id="cloud-uploads" class="stack"><p class="muted small">正在读取云端文件列表…</p></div></div>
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
        <div class="aside-card"><div class="panel-title">骨架分布</div>
          ${D.layers.map(function (l) {
            var n = modulesInLayer(l.id).reduce(function (sum, m) { return sum + m.frameworkIds.length; }, 0);
            return `<div class="spread small"><span>L${l.order} ${esc(l.short)} · ${modulesInLayer(l.id).length} 模块</span><b>${n}</b></div>`;
          }).join('')}</div>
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
    var pHit = D.paths.filter(function (p) {
      var st = stageById(p.stageId);
      return (p.title + p.level + p.summary + (st ? st.name + st.label + st.goal : '') +
        (p.objectives || []).map(function (o) { return o.title + o.detail; }).join(' ')).toLowerCase().indexOf(key) >= 0;
    });
    var mHit = S.allMentors().filter(function (m) {
      return (m.name + (m.title || '') + (m.intro || '') + (m.tags || []).join(' ') +
        (m.docs || []).map(function (d) { return d.title + plain(d.body).slice(0, 400); }).join(' ')).toLowerCase().indexOf(key) >= 0;
    });
    var bHit = D.modules.filter(function (m) {
      return (m.name + m.question + m.input + m.output).toLowerCase().indexOf(key) >= 0;
    });
    var total = fwHit.length + cHit.length + pHit.length + mHit.length + bHit.length;
    return `<div class="section-head" style="margin-top:26px"><div><h1>搜索「${esc(raw)}」</h1><p>命中 ${total} 条${alias ? ' · 别名已映射到「' + esc(fw(alias) ? fw(alias).name : alias) + '」' : ''}</p></div></div>
      ${bHit.length ? `<section class="section"><h2>体系模块</h2><div class="list">${bHit.map(function (m) {
        return `<a class="list-item" href="#/frameworks/module/${esc(m.id)}"><div class="li-main"><b>L${layer(m.layerId).order} · ${esc(m.name)}</b>
          <div class="li-sub">${esc(m.question)} · ${m.frameworkIds.length} 框架</div></div></a>`;
      }).join('')}</div></section>` : ''}
      ${fwHit.length ? `<section class="section"><h2>框架（${fwHit.length}）</h2><div class="grid grid-3">${fwHit.map(cardFramework).join('')}</div></section>` : ''}
      ${cHit.length ? `<section class="section"><h2>内容与案例（${cHit.length}）</h2><div class="list">${cHit.map(cardContent).join('')}</div></section>` : ''}
      ${pHit.length ? `<section class="section"><h2>学习路径</h2><div class="list">${pHit.map(function (p) { return `<a class="list-item" href="#/paths/${esc(p.id)}"><div class="li-main"><b>${esc(p.title)} <span class="chip tag-2">${esc(p.level.split(' · ')[0])}</span></b><div class="li-sub">${esc(p.summary)}</div></div><span class="badge-num nowrap">${p.nodes.length} 节点</span></a>`; }).join('')}</div></section>` : ''}
      ${mHit.length ? `<section class="section"><h2>跟谁学 · 大咖（${mHit.length}）</h2><div class="grid grid-3">${mHit.map(cardMentor).join('')}</div></section>` : ''}
      ${!total ? `<div class="card"><p class="muted">没有找到相关内容。</p><div class="btn-row"><a class="btn btn-sm" href="#/frameworks">浏览框架库</a><a class="btn btn-sm" href="#/contents">内容中心</a><a class="btn btn-sm" href="#/mentors">跟谁学</a></div></div>` : ''}`;
  }
  /* ---------------- 跟谁学 ---------------- */
  function mentorsView() {
    var list = S.allMentors(), mine = list.filter(function (m) { return !m.builtin; }).length;
    return `<div class="section-head" style="margin-top:26px"><div><h1>跟谁学</h1>
      <p>把一位大咖的头像、名字与 HTML 讲稿放在一起，跟着一个人系统学（已收录 ${list.length} 位，其中你上传 ${mine} 位）</p></div>
      ${canUpload() ? '<a class="btn btn-primary btn-sm" href="#/mentors/new">+ 上传大咖资料</a>' : '<span class="badge-num">仅管理员可上传</span>'}</div>
      <div class="grid grid-3">${list.map(cardMentor).join('')}</div>
      <div class="notice" style="margin-top:22px">上传内容：头像（PNG/JPEG/GIF/WebP，≤ 2 MB）、名字、头衔与 HTML 文档（也支持 Markdown / 含资源的 zip）。头像与文档原件（管理员登录后）存入 COS ${esc(C.state.bucket || 'lyman-1258661753')}；文档阅读沿用内容中心的安全管线：白名单净化 + iframe sandbox + CSP。</div>`;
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
          <div class="btn-row">${cloudBadge(active.cos)}${m.builtin ? '' : `<button class="btn btn-sm btn-danger" data-action="del-mentor-doc" data-id="${esc(m.id)}" data-doc="${esc(active.id)}">删除文档</button>`}</div></div>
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
    if (!canUpload()) return `<div class="section-head" style="margin-top:26px"><div><h1>上传大咖资料</h1>
      <p>上传头像与文档仅对管理员开放</p></div></div>
      ${empty('请先以管理员账号登录，再上传资料。', '#/settings', '去登录')}`;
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
          <iframe class="user-frame" title="文档预览" sandbox="allow-same-origin" data-mentor-preview></iframe>
          ${d.doc.cos ? `<div class="btn-row" style="margin-top:10px">${cloudBadge(d.doc.cos)}</div>` : ''}</div>` : ''}
    </div>`;
    return `<div class="section-head" style="margin-top:26px"><div><h1>${esc(titles[mode])}</h1>
      <p>头像 + 名字 + HTML 文档，组成一位可以跟着学的大咖</p></div><a class="btn btn-sm" href="${id ? '#/mentors/' + esc(id) : '#/mentors'}">返回</a></div>
      ${S.isLoggedIn() ? `<div class="notice">${cloudStatusLine()}</div>`
        : `<div class="notice warn">上传头像与文档需要管理员账号，<a href="#/settings"><b>去设置登录</b></a>。</div>`}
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
      case 'frameworks':
        if (parts[1] === 'module' && parts[2]) html = moduleView(parts[2]);
        else html = parts[1] ? frameworkView(parts[1]) : frameworksView(q);
        break;
      case 'paths': html = parts[1] ? pathView(parts[1]) : pathsView(); break;
      case 'contents': html = parts[1] ? contentView(parts[1]) : contentsView(q); break;
      case 'upload': html = uploadView(q); nav = 'contents'; break;
      case 'tools':
        if (parts[1] === 't' && parts[2]) html = toolView(parts[2]);
        else html = toolsView(parts[1], q);
        break;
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
    $('#account-btn').textContent = C.isAdmin() ? C.state.username + ' · 管理员'
      : (C.state.available ? '管理员登录' : (S.isLoggedIn() ? S.state.profile.name + ' · 我的' : '登录 / 设置'));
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
    drawBlueprintLinks();
    updateReadProgress();
    renderCloudUploads();
  }
  /* 后台：异步读取 COS 上传记录并渲染（不阻塞主视图） */
  function renderCloudUploads() {
    var box = $('#cloud-uploads');
    if (!box) return;
    if (!C.isAdmin()) {
      box.innerHTML = '<p class="muted small">登录管理员账号后可查看与删除云端文件。</p>';
      return;
    }
    C.uploads(100).then(function (items) {
      if (!$('#cloud-uploads')) return;
      var cur = $('#cloud-uploads');
      cur.innerHTML = items.length ? items.map(function (it) {
        return `<div class="list-item"><div class="li-main"><b>${esc(it.name)}</b>
          <div class="li-sub">${esc(it.contentType)} · ${(it.size / 1024).toFixed(1)} KB · ${esc(date(it.at))} · ${esc(it.key)}</div></div>
          <div class="btn-row"><a class="btn btn-sm" target="_blank" rel="noopener noreferrer" href="${esc(it.url)}">打开</a>
          <button class="btn btn-sm btn-danger" data-action="cloud-delete" data-id="${esc(it.id)}">删除</button></div></div>`;
      }).join('') : '<p class="muted small">暂无云端文件。上传 HTML 文档或头像后会显示在这里。</p>';
    }).catch(function (e) {
      if ($('#cloud-uploads')) $('#cloud-uploads').innerHTML = '<p class="muted small">读取失败：' + esc(e.message) + '</p>';
    });
  }
  /* 骨架关系连线：按模块卡片实际位置生成 SVG 曲线 */
  function drawBlueprintLinks() {
    var bp = $('#blueprint'), svg = bp && $('.bp-links', bp);
    if (!svg) return;
    var base = bp.getBoundingClientRect();
    var w = bp.scrollWidth, h = bp.scrollHeight;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.style.width = w + 'px'; svg.style.height = h + 'px';
    var defs = '<defs>' + ['flow', 'support', 'feedback'].map(function (t) {
      return `<marker id="bp-arrow-${t}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0,0 L8,4 L0,8 z" style="fill:var(--rel-${t})"></path></marker>`;
    }).join('') + '</defs>';
    var paths = D.relations.map(function (r) {
      var a = bp.querySelector('[data-module="' + r.from + '"]'), b = bp.querySelector('[data-module="' + r.to + '"]');
      if (!a || !b) return '';
      var ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
      var horizontal = Math.abs(br.left - ar.left) >= Math.abs(br.top - ar.top);
      var x1, y1, x2, y2, d;
      if (r.type === 'feedback') {
        x1 = ar.right - base.left; y1 = ar.top - base.top + ar.height / 2;
        x2 = br.left - base.left; y2 = br.top - base.top + br.height / 2;
        var lift = h - 16;
        d = 'M' + x1 + ' ' + y1 + ' C' + (x1 + 90) + ' ' + lift + ' ' + (x2 - 90) + ' ' + lift + ' ' + x2 + ' ' + y2;
      } else if (horizontal) {
        x1 = ar.right - base.left; y1 = ar.top - base.top + ar.height / 2;
        x2 = br.left - base.left; y2 = br.top - base.top + br.height / 2;
        var cx = (x1 + x2) / 2;
        d = 'M' + x1 + ' ' + y1 + ' C' + cx + ' ' + y1 + ' ' + cx + ' ' + y2 + ' ' + x2 + ' ' + y2;
      } else {
        x1 = ar.left - base.left + ar.width / 2; y1 = ar.bottom - base.top;
        x2 = br.left - base.left + br.width / 2; y2 = br.top - base.top;
        var cy = (y1 + y2) / 2;
        d = 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + cy + ' ' + x2 + ' ' + cy + ' ' + x2 + ' ' + y2;
      }
      return `<path class="bp-link rel-${r.type}" d="${d}" marker-end="url(#bp-arrow-${r.type})">
        <title>${esc(moduleById(r.from).name)} → ${esc(moduleById(r.to).name)}｜${esc(relName(r.type))}：${esc(r.logic)}</title></path>`;
    });
    svg.innerHTML = defs + paths.join('');
  }
  var bpResizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(bpResizeTimer);
    bpResizeTimer = setTimeout(drawBlueprintLinks, 120);
  }, { passive: true });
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
    'export-generic': function (el) {
      var id = el.dataset.id, t = toolOf(id), data = {};
      if (!t) return;
      $$('[data-generic-field="' + id + '"]').forEach(function (x) { data['g' + x.dataset.index] = x.value; });
      S.setArtifact('steps:' + id, { data: data });
      var md = '# ' + t.name + '\n\n> L' + t.layerOrder + ' · ' + moduleById(t.moduleId).name + '\n\n' +
        t.fields.map(function (f, i) { return '## ' + (i + 1) + '. ' + f[0] + '\n\n' + (data['g' + i] || '（未填写）') + '\n'; }).join('\n');
      download(t.name.replace(/[\\/:*?"<>|·]/g, '_') + '.md', md, 'text/markdown');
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
    'admin-logout': function () {
      C.logout().then(function () { toast('管理员已退出登录'); });
    },
    'cloud-refresh': function () { renderCloudUploads(); toast('云端文件列表已刷新'); },
    'cloud-delete': function (el) {
      if (!confirm('确定从 COS 删除这份云端文件吗？此操作不可恢复。')) return;
      C.remove(el.dataset.id).then(function () { toast('云端文件已删除'); renderCloudUploads(); })
        .catch(function (e) { toast('删除失败：' + e.message); });
    },
    'export-data': function () { download('bizschool-backup.json', S.exportData(), 'application/json'); },
    'clear-data': function () {
      if (confirm('将清空所有本地内容、大咖资料、进度与笔记（主题设置保留），确定吗？')) { S.clearAll(); uploadDraft = null; mentorDraft = null; render(); toast('本地数据已清空'); }
    }
  };

  function saveUpload(status) {
    if (!uploadDraft) return;
    if (!canUpload()) { toast('只有管理员可以上传内容'); location.hash = '#/settings'; return; }
    var f = collectUploadForm();
    if (!f.title) { toast('请填写标题'); $('#up-title').focus(); return; }
    if (!f.consent) { toast('请确认来源与授权声明'); return; }
    var patch = {
      title: f.title, summary: f.summary, tags: f.tags, frameworkIds: f.frameworkIds,
      visibility: f.visibility, license: f.license, body: uploadDraft.body,
      styles: uploadDraft.styles, sourceType: uploadDraft.sourceType, cos: uploadDraft.cos || null,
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
      sourceType: doc.sourceType, fileName: doc.fileName || '', warnings: doc.warnings || [],
      cos: doc.cos || null, createdAt: S.now()
    };
  }
  /* 原件写入 COS；zip 不在后端白名单内，改为上传净化后的 HTML 版本。
     净化正文仍保留在 localStorage，供 sandbox iframe 渲染，二者各司其职。 */
  async function cloudSave(name, file, parsed) {
    if (!C.isAdmin()) return null;
    var ext = (String(name).match(/\.[^.]+$/) || [''])[0].toLowerCase();
    var allowed = /^\.(html|htm|md|markdown|txt|json|png|jpe?g|gif|webp|avif)$/.test(ext);
    var payload = allowed ? file
      : new Blob([Z.srcdoc(parsed.body, parsed.styles || [])], { type: 'text/html;charset=utf-8' });
    var uploadName = allowed ? name : (String(name).replace(/\.[^.]+$/, '') || 'document') + '.html';
    try {
      toast('正在上传原件到 COS …');
      var item = await C.upload(uploadName, payload);
      return item;
    } catch (e) {
      toast('云端上传失败：' + e.message);
      console.error('[BizSchool] COS 上传失败', e);
      return null;
    }
  }
  function saveMentor() {
    if (!mentorDraft) return;
    if (!canUpload()) { toast('只有管理员可以上传资料'); location.hash = '#/settings'; return; }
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
      var item = await cloudSave(file.name, file, p);
      if (!mentorDraft) return;
      mentorDraft.doc = { title: p.title, body: p.body, styles: p.styles, sourceType: p.sourceType,
                          fileName: p.fileName, warnings: p.warnings, cos: item };
      render(); toast('解析完成，请确认标题并预览' + (item ? '（原件已存入 COS）' : ''));
    } catch (e) {
      toast('解析失败：' + (e && e.message ? e.message : '未知错误'));
      console.error('[BizSchool] 大咖文档解析失败', e);
    }
  }
  async function handleMentorAvatar(file) {
    try {
      syncMentorForm();
      var local = await Z.readImage(file);          // 文件头与 MIME 校验
      var item = null;
      if (C.isAdmin()) {
        try { toast('正在上传头像到 COS …'); item = await C.upload(file.name, file); }
        catch (e) { toast('云端上传失败：' + e.message); }
      }
      if (!mentorDraft) return;
      mentorDraft.avatar = item ? item.url : local; // 云端优先，离线时退回本地数据 URL
      mentorDraft.avatarCos = item;
      render(); toast(item ? '头像已上传到 COS' : '头像已选择（本地）');
    } catch (e) { toast('头像上传失败：' + (e && e.message ? e.message : '未知错误')); }
  }

  async function handleFile(file) {
    try {
      toast('正在解析 ' + file.name + ' …');
      var parsed = await Z.parseFile(file);
      var item = await cloudSave(file.name, file, parsed);
      uploadDraft = Object.assign(parsed, {
        cos: item, frameworkIds: [], tags: [], visibility: 'private', license: '原创',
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
      toast('解析完成，请补全元数据并预览' + (item ? '（原件已存入 COS）' : ''));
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
    if (el.id === 'fw-filter') {
      var cq = parseHash().query;
      location.hash = contentsHref(cq.get('type') || 'all', el.value, cq.get('view') || 'grid');
    }
    if (el.id === 'tm-layer' || el.id === 'tm-type') {
      var tq = parseHash().query;
      location.hash = tmHref(tq.get('view') || 'map',
        el.id === 'tm-layer' ? el.value : (tq.get('layer') || ''),
        el.id === 'tm-type' ? el.value : (tq.get('type') || ''));
    }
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
    if (form.dataset.form === 'login') { S.login(form.elements.name.value.trim() || '学习者'); render(); toast('离线学习档案已创建'); }
    if (form.dataset.form === 'admin-login') {
      var btn = $('button[type="submit"]', form);
      var user = form.elements.username.value.trim(), pass = form.elements.password.value;
      if (btn) { btn.disabled = true; btn.textContent = '登录中…'; }
      C.login(user, pass).then(function (r) {
        S.login(r.username);   // 本地作者名与审计日志沿用管理员账号
        render(); toast('管理员 ' + r.username + ' 已登录');
      }).catch(function (e) {
        toast('登录失败：' + e.message);
        if (btn) { btn.disabled = false; btn.textContent = '登录'; }
      });
    }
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
  // 启动时探测云端 API 与管理员会话；无后端时自动降级为离线原型
  C.refresh().then(function () { render(); });
})();
