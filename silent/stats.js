/* 大连夹胡 · 网页版访问统计（仅线上 https 版本启用） */
(function () {
  'use strict';

  // 来自云服务 publicConfig；仅公开配置，不含任何密钥
  var CLOUD_CFG = {
    endpoint: 'https://dalian-jiahu.app.workbuddy.host',
    oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
    publishableKey: 'wbpk_NGcNfVXEUph7PpcQrmpGHn_E0NZiKdHZTL1Ye0BgXH4DcZZj3L373kN'
  };
  var SDK_URL = 'https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@dev/lib/index.global.js';
  var WEB_HOST = 'dalian-jiahu.app.workbuddy.host';
  var isWeb = location.protocol === 'https:' && location.hostname === WEB_HOST;
  var cloud = null;
  var cloudPromise = null;
  var auth = null; // {u, p}，仅保存在本次会话，明文密码不写入页面源码
  try {
    var saved = JSON.parse(sessionStorage.getItem('mj_stats_auth') || 'null');
    if (saved && saved.u && saved.p) auth = saved;
  } catch (e) { auth = null; }

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      var done = false;
      s.src = src;
      s.onload = function () { if (!done) { done = true; resolve(); } };
      s.onerror = function () { if (!done) { done = true; reject(new Error('统计服务脚本加载失败')); } };
      (document.head || document.body).appendChild(s);
    });
  }

  function initCloud() {
    if (cloud) return Promise.resolve(cloud);
    if (cloudPromise) return cloudPromise;
    cloudPromise = Promise.resolve()
      .then(function () { return window.WorkBuddyCloud ? null : loadScript(SDK_URL); })
      .then(function () {
        if (!window.WorkBuddyCloud || !window.WorkBuddyCloud.createWorkBuddyCloud) {
          throw new Error('统计服务暂不可用');
        }
        cloud = window.WorkBuddyCloud.createWorkBuddyCloud({
          endpoint: CLOUD_CFG.endpoint,
          oauthRelayBaseUrl: CLOUD_CFG.oauthRelayBaseUrl,
          publishableKey: CLOUD_CFG.publishableKey
        });
        return cloud;
      })
      .catch(function (e) { cloudPromise = null; throw e; });
    return cloudPromise;
  }

  function getJSON(url, timeout) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      var finished = false;
      x.open('GET', url, true);
      x.timeout = timeout || 3500;
      x.onload = function () {
        if (finished) return;
        finished = true;
        if (x.status < 200 || x.status >= 300) { reject(new Error('IP 查询失败')); return; }
        try { resolve(JSON.parse(x.responseText)); } catch (e) { reject(e); }
      };
      x.onerror = function () { if (!finished) { finished = true; reject(new Error('IP 查询失败')); } };
      x.ontimeout = function () { if (!finished) { finished = true; reject(new Error('IP 查询超时')); } };
      x.send();
    });
  }

  function getIPInfo() {
    var sources = [
      { url: 'https://api.ipify.org?format=json', read: function (j) { return j.ip; } },
      { url: 'https://ipapi.co/json/', read: function (j) { return j.ip; } },
      { url: 'https://ipwho.is/', read: function (j) { return j.success ? j.ip : null; } }
    ];
    var i = 0;
    function next() {
      if (i >= sources.length) return Promise.resolve({ ip: '未知', source: '未知' });
      var s = sources[i++];
      return getJSON(s.url, 3500).then(function (j) {
        var ip = s.read(j);
        return ip ? { ip: String(ip).slice(0, 80), source: s.url.split('/')[2] } : next();
      }).catch(next);
    }
    return next();
  }

  function parseDevice() {
    var ua = navigator.userAgent || '';
    var os = '未知系统';
    if (/Windows NT 10\.0/.test(ua)) os = 'Windows 10/11';
    else if (/Windows NT 6\.3/.test(ua)) os = 'Windows 8.1';
    else if (/Windows/.test(ua)) os = 'Windows';
    else if (/iPhone OS (\d+)[_ ](\d+)/.test(ua)) os = 'iOS ' + RegExp.$1 + '.' + RegExp.$2;
    else if (/iPad.*OS (\d+)[_ ](\d+)/.test(ua)) os = 'iPadOS ' + RegExp.$1 + '.' + RegExp.$2;
    else if (/Android (\d+(\.\d+)?)/.test(ua)) os = 'Android ' + RegExp.$1;
    else if (/Mac OS X (\d+)[_.](\d+)/.test(ua)) os = 'macOS ' + RegExp.$1 + '.' + RegExp.$2;
    else if (/Linux/.test(ua)) os = 'Linux';

    var browser = '其他浏览器';
    if (/MicroMessenger\/([\d.]+)/.test(ua)) browser = '微信 ' + RegExp.$1;
    else if (/wxwork\/([\d.]+)/i.test(ua)) browser = '企业微信 ' + RegExp.$1;
    else if (/EdgA?\/([\d.]+)/.test(ua)) browser = 'Edge ' + RegExp.$1;
    else if (/OPR\/([\d.]+)/.test(ua)) browser = 'Opera ' + RegExp.$1;
    else if (/Firefox\/([\d.]+)/.test(ua)) browser = 'Firefox ' + RegExp.$1;
    else if (/Chrome\/([\d.]+)/.test(ua)) browser = 'Chrome ' + RegExp.$1;
    else if (/Version\/([\d.]+).*Safari/.test(ua)) browser = 'Safari ' + RegExp.$1;

    var w = window.screen && screen.width ? screen.width : 0;
    var h = window.screen && screen.height ? screen.height : 0;
    var device = '电脑';
    if (/iPad|Tablet|Pad/.test(ua) || (/Android/.test(ua) && w >= 800)) device = '平板';
    else if (/iPhone|Mobile|Android|Windows Phone/.test(ua)) device = '手机';

    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { tz = ''; }
    return {
      device: device,
      browser: browser,
      os: os,
      screen: w + 'x' + h + ' @' + (window.devicePixelRatio || 1),
      language: navigator.language || '',
      timezone: tz,
      user_agent: ua.slice(0, 600)
    };
  }

  function recordVisit() {
    if (!isWeb) return;
    var now = Date.now();
    var last = 0;
    try { last = parseInt(localStorage.getItem('mj_last_visit_v1') || '0', 10) || 0; } catch (e) { last = 0; }
    // 同一浏览器 30 分钟内只记一次，避免刷新刷次数
    if (now - last < 30 * 60 * 1000) return;
    try { localStorage.setItem('mj_last_visit_v1', String(now)); } catch (e) {}

    var d = parseDevice();
    Promise.all([getIPInfo(), initCloud()]).then(function (res) {
      var ip = res[0] || { ip: null, source: '' };
      var c = res[1];
      // 由云端函数优先从请求头取真实 IP；客户端查询仅作兜底
      return c.database.rpc('record_site_visit', {
        p_device: d.device,
        p_browser: d.browser,
        p_os: d.os,
        p_screen: d.screen,
        p_language: d.language,
        p_timezone: d.timezone,
        p_referrer: (document.referrer || '').slice(0, 500),
        p_page_path: (location.pathname + location.search).slice(0, 300),
        p_user_agent: d.user_agent,
        p_client_ip: ip.ip === '未知' ? null : ip.ip
      });
    }).catch(function () { /* 统计失败不影响游戏 */ });
  }

  function fmtTime(v) {
    if (!v) return '-';
    try {
      var d = new Date(v);
      if (isNaN(d.getTime())) return String(v).slice(0, 19).replace('T', ' ');
      return d.toLocaleString('zh-CN', { hour12: false });
    } catch (e) { return String(v).slice(0, 19); }
  }

  function renderStats(total, rows) {
    var list = rows || [];
    var ips = {}, today = 0;
    var todayStr = new Date().toISOString().slice(0, 10);
    for (var i = 0; i < list.length; i++) {
      if (list[i].ip) ips[list[i].ip] = 1;
      if (fmtTime(list[i].visited_at).indexOf(todayStr.replace(/-/g, '/')) >= 0 ||
          String(list[i].visited_at || '').slice(0, 10) === todayStr) today++;
    }
    $('statSummary').innerHTML =
      '<div class="stat-box">总访问次数<b>' + (total == null ? list.length : total) + '</b></div>' +
      '<div class="stat-box">最近 50 条中不同 IP<b>' + Object.keys(ips).length + '</b></div>' +
      '<div class="stat-box">最近记录中今日访问<b>' + today + '</b></div>' +
      '<div class="stat-box">最近一次访问<b>' + esc(fmtTime(list.length ? list[0].visited_at : '')) + '</b></div>';

    var body = '';
    if (!list.length) {
      body = '<tr><td colspan="5">暂无访问记录。线上版打开一次后即可看到。</td></tr>';
    } else {
      for (var j = 0; j < list.length; j++) {
        var r = list[j];
        body += '<tr><td>' + esc(fmtTime(r.visited_at)) + '</td>' +
          '<td>' + esc(r.ip || '未知') + (r.ip_source ? '<br><small>' + esc(r.ip_source) + '</small>' : '') + '</td>' +
          '<td>' + esc(r.device || '-') + '<br><small>' + esc(r.os || '-') + '</small></td>' +
          '<td>' + esc(r.browser || '-') + '<br><small>' + esc(r.screen || '-') + '</small></td>' +
          '<td>' + esc(r.language || '-') + '<br><small>' + esc((r.referrer || '直接访问').slice(0, 60)) + '</small></td></tr>';
      }
    }
    $('statTable').tBodies[0].innerHTML = body;
  }

  function showLoadError(msg) {
    $('statSummary').innerHTML = '<div class="stat-box">读取失败<b>' + esc(msg) + '</b></div>';
    $('statTable').tBodies[0].innerHTML = '<tr><td colspan="5">统计服务读取失败：' + esc(msg) + '</td></tr>';
  }

  function fetchStats(u, p) {
    return initCloud().then(function (c) {
      return c.database.rpc('get_site_visits', { p_user: u, p_password: p });
    });
  }

  function loadStats() {
    if (!auth) { showLogin(); return; }
    $('statSummary').innerHTML = '<div class="stat-box">读取中…</div>';
    $('statTable').tBodies[0].innerHTML = '<tr><td colspan="5">读取中…</td></tr>';
    fetchStats(auth.u, auth.p).then(function (res) {
      if (res && res.error) throw res.error;
      var d = res && res.data ? res.data : res;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) {} }
      if (d && typeof d === 'object' && !('rows' in d) && ('total' in d || 'count' in d)) {
        // 兼容 {rows:[...],total:n}
      }
      renderStats(d.total, d.rows || []);
    }).catch(function (e) {
      var msg = e && e.message ? e.message : '未知错误';
      if (/密码|权限|denied|JWT|401|403/i.test(msg)) { auth = null; try { sessionStorage.removeItem('mj_stats_auth'); } catch (er) {} }
      showLoadError(msg);
    });
  }

  function showLogin() {
    $('loginModal').classList.add('show');
    $('statPass').value = '';
    $('loginErr').textContent = '';
    setTimeout(function () { $('statUser').focus(); }, 50);
  }
  function hideLogin() { $('loginModal').classList.remove('show'); }

  function doLogin() {
    var u = ($('statUser').value || '').trim();
    var p = $('statPass').value || '';
    if (!u || !p) { $('loginErr').textContent = '请输入用户名和密码'; return; }
    $('loginErr').textContent = '验证中…';
    fetchStats(u, p).then(function (res) {
      if (res && res.error) throw res.error;
      var d = res && res.data ? res.data : res;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) {} }
      if (!d || typeof d !== 'object' || !('total' in d)) throw new Error('验证返回异常');
      auth = { u: u, p: p };
      try { sessionStorage.setItem('mj_stats_auth', JSON.stringify(auth)); } catch (e) {}
      hideLogin();
      $('statsModal').classList.add('show');
      renderStats(d.total, d.rows || []);
      $('statUser').value = ''; $('statPass').value = '';
    }).catch(function (e) {
      var msg = e && e.message ? e.message : '验证失败';
      $('loginErr').textContent = /密码|账号|credential/i.test(msg) ? '用户名或密码错误' : msg;
    });
  }

  function logout() {
    auth = null;
    try { sessionStorage.removeItem('mj_stats_auth'); } catch (e) {}
    close();
    showLogin();
  }

  function open() {
    if (!isWeb) {
      alert('访问统计仅在网页版可用');
      return;
    }
    if (!auth) { showLogin(); return; }
    $('statsModal').classList.add('show');
    loadStats();
  }
  function close() { $('statsModal').classList.remove('show'); }

  function bind() {
    var btn = $('btnStats');
    if (btn) btn.onclick = open;
    var closeBtn = $('btnCloseStats');
    if (closeBtn) closeBtn.onclick = close;
    var refresh = $('btnStatsRefresh');
    if (refresh) refresh.onclick = loadStats;
    var logoutBtn = $('btnStatsLogout');
    if (logoutBtn) logoutBtn.onclick = logout;
    var loginBtn = $('btnLogin');
    if (loginBtn) loginBtn.onclick = doLogin;
    var loginCancel = $('btnLoginCancel');
    if (loginCancel) loginCancel.onclick = hideLogin;
    var modal = $('statsModal');
    if (modal) modal.onclick = function (e) { if (e.target === modal) close(); };
    var lm = $('loginModal');
    if (lm) lm.onclick = function (e) { if (e.target === lm) hideLogin(); };
    ['statUser', 'statPass'].forEach(function (id) {
      var el = $(id);
      if (el) el.onkeydown = function (e) { if (e.key === 'Enter') doLogin(); };
    });
  }

  if (!isWeb) document.body.classList.add('offline-build');
  bind();
  window.MJStats = { open: open, refresh: loadStats, record: recordVisit };
  setTimeout(recordVisit, 400);
})();
