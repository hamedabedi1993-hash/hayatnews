/* ==========================================================================
   نسخه آفلاین HTML — لایه سازگاری (Static Snapshot Runtime)
   این فایل فقط در خروجی آفلاین (پوشه html) بارگذاری می‌شود و بدون هیچ سروری کار می‌کند:
   ۱) پاسخ‌های /api/* از داده‌های از پیش‌گرفته‌شده (snapshot-data.js) برگردانده می‌شود.
   ۲) صفحه «اخبار رصدشده» (/api/articles) به‌صورت پویا از روی داده خام فیلتر/جست‌وجو/مرتب‌سازی می‌کند.
   ۳) فیلترها و جست‌وجو در سایر صفحات به صفحه «اخبار رصدشده» هدایت می‌شوند؛ با ورود به صفحات دیگر،
      فیلترهای داده پاک می‌شوند تا داده‌های پیش‌ساخته همان صفحه نمایش داده شود.
   ۴) خروجی‌گیری فایل، رصد خبری، ذخیره‌سازی و ویرایش داده در این نسخه غیرفعال و شفاف اعلام می‌شود.
   ========================================================================== */
(function () {
  'use strict';

  var S = window.__EMDAD_SNAPSHOT__;
  if (!S) { console.warn('snapshot-data.js بارگذاری نشده است.'); return; }

  var STORE_KEY = 'emdad-monitor-filters-v1';
  var EXPORT_MARK = '__offline_export__';
  var DATA_FILTER_KEYS = ['q', 'source', 'province', 'county', 'topic', 'sentiment', 'news_status', 'relevance', 'content_status', 'cluster'];
  var MUTATION_MSG = 'این نسخه، خروجی آفلاین (HTML) سامانه است؛ رصد خبری، ذخیره‌سازی، ویرایش، نشان‌گذاری و بازتحلیل در آن ممکن نیست. برای این عملیات از نسخه اصلی سامانه استفاده کنید.';
  var EXPORT_MSG = 'خروجی‌گیری فایل (Excel / PDF / Word) در نسخه آفلاین HTML فعال نیست؛ برای دریافت خروجی از نسخه اصلی (سروری) سامانه استفاده کنید.';
  var GEOJSON_RE = /\/data\/iran-provinces\.geojson$/;

  /* ------------------------------ ابزارهای متنی ------------------------------ */
  var ARABIC_MAP = { 'ي': 'ی', 'ى': 'ی', 'ئ': 'ی', 'ك': 'ک', 'ة': 'ه', 'ۀ': 'ه', 'ﻻ': 'لا', 'أ': 'ا', 'إ': 'ا', 'ٱ': 'ا', 'ؤ': 'و', 'ٲ': 'ا', 'ٳ': 'ا' };
  function normalizePersian(input) {
    var s = String(input === null || input === undefined ? '' : input);
    try { s = s.normalize('NFC'); } catch (e) { /* ignore */ }
    s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, ' ');
    s = s.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
    s = s.replace(/[يكىئةۀأإٱؤ]/g, function (ch) { return ARABIC_MAP[ch] || ch; });
    s = s.replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); });
    s = s.replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
    s = s.replace(/[_\-–—•·|/\\()\[\]{}«»"'`~!@#$%^&*+=,.;:?؟،…<>]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }
  function norm(input) { return normalizePersian(input).toLowerCase(); }

  function escHtml(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function faDate(iso, withTime) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    try {
      var opts = { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric' };
      if (withTime !== false) { opts.hour = '2-digit'; opts.minute = '2-digit'; }
      return new Intl.DateTimeFormat('fa-IR-u-ca-persian', opts).format(d);
    } catch (e) { return String(iso); }
  }
  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

  function jsonRes(obj, status) {
    var code = status || 200;
    return new Response(JSON.stringify(obj), { status: code, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  }
  function apiPathOf(pathname) {
    var i = pathname.indexOf('/api/');
    return i >= 0 ? pathname.slice(i) : pathname;
  }
  function normKey(path, params) {
    var pairs = [];
    params.forEach(function (v, k) { pairs.push([k, v]); });
    pairs.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    var qs = pairs.map(function (p) { return encodeURIComponent(p[0]) + '=' + encodeURIComponent(p[1]); }).join('&');
    return path + (qs ? '?' + qs : '');
  }

  /* -------------------------- موتور آفلاین صفحه اخبار ------------------------- */
  var RAW = S.articles || [];
  var SNAP_NOW = new Date(S.generatedAt);
  var SLIM_KEYS = ['id', 'source_id', 'source_name', 'source_slug', 'source_kind', 'title', 'summary', 'url', 'author', 'published_at', 'published_label', 'collected_at',
    'content_status', 'content_status_label', 'content_length', 'word_count', 'province', 'county', 'scope_level', 'scope_label', 'primary_topic', 'topic_label',
    'relevance_level', 'relevance_label', 'relevance_score', 'relevance_reason', 'sentiment', 'sentiment_label', 'sentiment_score', 'sentiment_confidence',
    'sentiment_reason', 'sentiment_evidence', 'sentiment_quote_influence', 'news_status', 'news_status_label', 'status_basis', 'cluster_id', 'cluster_similarity',
    'is_bookmarked', 'is_important', 'manual_fields', 'analyzed_by', 'image_url'];

  function slimOf(r) {
    var o = {};
    for (var i = 0; i < SLIM_KEYS.length; i++) { var k = SLIM_KEYS[i]; if (r[k] !== undefined) o[k] = r[k]; }
    return o;
  }
  function listOf(v) { return String(v || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  function countBy(rows, key) {
    var m = {};
    for (var i = 0; i < rows.length; i++) { var v = rows[i][key]; if (v === null || v === undefined) v = 'none'; m[v] = (m[v] || 0) + 1; }
    return m;
  }
  function pickupOf(r) { return (r._x && r._x.cluster_source_count) || 1; }

  /** بازتولید منطق /api/articles سرور روی داده خام از پیش گرفته‌شده (همان فیلترها، بازه، مرتب‌سازی و صفحه‌بندی) */
  function offlineArticles(params) {
    var daysRaw = params.get('days');
    var days = Math.max(1, Math.min(400, Number(daysRaw || 7)));
    var toRaw = params.get('to'), fromRaw = params.get('from');
    var isDateOnly = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); };
    var to = toRaw ? new Date(toRaw) : new Date(SNAP_NOW.getTime());
    if (isNaN(to.getTime())) to = new Date(SNAP_NOW.getTime());
    if (toRaw && isDateOnly(toRaw)) to = new Date(toRaw + 'T23:59:59.999Z');
    var from;
    if (fromRaw) {
      from = isDateOnly(fromRaw) ? new Date(fromRaw + 'T00:00:00.000Z') : new Date(fromRaw);
      if (isNaN(from.getTime())) from = new Date(to.getTime() - days * 86400000);
    } else if (daysRaw === 'all') from = new Date('2000-01-01T00:00:00Z');
    else from = new Date(to.getTime() - days * 86400000);

    var fromMs = from.getTime(), toMs = to.getTime();
    var fSource = listOf(params.get('source')), fProvince = listOf(params.get('province')), fCounty = listOf(params.get('county'));
    var fTopic = listOf(params.get('topic')), fSentiment = listOf(params.get('sentiment')), fStatus = listOf(params.get('news_status'));
    var fRelevance = listOf(params.get('relevance')), fContent = listOf(params.get('content_status'));
    var qraw = String(params.get('q') || '').trim();
    var qTokens = norm(qraw).split(' ').filter(Boolean);
    var onlyImportant = params.get('important') === '1';
    var onlyBookmarked = params.get('bookmarked') === '1';
    var onlyReview = params.get('review') === '1';
    var clusterRaw = params.get('cluster');
    var hasCluster = clusterRaw !== null && clusterRaw !== undefined && String(clusterRaw) !== '';

    var base = RAW.filter(function (r) {
      var t = new Date(r.published_at).getTime();
      if (!(t >= fromMs && t <= toMs)) return false;
      if (fSource.length && !(fSource.indexOf(String(r.source_id)) >= 0 || fSource.indexOf(r.source_slug) >= 0)) return false;
      if (fProvince.length && !(fProvince.indexOf(r.province) >= 0 || (fProvince.indexOf('__none__') >= 0 && !r.province))) return false;
      if (fCounty.length && fCounty.indexOf(r.county) < 0) return false;
      if (fTopic.length && fTopic.indexOf(r.primary_topic) < 0) return false;
      if (fSentiment.length && fSentiment.indexOf(r.sentiment) < 0) return false;
      if (fStatus.length && fStatus.indexOf(r.news_status) < 0) return false;
      if (fRelevance.length && fRelevance.indexOf(r.relevance_level) < 0) return false;
      if (fContent.length && fContent.indexOf(r.content_status) < 0) return false;
      if (onlyImportant && !r.is_important) return false;
      if (onlyBookmarked && !r.is_bookmarked) return false;
      if (onlyReview && !(r._x && r._x.needs_review)) return false;
      if (hasCluster && String(r.cluster_id) !== String(clusterRaw)) return false;
      if (qTokens.length) {
        var x = r._x || {};
        var hay = norm((r.title || '') + ' ' + (r.summary || '') + ' ' + (x.content || '') + ' ' + (r.source_name || '') + ' ' + (x.cluster_title || ''));
        for (var i = 0; i < qTokens.length; i++) if (hay.indexOf(qTokens[i]) < 0) return false;
      }
      return true;
    });

    var facets = {
      relevance: countBy(base, 'relevance_level'), sentiment: countBy(base, 'sentiment'), news_status: countBy(base, 'news_status'),
      content_status: countBy(base, 'content_status'), topics: countBy(base, 'primary_topic')
    };

    var excludeUnrelated = params.get('exclude_unrelated') === '1';
    var rows = excludeUnrelated ? base.filter(function (r) { return r.relevance_level !== 'unrelated'; }) : base.slice();

    var sort = params.get('sort') || 'newest';
    var ts = function (r) { return new Date(r.published_at).getTime() || 0; };
    var newest = function (a, b) { return ts(b) - ts(a); };
    if (sort === 'oldest') rows.sort(function (a, b) { return ts(a) - ts(b); });
    else if (sort === 'relevant') rows.sort(function (a, b) { return (b.relevance_score || 0) - (a.relevance_score || 0) || newest(a, b); });
    else if (sort === 'pickup') rows.sort(function (a, b) { return pickupOf(b) - pickupOf(a) || newest(a, b); });
    else if (sort === 'confidence') rows.sort(function (a, b) { return (b.sentiment_confidence || 0) - (a.sentiment_confidence || 0) || newest(a, b); });
    else rows.sort(newest);

    var limit = Math.min(200, Math.max(1, Number(params.get('limit') || 30)));
    var page = Math.max(1, Number(params.get('page') || 1));
    var total = rows.length;
    var pages = Math.max(1, Math.ceil(total / limit));
    var items = rows.slice((page - 1) * limit, page * limit).map(slimOf);
    return {
      items: items, page: page, limit: limit, total: total, pages: pages,
      range: { from: from.toISOString(), to: to.toISOString(), fromLabel: faDate(from.toISOString(), false), toLabel: faDate(to.toISOString(), false) },
      facets: facets,
      applicable: { days: daysRaw === 'all' ? null : days, from: from.toISOString(), to: to.toISOString(), q: qraw, source: fSource, province: fProvince, county: fCounty, topic: fTopic, sentiment: fSentiment, news_status: fStatus, relevance: fRelevance }
    };
  }

  /* ------------------------------ مسیریاب API ------------------------------- */
  function handleApi(method, path, params, init) {
    if (method !== 'GET') {
      if (method === 'POST' && path === '/api/assistant/ask') {
        var body = {};
        try { body = JSON.parse((init && init.body) || '{}'); } catch (e) { body = {}; }
        var question = String(body.question || '').trim().replace(/\s+/g, ' ');
        var qdays = String(Number(body.days) || 7);
        var k = 'ask|' + question + '|' + qdays;
        if (S.assistant && has(S.assistant, k)) return jsonRes(S.assistant[k]);
        return jsonRes({
          answer: 'در نسخه آفلاین HTML، پاسخ‌های دستیار فقط برای «پرسش‌های پیشنهادی» (دکمه‌های بالای صفحه) از پیش تولید شده‌اند و پرسش آزاد به‌صورت زنده پردازش نمی‌شود.\n\nبرای دریافت پاسخ تحلیلی از داده‌های واقعی، یکی از پرسش‌های پیشنهادی را انتخاب کنید یا نسخه اصلی (سروری) سامانه را اجرا کنید.',
          sources: [], mode: 'local', intent: '', window: null, offline: true
        });
      }
      return jsonRes({ error: MUTATION_MSG }, 403);
    }

    if (path === '/api/articles') {
      try { return jsonRes(offlineArticles(params)); }
      catch (e) { return jsonRes({ error: 'خطای داخلی نسخه آفلاین در فیلتر اخبار: ' + (e && e.message ? e.message : e) }, 500); }
    }

    var key = normKey(path, params);
    if (has(S.api, key)) return jsonRes(S.api[key]);

    // پیام‌های شفاف برای درخواست‌هایی که در عکس لحظه‌ای موجود نیستند
    if (path === '/api/bulletins') {
      return jsonRes({ error: 'در نسخه آفلاین HTML، بولتن‌های روزانه/هفتگی/ماهانه بدون فیلتر موضوع و استان در دسترس‌اند؛ برای بولتن تفکیک‌شده به موضوع یا استان از نسخه اصلی سامانه استفاده کنید.' }, 409);
    }
    if (params.get('save') === '1') {
      return jsonRes({ error: 'ذخیره گزارش یا بولتن در نسخه آفلاین HTML غیرفعال است؛ برای ذخیره از نسخه اصلی سامانه استفاده کنید.' }, 409);
    }
    var hasData = false;
    for (var i = 0; i < DATA_FILTER_KEYS.length; i++) { if (params.get(DATA_FILTER_KEYS[i])) { hasData = true; break; } }
    if (hasData || params.get('important') === '1' || params.get('bookmarked') === '1' || params.get('review') === '1' || params.get('cluster')) {
      return jsonRes({ error: 'در نسخه آفلاین HTML، جست‌وجو و فیلترهای پویا فقط روی صفحه «اخبار رصدشده» اعمال می‌شوند. لطفاً فیلترها را از نوار بالا حذف کنید (×) یا به صفحه «اخبار رصدشده» بروید.' }, 409);
    }
    return jsonRes({ error: 'این درخواست در نسخه آفلاین HTML موجود نیست. نسخه آفلاین یک عکس لحظه‌ای از داده‌هاست و صفحات و بازه‌های پیش‌فرض (۲۴ ساعت، ۷، ۱۵ و ۳۰ روز) به‌همراه صفحه پویای «اخبار رصدشده» را پشتیبانی می‌کند.' }, 404);
  }

  /* --------------------------- جایگزینی window.fetch -------------------------- */
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : ((input && input.url) || '');
    var method = String((init && init.method) || 'GET').toUpperCase();
    var u;
    try { u = new URL(url, location.href); } catch (e) { return realFetch ? realFetch(input, init) : Promise.reject(e); }
    if (GEOJSON_RE.test(u.pathname)) {
      if (window.__EMDAD_GEOJSON__) {
        return Promise.resolve(new Response(JSON.stringify(window.__EMDAD_GEOJSON__), { status: 200, headers: { 'Content-Type': 'application/geo+json; charset=utf-8' } }));
      }
    }
    if (u.pathname.indexOf('/api/') >= 0) {
      try { return Promise.resolve(handleApi(method, apiPathOf(u.pathname), u.searchParams, init)); }
      catch (e) { return Promise.resolve(jsonRes({ error: 'خطای داخلی نسخه آفلاین: ' + (e && e.message ? e.message : e) }, 500)); }
    }
    if (realFetch) return realFetch(input, init);
    return Promise.reject(new Error('fetch در دسترس نیست'));
  };

  /* --------------------------------- اعلان‌ها --------------------------------- */
  function snapToast(msg, type, ms) {
    try { if (window.App && window.App.toast) { window.App.toast(msg, type || 'info', ms || 4200); return; } } catch (e) { /* ignore */ }
    var host = document.getElementById('toasts');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(function () { el.remove(); }, 320); }, ms || 4200);
  }
  function exportNotice() { snapToast(EXPORT_MSG, 'warn', 4800); }

  function injectBanner() {
    if (document.getElementById('snapBanner')) return;
    var main = document.querySelector('.main');
    var topbar = main ? main.querySelector('.topbar') : null;
    if (!main) return;
    var b = document.createElement('div');
    b.className = 'snap-banner'; b.id = 'snapBanner'; b.setAttribute('role', 'note');
    b.innerHTML = '<span class="sb-ico" aria-hidden="true">📦</span><div><b>نسخه آفلاین HTML — عکس لحظه‌ای داده‌ها</b>'
      + '<span class="sb-sep">•</span>داده‌های واقعی تا <b>' + escHtml(S.generatedAtLabel || '') + '</b>'
      + '<span class="sb-sep">•</span>جست‌وجو و فیلترهای پویا در صفحه «اخبار رصدشده» فعال است'
      + '<span class="sb-sep">•</span>رصد خبری، ذخیره‌سازی، ویرایش و خروجی فایل در این نسخه غیرفعال‌اند.</div>';
    if (topbar) main.insertBefore(b, topbar.nextSibling);
    else main.insertBefore(b, main.firstChild);
  }

  /* ---------------------- یکپارچه‌سازی با هسته برنامه (App) ------------------- */
  var lastHash = '';
  var renderedOnce = false;
  var exportSeq = 0;
  function parseRoute() {
    var raw = location.hash.replace(/^#\/?/, '');
    var seg = raw.split('?')[0].split('/').filter(Boolean)[0] || 'dashboard';
    try { return decodeURIComponent(seg); } catch (e) { return seg; }
  }
  function saveStore(App) { try { localStorage.setItem(STORE_KEY, JSON.stringify(App.state.filters)); } catch (e) { /* ignore */ } }

  function wrapApp() {
    var App = window.App;
    if (!App || App.__snapWrapped) return;
    App.__snapWrapped = true;
    var origRender = App.renderRoute;
    var origGo = App.applyFiltersAndGo;

    // خروجی‌گیری فایل غیرفعال است: لینک‌های خروجی به یک مسیر نشانه‌دار محلی تبدیل می‌شوند
    App.exportUrl = function () { exportSeq += 1; return '#/' + EXPORT_MARK + exportSeq; };
    // در نسخه آفلاین همه «رفتن به اخبار با فیلتر»ها روی صفحه اخبار (موتور پویا) انجام می‌شود
    App.applyFiltersAndGo = function (patch) { return origGo.call(App, patch, '#/news'); };
    // پارامتر cluster (نمایش اخبار یک رویداد) در App.qs اصلی ارسال نمی‌شد؛ در نسخه آفلاین به موتور پویا اضافه می‌شود
    var origQs = App.qs;
    App.qs = function (extra, override) {
      var s = origQs.call(App, extra, override);
      var f = Object.assign({}, App.state.filters, override || {});
      if (f.cluster !== undefined && f.cluster !== null && String(f.cluster) !== '') {
        s += (s ? '&' : '') + 'cluster=' + encodeURIComponent(String(f.cluster));
      }
      return s;
    };

    App.renderRoute = function () {
      // مسیر نشانه‌دار خروجی آفلاین: اعلان + بازگشت به همان صفحه بدون تغییر
      if (location.hash.indexOf(EXPORT_MARK) >= 0) {
        exportNotice();
        var back = lastHash || '#/dashboard';
        try { history.replaceState(null, '', back); } catch (e) { location.hash = back; }
        if (!renderedOnce) { renderedOnce = true; lastHash = back; return origRender.apply(App, arguments); }
        return undefined;
      }
      var route = parseRoute();
      if (route !== 'news') {
        var f = App.state.filters || {};
        var changed = false;
        DATA_FILTER_KEYS.forEach(function (k) { if (f[k] !== '' && f[k] !== undefined && f[k] !== null) { f[k] = ''; changed = true; } });
        if (f.days === 'custom' || f.days === 'all') { f.days = '7'; f.from = ''; f.to = ''; changed = true; }
        if (changed) {
          saveStore(App);
          try { App.syncFilterUI && App.syncFilterUI(); } catch (e) { /* ignore */ }
          snapToast('در نسخه آفلاین HTML، جست‌وجو و فیلترها فقط روی صفحه «اخبار رصدشده» اعمال می‌شوند؛ فیلترها برای نمایش این صفحه پاک شد.', 'info', 5000);
        }
      }
      lastHash = location.hash || '#/dashboard';
      renderedOnce = true;
      return origRender.apply(App, arguments);
    };

    // قلاب فراخوانی‌شده از applyFilterChange در app.js (نسخه آفلاین app.js)
    S.onFilterChange = function (patch) {
      var route = App.currentRoute || parseRoute();
      if (route === 'news') return false; // در صفحه اخبار، فیلترها به‌صورت پویا روی داده خام اعمال می‌شوند
      var f = App.state.filters || {};
      var p = patch || {};
      var merged = {};
      Object.keys(f).forEach(function (k) { merged[k] = f[k]; });
      Object.keys(p).forEach(function (k) { merged[k] = p[k]; });
      var v = String(merged.days === undefined || merged.days === null ? '' : merged.days);
      var hasFromTo = Boolean(merged.from || merged.to);
      var dataActive = DATA_FILTER_KEYS.some(function (k) { var x = merged[k]; return x !== '' && x !== undefined && x !== null; });
      var preset = ['1', '7', '15', '30'].indexOf(v) >= 0 && !hasFromTo;
      var customIncomplete = v === 'custom' && !hasFromTo;
      // تغییر بازه به یکی از بازه‌های پیش‌ساخته (یا باز کردن فیلد بازه دلخواه) در همین صفحه مجاز است
      if (!dataActive && (preset || customIncomplete)) return false;
      Object.keys(p).forEach(function (k) { f[k] = p[k]; });
      saveStore(App);
      try { App.syncFilterUI && App.syncFilterUI(); } catch (e) { /* ignore */ }
      snapToast('در نسخه آفلاین HTML، فیلترهای پویا (جست‌وجو، رسانه، استان، موضوع، رویکرد و…) روی صفحه «اخبار رصدشده» اعمال می‌شوند.', 'info', 4600);
      if (location.hash === '#/news' || location.hash.indexOf('#/news?') === 0) App.renderRoute(); else location.hash = '#/news';
      return true;
    };
  }

  function boot() {
    try { injectBanner(); } catch (e) { /* ignore */ }
    try { wrapApp(); } catch (e) { console.error('snapshot wrap failed', e); }
  }

  // کلیک روی هر لینکی که مستقیم به /api/ اشاره دارد (مثل خروجی PDF بولتن) → اعلان به‌جای ناوبری
  document.addEventListener('click', function (e) {
    var t = e.target;
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!a) return;
    var raw = a.getAttribute('href') || '';
    if (raw.indexOf('/api/') >= 0 || raw.indexOf(EXPORT_MARK) >= 0) {
      e.preventDefault(); e.stopPropagation();
      exportNotice();
    }
  }, true);

  // snapshot.js در انتهای index.html (پس از app.js و صفحات) بارگذاری می‌شود؛ بنابراین همین‌جا
  // به‌صورت همگام fetch و App را پیش از اجرای start() (رویداد DOMContentLoaded) آماده می‌کنیم.
  if (window.App && document.querySelector('.main')) boot();
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
