/* ============================================================
   云端 API 客户端：管理员会话 + 上传文件到腾讯云 COS
   站点可部署在子路径（/businessEducation/），自动推导 API 前缀；
   本地静态预览无后端时降级为离线模式，不影响原有本地功能。
   ============================================================ */
(function () {
  var pathname = location.pathname.replace(/index\.html$/, '');
  var BASE = pathname.replace(/\/$/, '') + '/api';

  var state = {
    available: false, checked: false,
    loggedIn: false, username: null, role: null,
    bucket: '', region: '', prefix: ''
  };

  function notify() {
    if (window.App && window.App.render) window.App.render();
  }
  async function request(p, opts) {
    var o = opts || {};
    var res = await fetch(BASE + p, Object.assign({
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store'
    }, o));
    var data = {};
    try { data = await res.json(); } catch (e) { /* 非 JSON 响应用下方通用报错 */ }
    if (!res.ok || data.ok === false) {
      var err = new Error(data.error || ('请求失败（HTTP ' + res.status + '）'));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function refresh() {
    try {
      var h = await request('/healthz');
      state.available = true;
      if (h.cos) { state.bucket = h.cos.bucket; state.region = h.cos.region; state.prefix = h.cos.prefix; }
      try {
        var s = await request('/session');
        state.loggedIn = !!s.loggedIn; state.username = s.username || null; state.role = s.role || null;
      } catch (e) { state.loggedIn = false; state.username = null; state.role = null; }
    } catch (e) {
      state.available = false; state.loggedIn = false; state.username = null; state.role = null;
    }
    state.checked = true;
    return state;
  }

  async function login(username, password) {
    var r = await request('/login', { method: 'POST', body: JSON.stringify({ username: username, password: password }) });
    state.loggedIn = true; state.username = r.username; state.role = r.role; state.available = true;
    return r;
  }
  async function logout() {
    try { await request('/logout', { method: 'POST', body: '{}' }); } catch (e) { /* 仍清除本地登录态 */ }
    state.loggedIn = false; state.username = null; state.role = null;
    notify();
  }
  async function sessionExpired() {
    state.loggedIn = false; state.username = null; state.role = null;
    notify();
    if (window.App && window.App.toast) window.App.toast('管理员登录已失效，请重新登录');
    location.hash = '#/settings';
  }

  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result).split(',')[1] || ''); };
      fr.onerror = function () { reject(new Error('读取文件失败')); };
      fr.readAsDataURL(blob);
    });
  }
  function blobOf(data, mime) {
    return data instanceof Blob ? data : new Blob([String(data)], { type: mime || 'text/html;charset=utf-8' });
  }
  /* 上传一份文件，返回 COS 记录 { id, key, url, name, size, contentType } */
  async function upload(name, data, mime) {
    if (!state.available) throw new Error('云端服务未连接');
    if (!state.loggedIn) throw new Error('请先以管理员账号登录');
    var b64 = await toBase64(blobOf(data, mime));
    try {
      var r = await request('/upload', { method: 'POST', body: JSON.stringify({ name: name, data: b64 }) });
      return r.item;
    } catch (e) {
      if (e.status === 401) await sessionExpired();
      throw e;
    }
  }
  async function uploads(limit) {
    try { return (await request('/uploads?limit=' + (limit || 100))).items || []; }
    catch (e) { if (e.status === 401) await sessionExpired(); throw e; }
  }
  async function remove(id) {
    try { return await request('/uploads/' + encodeURIComponent(id), { method: 'DELETE' }); }
    catch (e) { if (e.status === 401) await sessionExpired(); throw e; }
  }

  function isAdmin() { return state.available && state.loggedIn && state.role === 'admin'; }
  function cosUrlAllowed(src) {
    var s = String(src || '');
    if (!/^https:\/\/[a-z0-9.-]+\.myqcloud\.com\//i.test(s)) return false;
    try {
      var u = new URL(s);
      return u.protocol === 'https:' && /\.myqcloud\.com$/i.test(u.hostname) &&
        u.pathname.indexOf('/businessEducation/uploads/') === 0;
    } catch (e) { return false; }
  }

  window.Cloud = {
    base: BASE, state: state,
    refresh: refresh, login: login, logout: logout,
    upload: upload, uploads: uploads, remove: remove,
    isAdmin: isAdmin, cosUrlAllowed: cosUrlAllowed
  };
})();
