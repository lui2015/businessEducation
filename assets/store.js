/* ============================================================
   本地持久化（原型实现：localStorage，无服务端）
   状态结构：主题、动效、本地档案、用户内容、版本、进度、
             实操成果、笔记、收藏、审计日志
   ============================================================ */
(function () {
  var KEY = 'bizschool.v1';
  var DEFAULTS = {
    theme: 'fresh', motion: true, profile: null,
    contents: [], mentors: [], versions: [], progress: {}, artifacts: {},
    learned: [], favorites: [], notes: [], audit: []
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(prefix) { return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }
  function now() { return new Date().toISOString(); }

  var state;
  try {
    var raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    state = Object.assign(clone(DEFAULTS), raw);
  } catch (e) { state = clone(DEFAULTS); }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      // localStorage 配额：原型环境下降级为当次会话可用
      console.warn('[BizSchool] 本地存储写入失败（可能超出配额）', e);
      return false;
    }
  }

  function audit(action, detail) {
    state.audit.unshift({ id: uid('log'), action: action, detail: detail || '', actor: state.profile ? state.profile.name : '游客', at: now() });
    state.audit = state.audit.slice(0, 200);
    save();
  }

  /* 官方内容与用户内容统一视图 */
  function normalizeOfficial() {
    var D = window.BIZ_DATA;
    var out = [];
    D.contents.forEach(function (c) {
      out.push({
        id: c.id, title: c.title, summary: c.summary, body: c.body, frameworkIds: c.frameworkIds,
        sourceType: 'article', kind: 'official', author: '个人商学院', tags: c.tags || [],
        minutes: c.minutes, visibility: 'public', status: 'published', license: '官方原创',
        version: 1, createdAt: '2026-12-01', isCase: false
      });
    });
    D.cases.forEach(function (c) {
      out.push({
        id: c.id, title: c.title, summary: c.summary, body: c.body, frameworkIds: c.frameworkIds,
        sourceType: 'case', kind: 'official', author: '个人商学院', tags: [c.industry],
        minutes: 6, visibility: 'public', status: 'published', license: '官方原创',
        version: 1, createdAt: '2026-12-01', isCase: true, company: c.company, industry: c.industry
      });
    });
    return out;
  }

  function normalizeMentors() {
    return (window.BIZ_DATA.demoMentors || []).map(function (m) {
      return Object.assign({ kind: 'official', builtin: true, docs: [], tags: [] }, m);
    });
  }

  var Store = {
    state: state,
    save: save,
    uid: uid,
    now: now,
    audit: audit,

    /* ---- 档案：云端管理员会话优先，无后端时降级为本地档案 ---- */
    isLoggedIn: function () {
      var C = window.Cloud;
      if (C && C.state.available) return C.isAdmin();
      return !!state.profile;
    },
    isAdmin: function () { return !!(window.Cloud && window.Cloud.isAdmin()); },
    login: function (name) {
      state.profile = { name: String(name || '学习者').slice(0, 24), id: 'local' };
      save(); audit('登录', state.profile.name);
    },
    logout: function () { state.profile = null; save(); audit('退出登录'); },
    requireLogin: function (msg) {
      if (this.isLoggedIn()) return true;
      window.App.toast(msg || (window.Cloud && window.Cloud.state.available
        ? '请先以管理员账号登录' : '请先在「设置」中创建本地学习档案'));
      window.location.hash = '#/settings';
      return false;
    },

    /* ---- 主题 ---- */
    setTheme: function (t) { state.theme = t === 'cyber' ? 'cyber' : 'fresh'; document.documentElement.dataset.theme = state.theme; save(); },
    toggleTheme: function () { this.setTheme(state.theme === 'cyber' ? 'fresh' : 'cyber'); return state.theme; },
    setMotion: function (on) { state.motion = !!on; document.documentElement.dataset.motion = on ? 'on' : 'off'; save(); },

    /* ---- 内容 ---- */
    allContents: function () { return normalizeOfficial().concat(state.contents); },
    getContent: function (id) {
      var all = this.allContents();
      for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      return null;
    },
    userContents: function () { return state.contents.slice(); },
    myContents: function () { return state.contents.filter(function (c) { return !state.profile || c.authorId === 'local'; }); },
    publishedContents: function () {
      return this.allContents().filter(function (c) { return c.visibility === 'public' && c.status === 'published'; });
    },
    canView: function (c) {
      if (c.kind === 'official' || (c.visibility === 'public' && c.status === 'published')) return true;
      return this.isLoggedIn() && c.authorId === 'local';
    },
    addContent: function (c) {
      var item = Object.assign({
        id: uid('uc'), kind: 'user', authorId: 'local',
        author: state.profile ? state.profile.name : '学习者',
        sourceType: 'html', body: '', title: '未命名', summary: '', frameworkIds: [],
        tags: [], visibility: 'private', status: 'draft', license: '原创',
        version: 1, createdAt: now(), updatedAt: now(), isCase: false
      }, c);
      state.contents.unshift(item);
      save(); audit('上传内容', item.title + '（' + item.sourceType + '）');
      this.pushVersion(item);
      return item;
    },
    updateContent: function (id, patch, note) {
      var c = state.contents.filter(function (x) { return x.id === id; })[0];
      if (!c) return null;
      Object.assign(c, patch, { updatedAt: now() });
      if (note) { c.version = (c.version || 1) + 1; }
      save(); audit(note ? '编辑内容' : '更新内容状态', c.title + (note ? ' · ' + note : ''));
      if (note) this.pushVersion(c);
      return c;
    },
    deleteContent: function (id) {
      var c = state.contents.filter(function (x) { return x.id === id; })[0];
      if (c) { c.status = 'taken-down'; c.deleted = true; save(); audit('删除内容', c.title); }
    },
    pushVersion: function (c) {
      state.versions.unshift({ id: uid('ver'), contentId: c.id, version: c.version || 1, title: c.title, body: c.body, changeNote: '', at: now() });
      var mine = state.versions.filter(function (v) { return v.contentId === c.id; });
      state.versions = state.versions.filter(function (v) { return v.contentId !== c.id; }).concat(mine.slice(0, 10));
      save();
    },
    versionsOf: function (id) { return state.versions.filter(function (v) { return v.contentId === id; }); },
    rollback: function (id, versionId) {
      var v = state.versions.filter(function (x) { return x.id === versionId && x.contentId === id; })[0];
      if (!v) return false;
      this.updateContent(id, { body: v.body, title: v.title }, '回滚到 v' + v.version);
      return true;
    },

    /* ---- 跟谁学（导师 / 大咖） ---- */
    allMentors: function () { return normalizeMentors().concat(state.mentors); },
    getMentor: function (id) {
      return this.allMentors().filter(function (m) { return m.id === id; })[0] || null;
    },
    addMentor: function (m) {
      var item = Object.assign({
        id: uid('mentor'), kind: 'user', builtin: false, authorId: 'local',
        name: '未命名', title: '', intro: '', tags: [], avatar: '', docs: [],
        license: '原创', createdAt: now(), updatedAt: now()
      }, m);
      state.mentors.unshift(item);
      save(); audit('创建大咖', item.name + ' · ' + item.docs.length + ' 份文档');
      return item;
    },
    updateMentor: function (id, patch) {
      var m = state.mentors.filter(function (x) { return x.id === id; })[0];
      if (!m) return null;
      Object.assign(m, patch, { updatedAt: now() });
      save(); audit('编辑大咖资料', m.name);
      return m;
    },
    deleteMentor: function (id) {
      var m = state.mentors.filter(function (x) { return x.id === id; })[0];
      if (!m) return false;
      state.mentors = state.mentors.filter(function (x) { return x.id !== id; });
      save(); audit('删除大咖', m.name);
      return true;
    },
    addMentorDoc: function (id, doc) {
      var m = this.getMentor(id);
      if (!m || m.builtin) return null;
      var item = Object.assign({ id: uid('mdoc'), sourceType: 'html', styles: [], warnings: [], createdAt: now() }, doc);
      m.docs = (m.docs || []).concat([item]); m.updatedAt = now();
      save(); audit('上传大咖文档', m.name + ' · ' + item.title);
      return item;
    },
    deleteMentorDoc: function (id, docId) {
      var m = state.mentors.filter(function (x) { return x.id === id; })[0];
      if (!m) return false;
      m.docs = (m.docs || []).filter(function (d) { return d.id !== docId; });
      save(); audit('删除大咖文档', m.name + ' · ' + docId);
      return true;
    },

    /* ---- 进度 / 收藏 / 已学 ---- */
    nodeKey: function (pathId, idx) { return pathId + ':' + idx; },
    isDone: function (pathId, idx) { return !!state.progress[this.nodeKey(pathId, idx)]; },
    setDone: function (pathId, idx, done) {
      var k = this.nodeKey(pathId, idx);
      if (done) state.progress[k] = now(); else delete state.progress[k];
      save();
    },
    pathProgress: function (path) {
      var n = 0, self = this;
      path.nodes.forEach(function (_, i) { if (self.isDone(path.id, i)) n++; });
      return { done: n, total: path.nodes.length, pct: path.nodes.length ? Math.round(n / path.nodes.length * 100) : 0 };
    },
    isFavorite: function (id) { return state.favorites.indexOf(id) >= 0; },
    toggleFavorite: function (id) {
      var i = state.favorites.indexOf(id);
      if (i >= 0) state.favorites.splice(i, 1); else state.favorites.push(id);
      save(); return i < 0;
    },
    isLearned: function (id) { return state.learned.indexOf(id) >= 0; },
    toggleLearned: function (id) {
      var i = state.learned.indexOf(id);
      if (i >= 0) state.learned.splice(i, 1); else state.learned.push(id);
      save(); return i < 0;
    },

    /* ---- 实操成果 ---- */
    getArtifact: function (key) { return state.artifacts[key] || null; },
    setArtifact: function (key, data) { state.artifacts[key] = Object.assign({ updatedAt: now() }, data); save(); },

    /* ---- 笔记 ---- */
    addNote: function (contentId, quote, body) {
      var n = { id: uid('note'), contentId: contentId, quote: quote, body: body, at: now() };
      state.notes.unshift(n); save(); return n;
    },
    removeNote: function (id) { state.notes = state.notes.filter(function (n) { return n.id !== id; }); save(); },

    /* ---- 数据导出 / 清空 ---- */
    exportData: function () { return JSON.stringify(state, null, 2); },
    clearAll: function () {
      var theme = state.theme, motion = state.motion;
      Object.keys(state).forEach(function (k) { delete state[k]; });
      Object.assign(state, clone(DEFAULTS), { theme: theme, motion: motion });
      save();
    }
  };

  window.Store = Store;
})();
