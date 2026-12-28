/* ==========================================================================
   هسته برنامه: وضعیت، مسیریابی، فیلترها، API، کشو، مودال، اعلان‌ها
   ========================================================================== */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const FILTER_KEYS = ['days', 'from', 'to', 'q', 'source', 'province', 'county', 'topic', 'sentiment', 'news_status', 'relevance', 'content_status'];
  const STORE_KEY = 'emdad-monitor-filters-v1';

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fa(n, digits) {
    const num = Number(n);
    if (!Number.isFinite(num)) return '۰';
    try {
      if (digits !== undefined) return num.toLocaleString('fa-IR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
      return num.toLocaleString('fa-IR');
    } catch { return String(n); }
  }
  function faDec(n, d = 1) {
    const num = Number(n);
    if (!Number.isFinite(num)) return '۰';
    try { return num.toLocaleString('fa-IR', { maximumFractionDigits: d }); } catch { return String(n); }
  }
  function faPct(n, d = 1) { return `${faDec(n, d)}٪`; }
  function faDate(iso, withTime = true) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try {
      const opts = { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric' };
      if (withTime) { opts.hour = '2-digit'; opts.minute = '2-digit'; }
      return new Intl.DateTimeFormat('fa-IR-u-ca-persian', opts).format(d);
    } catch { return String(iso); }
  }
  function faShortDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    try { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', month: 'short', day: 'numeric' }).format(d); } catch { return String(iso); }
  }
  function relTime(iso) {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diff)) return '';
    const m = Math.round(diff / 60000);
    if (m < 1) return 'لحظه‌ای پیش';
    if (m < 60) return `${fa(m)} دقیقه پیش`;
    const h = Math.round(m / 60);
    if (h < 24) return `${fa(h)} ساعت پیش`;
    const d = Math.round(h / 24);
    if (d < 31) return `${fa(d)} روز پیش`;
    return faDate(iso, false);
  }
  function debounce(fn, ms = 250) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  function truncate(s, n = 120) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  /* ---------------------------------- API ---------------------------------- */
  async function api(path, { method = 'GET', body, signal } = {}) {
    const res = await fetch(`/api${path}`, {
      method, signal, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    let data = null;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) { try { data = await res.json(); } catch { data = null; } }
    else { try { data = await res.text(); } catch { data = null; } }
    if (!res.ok) {
      const msg = (data && typeof data === 'object' && data.error) ? data.error : (typeof data === 'string' && data ? data : `خطای سرور (HTTP ${res.status})`);
      const err = new Error(msg); err.status = res.status; throw err;
    }
    return data;
  }

  /* --------------------------------- state --------------------------------- */
  const App = {
    meta: null,
    state: { filters: loadFilters() },
    pages: {}, // registered by page scripts
    navHints: {}, // extra route -> nav key
    chartCleanups: [],
    renderSeq: 0,
    currentRoute: '',
    currentParams: {},
    lastDataAt: null,
    ingestTimer: null,
    drawerArticleId: null
  };

  function defaultFilters() {
    return { days: '7', from: '', to: '', q: '', source: '', province: '', county: '', topic: '', sentiment: '', news_status: '', relevance: '', content_status: '' };
  }
  function loadFilters() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      const f = { ...defaultFilters(), ...(raw || {}) };
      if (!['1', '7', '15', '30', 'custom', 'all'].includes(String(f.days))) f.days = '7';
      if (f.days === 'custom' && (!f.from || !f.to)) { f.days = '7'; f.from = ''; f.to = ''; }
      for (const k of FILTER_KEYS) if (f[k] === null || f[k] === undefined) f[k] = '';
      return f;
    } catch { return defaultFilters(); }
  }
  function saveFilters() { try { localStorage.setItem(STORE_KEY, JSON.stringify(App.state.filters)); } catch { /* ignore */ } }

  /** ساخت QueryString از فیلترهای سراسری + پارامترهای اضافه */
  App.qs = function (extra = {}, override = null) {
    const f = { ...App.state.filters, ...(override || {}) };
    const p = new URLSearchParams();
    for (const k of ['q', 'source', 'province', 'county', 'topic', 'sentiment', 'news_status', 'relevance', 'content_status']) {
      if (f[k] !== '' && f[k] !== undefined && f[k] !== null) p.set(k, String(f[k]));
    }
    const hasRange = f.from && f.to && f.days === 'custom';
    if (hasRange) { p.set('from', f.from); p.set('to', f.to); }
    else if (f.days === 'all') p.set('days', 'all');
    else p.set('days', ['1', '7', '15', '30'].includes(String(f.days)) ? String(f.days) : '7');
    for (const [k, v] of Object.entries(extra || {})) {
      if (v === undefined || v === null || v === '' || v === false) continue;
      if (Array.isArray(v)) { if (v.length) p.set(k, v.join(',')); } else p.set(k, String(v === true ? '1' : v));
    }
    return p.toString();
  };

  /** افزودن پارامترهای فیلتر سراسری به یک URL (برای دانلود خروجی‌ها) */
  App.exportUrl = function (path, extra = {}) {
    const qs = App.qs(extra);
    return `/api${path}${path.includes('?') ? '&' : '?'}${qs}`;
  };

  App.$ = $; App.$$ = $$; App.esc = esc; App.fa = fa; App.faDec = faDec; App.faPct = faPct; App.faDate = faDate; App.faShortDate = faShortDate;
  App.relTime = relTime; App.debounce = debounce; App.truncate = truncate; App.api = api;
  App.registerPage = function (route, page) { App.pages[route] = page; };
  App.hint = function (map) { Object.assign(App.navHints, map); };

  App.metaLabel = function (list, id) {
    if (id === null || id === undefined) return '';
    const found = (App.meta && App.meta[list] || []).find(x => String(x.id) === String(id));
    return found ? found.label : String(id);
  };

  /* ------------------------------ badges / UI ------------------------------ */
  App.sentimentBadge = function (s, label) {
    const map = { positive: ['مثبت', '👍'], negative: ['منفی', '👎'], neutral: ['خنثی', '➖'] };
    const [t, ic] = map[s] || [label || 'نامشخص', '•'];
    return `<span class="badge b-${esc(s || 'neutral')}">${ic} ${esc(label || t)}</span>`;
  };
  App.statusBadge = function (s, label) {
    const cls = { exclusive: 'b-amber', produced: 'b-blue', repost: 'b-gray', supplementary: 'b-navy' }[s] || 'b-gray';
    const t = { exclusive: 'اختصاصی', produced: 'تولیدی', repost: 'بازنشر', supplementary: 'گزارش تکمیلی' }[s] || label || s || '—';
    return `<span class="badge ${cls}">${esc(label || t)}</span>`;
  };
  App.relevanceBadge = function (level, label) {
    const cls = { fully_related: 'b-green', related: 'b-blue', indirect: 'b-amber', unrelated: 'b-gray' }[level] || 'b-gray';
    return `<span class="badge ${cls}">${esc(label || level || '—')}</span>`;
  };
  App.contentBadge = function (status, label) {
    const cls = { full: 'b-green', partial: 'b-amber', metadata_only: 'b-gray' }[status] || 'b-gray';
    const t = { full: 'متن کامل', partial: 'متن بخشی', metadata_only: 'فقط عنوان/خلاصه' }[status] || label || status;
    return `<span class="badge ${cls}" title="${esc(label || '')}">${esc(t)}</span>`;
  };
  App.topicBadge = function (id, label) { return `<span class="badge b-navy">${esc(label || App.metaLabel('topics', id) || 'سایر')}</span>`; };
  App.scopeBadge = function (scope, label) {
    const t = { national: 'ملی', provincial: 'استانی', city: 'شهرستانی' }[scope] || label || '—';
    return `<span class="chip">${esc(t)}</span>`;
  };
  App.badge = function (text, cls = 'b-gray') { return `<span class="badge ${cls}">${esc(text)}</span>`; };
  App.flag = function (cond, text, cls = 'b-red') { return cond ? `<span class="badge ${cls}">${esc(text)}</span>` : ''; };
  App.empty = function (title, big = '📭', sub = '') { return `<div class="empty"><span class="big">${big}</span><div>${esc(title)}</div>${sub ? `<div class="small mt">${esc(sub)}</div>` : ''}</div>`; };
  App.errorBlock = function (msg) { return `<div class="error-block">⚠️ ${esc(msg || 'خطای نامشخص')}</div>`; };
  App.loading = function (text = 'در حال بارگذاری…') { return `<div class="loading-block"><div class="spinner"></div><p>${esc(text)}</p></div>`; };

  /** کارت خبر تک‌ردیفی (خبر رصدشده) */
  App.articleItem = function (a, opts = {}) {
    const unrel = a.relevance_level === 'unrelated';
    const badges = [
      App.sentimentBadge(a.sentiment, a.sentiment_label),
      App.topicBadge(a.primary_topic, a.topic_label),
      opts.showRelevance !== false ? App.relevanceBadge(a.relevance_level, a.relevance_label) : '',
      opts.showStatus !== false ? App.statusBadge(a.news_status, a.news_status_label) : '',
      a.cluster_source_count > 1 ? App.badge(`پوشش ${fa(a.cluster_source_count)} رسانه`, 'b-blue') : '',
      a.needs_review && a.cluster_source_count > 1 ? App.badge('نیازمند بازبینی', 'b-amber') : '',
      a.content_status !== 'full' && opts.showContent !== false ? App.contentBadge(a.content_status, '') : '',
      a.is_important ? App.badge('مهم', 'b-red') : '',
      a.is_bookmarked ? App.badge('نشان‌شده', 'b-amber') : ''
    ].filter(Boolean).join('');
    const sum = opts.summary === false ? '' : (a.summary ? `<p class="n-sum">${esc(a.summary)}</p>` : '');
    return `<div class="news-item ${unrel ? 'unrelated' : ''}" data-id="${a.id}">
      <div class="n-side">
        ${App.sentimentBadge(a.sentiment, a.sentiment_label)}
        ${opts.side || ''}
      </div>
      <div class="n-body">
        <div class="n-meta">
          <b>${esc(a.source_name || '—')}</b>
          <span>🕒 ${esc(a.published_label || faDate(a.published_at))}</span>
          ${a.province ? `<span>📍 ${esc(a.province)}${a.county ? ' / ' + esc(a.county) : ''}</span>` : ''}
          ${a.author ? `<span>✍️ ${esc(a.author)}</span>` : ''}
          ${a.cluster_similarity !== null && a.cluster_similarity !== undefined && a.cluster_id ? `<span>شباهت خوشه: ${faDec(a.cluster_similarity, 2)}</span>` : ''}
        </div>
        <button type="button" class="n-title" data-open="${a.id}">${esc(a.title)}</button>
        ${sum}
        <div class="badges" style="margin-top:6px">${badges}</div>
      </div>
      <div class="n-actions">
        <button type="button" class="star-btn ${a.is_bookmarked ? 'on' : ''}" data-bookmark="${a.id}" data-val="${a.is_bookmarked ? 1 : 0}" title="نشان‌گذاری">${a.is_bookmarked ? '★' : '☆'}</button>
        <button type="button" class="star-btn imp ${a.is_important ? 'on' : ''}" data-important="${a.id}" data-val="${a.is_important ? 1 : 0}" title="علامت‌گذاری به‌عنوان مهم">⚑</button>
        <a class="btn btn-ghost btn-xs" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer" title="مشاهده صفحه اصل خبر">منبع ↗</a>
      </div>
    </div>`;
  };

  /* --------------------------------- toast --------------------------------- */
  function toast(msg, type = 'info', ms = 3800) {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, ms);
  }
  App.toast = toast;

  /* --------------------------------- modal --------------------------------- */
  function openModal({ title, body, wide = false, onMount }) {
    const ov = $('#modalOverlay');
    $('#modalTitle').textContent = title || '';
    $('#modalBody').innerHTML = body || '';
    $('.modal', ov).classList.toggle('wide', Boolean(wide));
    ov.hidden = false;
    document.body.style.overflow = 'hidden';
    if (onMount) onMount($('#modalBody'));
  }
  function closeModal() { $('#modalOverlay').hidden = true; if (!$('#drawer').classList.contains('open')) document.body.style.overflow = ''; }
  App.modal = openModal; App.closeModal = closeModal;
  App.confirm = function (text, okLabel = 'تأیید') {
    return new Promise((resolve) => {
      openModal({
        title: 'تأیید عملیات',
        body: `<p style="font-size:13.5px;line-height:2">${esc(text)}</p>
          <div class="toolbar" style="margin-top:12px;justify-content:flex-end">
            <button class="btn btn-ghost" id="cfNo">انصراف</button>
            <button class="btn btn-primary" id="cfYes">${esc(okLabel)}</button>
          </div>`,
        onMount(el) {
          $('#cfNo', el).onclick = () => { closeModal(); resolve(false); };
          $('#cfYes', el).onclick = () => { closeModal(); resolve(true); };
        }
      });
    });
  };

  /* ------------------------------- sidebar etc. ------------------------------ */
  function openSidebar() { $('#sidebar').classList.add('open'); $('#sidebarOverlay').classList.add('show'); }
  function closeSidebar() { $('#sidebar').classList.remove('open'); $('#sidebarOverlay').classList.remove('show'); }

  /* --------------------------------- charts -------------------------------- */
  App.trackChart = function (disposeFn) { App.chartCleanups.push(disposeFn); };
  App.disposeCharts = function () {
    for (const fn of App.chartCleanups) { try { fn(); } catch { /* ignore */ } }
    App.chartCleanups = [];
    if (App.disposeCloudDiscs) { try { App.disposeCloudDiscs(); } catch { /* ignore */ } }
    if (window.Charts && Charts.disposeAll) Charts.disposeAll();
  };

  /* ------------------------------ hash routing ----------------------------- */
  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [pathPart, queryPart] = raw.split('?');
    const segs = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
    const params = {};
    new URLSearchParams(queryPart || '').forEach((v, k) => { params[k] = v; });
    const route = segs[0] || 'dashboard';
    if (segs[1]) params.id = segs[1];
    return { route, params };
  }
  App.navTo = function (hash) { if (location.hash === hash) App.renderRoute(); else location.hash = hash; };

  function setActiveNav(route) {
    const key = App.navHints[route] || route;
    $$('#mainNav .nav-item').forEach(a => a.classList.toggle('active', a.dataset.route === key));
    const page = App.pages[route];
    const title = (page && page.title) || 'سامانه رصد رسانه‌ای';
    $('#pageTitle').textContent = typeof title === 'function' ? title(App.currentParams) : title;
    const crumb = (page && page.crumb) ? (typeof page.crumb === 'function' ? page.crumb(App.currentParams) : page.crumb) : 'سامانه رصد و تحلیل رسانه‌ای اشتغال';
    $('#pageCrumb').textContent = crumb;
    document.title = `${$('#pageTitle').textContent} | سامانه رصد رسانه‌ای اشتغال کمیته امداد`;
  }
  function updateLastUpdated() {
    const m = App.meta;
    let txt = 'آخرین رصد: ';
    if (m && m.lastIngestAt) txt += `${faDate(m.lastIngestAt)}`;
    else txt += 'بدون رصد ثبت‌شده';
    if (App.lastDataAt) txt += ` • نمایش: ${faDate(App.lastDataAt)}`;
    $('#lastUpdated').textContent = txt;
    $('#lastUpdated').title = 'تاریخ رصد، زمان آخرین اجرای گردآوری خبر است؛ تاریخ نمایش، زمان بارگذاری داده‌های این صفحه است.';
  }
  App.updateLastUpdated = updateLastUpdated;

  App.refresh = async function (opts = {}) {
    const seq = ++App.renderSeq;
    const view = $('#view');
    const y = window.scrollY;
    App.disposeCharts();
    if (!opts.silent) view.innerHTML = App.loading();
    setActiveNav(App.currentRoute);
    const page = App.pages[App.currentRoute] || App.pages.dashboard;
    try {
      const res = await page.render(view, App.currentParams, { seq, isCurrent: () => seq === App.renderSeq });
      if (seq !== App.renderSeq) return;
      App.lastDataAt = (window.__EMDAD_SNAPSHOT__ && window.__EMDAD_SNAPSHOT__.generatedAt) || new Date().toISOString();
      updateLastUpdated();
      if (!opts.keepScroll) window.scrollTo({ top: 0 }); else window.scrollTo({ top: y });
      if (opts.after) opts.after(view);
    } catch (e) {
      if (seq !== App.renderSeq) return;
      console.error(e);
      view.innerHTML = `<div class="error-block">⚠️ خطا در بارگذاری این صفحه: ${esc(e.message || String(e))} <div style="margin-top:8px"><button class="btn btn-outline btn-sm" onclick="App.refresh()">تلاش مجدد</button></div></div>`;
    }
  };
  App.renderRoute = function () {
    const { route, params } = parseHash();
    App.currentRoute = route; App.currentParams = params;
    closeSidebar();
    App.refresh();
  };

  /* ---------------------------------- meta --------------------------------- */
  async function loadMeta() {
    App.meta = await api('/meta');
    fillFilterOptions();
    syncFilterUI();
    const ai = App.meta.ai || {};
    const on = Boolean(ai.configured);
    $('#aiDot').className = `dot ${on ? 'on' : 'off'}`;
    $('#aiLabel').textContent = on ? `DeepSeek فعال (${ai.model || 'متصل'})` : 'تحلیلگر محلی فعال — DeepSeek اختیاری';
    updateLastUpdated();
  }
  App.loadMeta = loadMeta;

  function fillSelect(sel, options, placeholder) {
    const el = $(sel); if (!el) return;
    const cur = el.value;
    el.innerHTML = `<option value="">${esc(placeholder)}</option>` + options.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
    el.value = cur;
  }
  function fillFilterOptions() {
    const m = App.meta || {};
    const sources = (m.sources || []).filter(s => s.enabled !== 0 || Number(s.articles_count) > 0)
      .map(s => ({ value: s.slug, label: `${s.name}${Number(s.articles_count) ? ` (${fa(s.articles_count)} خبر)` : ''}` }));
    fillSelect('#fSource', sources, 'همه رسانه‌ها');
    const provs = (m.provinces && m.provinces.length ? m.provinces : m.allProvinces || []).map(p => ({ value: p, label: p }));
    fillSelect('#fProvince', provs, 'همه استان‌ها');
    const counties = (m.counties || []).map(c => ({ value: c.county, label: `${c.county} (${c.province})` }));
    fillSelect('#fCounty', counties, 'همه شهرستان‌ها');
    fillSelect('#fTopic', (m.topics || []).map(t => ({ value: t.id, label: t.label })), 'همه موضوعات');
    fillSelect('#fStatus', (m.newsStatuses || []).map(t => ({ value: t.id, label: t.label })), 'همه');
    fillSelect('#fRelevance', (m.relevanceLevels || []).map(t => ({ value: t.id, label: t.label })), 'همه سطوح');
    fillSelect('#fContent', (m.contentStatuses || []).map(t => ({ value: t.id, label: t.label })), 'همه');
  }
  App.fillSelect = fillSelect;

  function syncFilterUI() {
    const f = App.state.filters;
    $$('#presetGroup .chip-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === String(f.days)));
    $('#customRange').hidden = f.days !== 'custom';
    $('#fFrom').value = f.from || ''; $('#fTo').value = f.to || '';
    $('#fQ').value = f.q || '';
    $('#fSource').value = f.source || ''; $('#fProvince').value = f.province || ''; $('#fCounty').value = f.county || '';
    $('#fTopic').value = f.topic || ''; $('#fSentiment').value = f.sentiment || ''; $('#fStatus').value = f.news_status || '';
    $('#fRelevance').value = f.relevance || ''; $('#fContent').value = f.content_status || '';
    const hasMore = Boolean(f.source || f.province || f.county || f.topic || f.sentiment || f.news_status || f.relevance || f.content_status);
    if (hasMore) { $('#fbMore').hidden = false; $('#btnToggleFilters').setAttribute('aria-expanded', 'true'); $('#btnToggleFilters').textContent = 'بستن فیلترها ▴'; }
    renderActiveChips();
    const hint = $('#rangeHint');
    if (hint) {
      if (f.days === 'custom' && f.from && f.to) hint.textContent = `${faDate(f.from + 'T00:00:00Z', false)} تا ${faDate(f.to + 'T23:59:59Z', false)}`;
      else if (f.days === 'custom') hint.textContent = 'در حالی که بازه دلخواه کامل نشده، ۷ روز اخیر نمایش داده می‌شود.';
      else hint.textContent = '';
    }
  }
  function renderActiveChips() {
    const f = App.state.filters;
    const chips = [];
    const add = (key, label) => chips.push(`<span class="active-chip">${esc(label)} <button type="button" data-clear="${key}" title="حذف این فیلتر">×</button></span>`);
    if (f.q) add('q', `جست‌وجو: «${f.q}»`);
    const m = App.meta || {};
    if (f.source) { const s = (m.sources || []).find(x => x.slug === f.source || String(x.id) === String(f.source)); add('source', `رسانه: ${s ? s.name : f.source}`); }
    if (f.province) add('province', `استان: ${f.province}`);
    if (f.county) add('county', `شهرستان: ${f.county}`);
    if (f.topic) add('topic', `موضوع: ${App.metaLabel('topics', f.topic) || f.topic}`);
    if (f.sentiment) add('sentiment', `رویکرد: ${App.metaLabel('sentiments', f.sentiment) || f.sentiment}`);
    if (f.news_status) add('news_status', `وضعیت خبری: ${App.metaLabel('newsStatuses', f.news_status) || f.news_status}`);
    if (f.relevance) add('relevance', `ارتباط: ${App.metaLabel('relevanceLevels', f.relevance) || f.relevance}`);
    if (f.content_status) add('content_status', `دسترسی: ${(App.metaLabel('contentStatuses', f.content_status) || f.content_status)}`);
    if (f.cluster) add('cluster', `فیلتر رویداد (خوشه ${fa(f.cluster)})`);
    const box = $('#fbActive');
    box.innerHTML = chips.length ? chips.join('') + `<button class="btn btn-ghost btn-xs" id="clearAllFilters" type="button">پاک‌کردن همه فیلترها</button>` : '';
  }
  function applyFilterChange(patch, { soft = false } = {}) {
    if (window.__EMDAD_SNAPSHOT__ && typeof window.__EMDAD_SNAPSHOT__.onFilterChange === 'function' && window.__EMDAD_SNAPSHOT__.onFilterChange(patch)) return;
    Object.assign(App.state.filters, patch);
    if (App.currentParams) delete App.currentParams.page;
    saveFilters(); syncFilterUI();
    // به‌روزرسانی زنده: اگر focus روی select/input است، با تأخیر کم
    App.refresh({ silent: false });
  }
  App.applyFilterChange = applyFilterChange;
  App.syncFilterUI = syncFilterUI;
  App.resetFilters = function () { App.state.filters = defaultFilters(); saveFilters(); syncFilterUI(); if (App.currentRoute !== 'news' || !App.currentParams.view) App.refresh(); else App.navTo('#/news'); };
  App.syncFilterUI = syncFilterUI;

  function bindFilters() {
    $('#presetGroup').addEventListener('click', (e) => {
      const b = e.target.closest('.chip-btn'); if (!b) return;
      const preset = b.dataset.preset;
      if (preset === 'custom') { applyFilterChange({ days: 'custom' }); return; }
      applyFilterChange({ days: preset, from: '', to: '' });
    });
    const onDate = () => {
      const from = $('#fFrom').value, to = $('#fTo').value;
      if (from && to && from > to) { toast('تاریخ شروع نباید بعد از تاریخ پایان باشد.', 'warn'); return; }
      if (from && to) applyFilterChange({ days: 'custom', from, to });
      else { syncFilterUI(); }
    };
    $('#fFrom').addEventListener('change', onDate); $('#fTo').addEventListener('change', onDate);
    const map = { fSource: 'source', fProvince: 'province', fCounty: 'county', fTopic: 'topic', fSentiment: 'sentiment', fStatus: 'news_status', fRelevance: 'relevance', fContent: 'content_status' };
    for (const [id, key] of Object.entries(map)) {
      const el = $('#' + id);
      if (el) el.addEventListener('change', () => applyFilterChange({ [key]: el.value }));
    }
    $('#searchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('#fQ').value.trim();
      if (q) applyFilterChange({ q }); else applyFilterChange({ q: '' });
      if (App.currentRoute === 'news') { const p = new URLSearchParams(location.hash.split('?')[1] || ''); if (p.get('view')) App.navTo('#/news'); }
    });
    $('#fQ').addEventListener('search', () => { if (!$('#fQ').value.trim() && App.state.filters.q) applyFilterChange({ q: '' }); });
    $('#btnToggleFilters').addEventListener('click', () => {
      const box = $('#fbMore'); const show = box.hidden; box.hidden = !show;
      $('#btnToggleFilters').setAttribute('aria-expanded', String(show));
      $('#btnToggleFilters').textContent = show ? 'بستن فیلترها ▴' : 'فیلترهای بیشتر ▾';
    });
    $('#fbActive').addEventListener('click', (e) => {
      const c = e.target.closest('[data-clear]');
      if (c) {
        const key = c.dataset.clear;
        const patch = { [key]: '' };
        if (key === 'source' || key === 'province' || key === 'county') { /* only clear itself */ }
        // حذف پارامتر view در صورت فعال بودن، چون با فیلترهای فهرست‌محور ناسازگار است
        if (['bookmarked', 'important', 'review'].includes(App.currentParams.view)) { App.state.filters = { ...App.state.filters, ...patch }; saveFilters(); syncFilterUI(); App.navTo('#/news'); return; }
        applyFilterChange(patch); return;
      }
      if (e.target.closest('#clearAllFilters')) {
        const keep = { days: App.state.filters.days, from: App.state.filters.from, to: App.state.filters.to };
        App.state.filters = { ...defaultFilters(), ...keep };
        saveFilters(); syncFilterUI();
        if (App.currentParams.view) App.navTo('#/news'); else App.refresh();
      }
    });
  }

  /* ------------------------------ article drawer ----------------------------- */
  const drawer = () => $('#drawer');
  function closeDrawer() {
    drawer().classList.remove('open'); drawer().setAttribute('aria-hidden', 'true');
    $('#drawerOverlay').hidden = true; document.body.style.overflow = '';
    App.drawerArticleId = null;
    if (location.hash.includes('article=')) { const h = location.hash.split('?')[0]; history.replaceState(null, '', h); }
  }
  App.closeDrawer = closeDrawer;

  async function openArticle(id, { silent = false } = {}) {
    App.drawerArticleId = Number(id);
    drawer().classList.add('open'); drawer().setAttribute('aria-hidden', 'false');
    $('#drawerOverlay').hidden = false; document.body.style.overflow = 'hidden';
    $('#drawerTitle').textContent = 'در حال بارگذاری…';
    $('#drawerBody').innerHTML = App.loading('در حال دریافت جزئیات خبر…');
    if (!silent) history.replaceState(null, '', `#/news?article=${id}`);
    try {
      const d = await api(`/articles/${id}`);
      if (App.drawerArticleId !== Number(id)) return;
      renderArticleDrawer(d);
    } catch (e) {
      $('#drawerBody').innerHTML = App.errorBlock(e.message);
    }
  }
  App.openArticle = openArticle;

  function renderArticleDrawer(d) {
    const a = d.article || {};
    $('#drawerTitle').textContent = truncate(a.title || 'جزئیات خبر', 70);
    const body = $('#drawerBody');
    const manual = new Set(a.manual_fields || []);
    const manualChip = (f) => manual.has(f) ? `<span class="pri" title="این فیلد به‌صورت دستی اصلاح شده است">اصلاح دستی</span>` : '';
    const cl = d.cluster;
    const isManual = (f) => manual.has(f);

    const kw = (d.keywords || []).map(k => `<span class="chip">${esc(k.word)}</span>`).join(' ');
    const ents = (d.entities || []).map(e => `<span class="chip" title="${esc(e.role || e.entity_type || '')}">${esc(e.name)}</span>`).join(' ');
    const topics = (d.topics || []).map(t => `<span class="chip">${esc(t.label)}${t.is_primary ? ' ●' : ''}</span>`).join(' ');

    let clusterHtml = '<p class="small muted">این خبر در خوشه‌ای با نسخه‌های دیگر قرار نگرفته است (تنها پوشش شناسایی‌شده در بازه رصد).</p>';
    if (cl) {
      clusterHtml = `<div class="small" style="margin-bottom:6px"><b>${esc(cl.title || '')}</b> ${cl.needs_review ? App.badge('نیازمند بازبینی', 'b-amber') : ''}</div>
        <div class="small muted" style="margin-bottom:6px">${esc(cl.status_note || '')}</div>
        <div class="small" style="margin-bottom:4px">منبع اولیه: <b>${esc(cl.origin_source_name || '—')}</b> ${cl.origin_confirmed ? App.badge('تأییدشده با فاصله زمانی', 'b-green') : App.badge('تأیید قطعی نشده', 'b-amber')}</div>`;
      if ((cl.articles || []).length > 1) {
        clusterHtml += `<div class="member-list">` + cl.articles.map(m => `<div class="member">
            <span class="m-src">${esc(m.source_name)}</span>
            <span class="m-title"><button type="button" data-open="${m.id}">${m.id === a.id ? '↩ ' : ''}${esc(m.title)}</button></span>
            <span class="m-time">${esc(m.published_label || faDate(m.published_at))}</span>
          </div>`).join('') + `</div>`;
      }
    }

    let signalsHtml = '';
    if (a.relevance_signals) {
      const s = a.relevance_signals;
      const parts = [];
      if (Array.isArray(s.emdadTerms)) parts.push(`<span class="chip">محور کمیته امداد: ${esc(s.emdadTerms.map(x => (x.term || x)).join('، '))}</span>`);
      if (Array.isArray(s.employmentTerms)) parts.push(`<span class="chip">محور اشتغال/توانمندسازی: ${esc(s.employmentTerms.map(x => (x.term || x)).join('، '))}</span>`);
      if (s.emdadHits !== undefined) parts.push(`<span class="chip">تعداد نشانگر امداد: ${fa(s.emdadHits || 0)}</span>`);
      if (s.employmentHits !== undefined) parts.push(`<span class="chip">تعداد نشانگر اشتغال: ${fa(s.employmentHits || 0)}</span>`);
      if (parts.length) signalsHtml = `<div class="badges" style="margin-top:6px">${parts.join('')}</div>`;
    }

    const contentHtml = a.content && String(a.content).trim()
      ? `<div class="article-content">${esc(a.content)}</div>`
      : `<div class="note">متن کامل این خبر در زمان رصد از صفحه اصل خبر قابل استخراج نبود (وضعیت دسترسی: «${esc(a.content_status_label || '')}»). تحلیل این خبر صرفاً بر پایه عنوان و خلاصه منتشرشده انجام شده و ممکن است با متن کامل تفاوت داشته باشد. برای مطالعه متن کامل از دکمه «صفحه اصل خبر» استفاده کنید.</div>`;
    if (a.content_status === 'partial' && a.content) contentHtml += `<p class="small muted" style="margin-top:6px">توجه: فقط بخشی از متن خبر دریافت شده است.</p>`;

    const sentOptions = ['positive', 'neutral', 'negative'].map(s => `<option value="${s}" ${a.sentiment === s ? 'selected' : ''}>${{ positive: 'مثبت', neutral: 'خنثی', negative: 'منفی' }[s]}</option>`).join('');
    const topicOptions = (App.meta.topics || []).map(t => `<option value="${t.id}" ${a.primary_topic === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('');
    const relOptions = (App.meta.relevanceLevels || []).map(t => `<option value="${t.id}" ${a.relevance_level === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('');
    const statusOptions = (App.meta.newsStatuses || []).map(t => `<option value="${t.id}" ${a.news_status === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('');
    const provOptions = `<option value="">— بدون استان (ملی/نامشخص) —</option>` + (App.meta.allProvinces || []).map(p => `<option value="${esc(p)}" ${a.province === p ? 'selected' : ''}>${esc(p)}</option>`).join('');
    const aiOn = Boolean(App.meta && App.meta.ai && App.meta.ai.configured);

    body.innerHTML = `
      <div class="d-actions">
        <a class="btn btn-outline btn-sm" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">🔗 صفحه اصل خبر</a>
        <button class="btn ${a.is_bookmarked ? 'btn-yellow' : 'btn-outline'} btn-sm" data-toggle-bm="${a.is_bookmarked ? 0 : 1}">${a.is_bookmarked ? '★ نشان‌شده' : '☆ نشان‌گذاری'}</button>
        <button class="btn ${a.is_important ? 'btn-yellow' : 'btn-outline'} btn-sm" data-toggle-imp="${a.is_important ? 0 : 1}">${a.is_important ? '⚑ مهم' : '⚐ علامت مهم'}</button>
        <button class="btn btn-outline btn-sm" data-reanalyze="local">♻ بازتحلیل محلی</button>
        ${aiOn ? `<button class="btn btn-outline btn-sm" data-reanalyze="ai" title="تحلیل مجدد این خبر با DeepSeek (نیازمند کلید سرور)">🤖 بازتحلیل با DeepSeek</button>` : ''}
      </div>
      <div class="d-section">
        <div class="badges" style="margin-bottom:8px">
          ${App.sentimentBadge(a.sentiment, a.sentiment_label)}${App.topicBadge(a.primary_topic, a.topic_label)}${App.relevanceBadge(a.relevance_level, a.relevance_label)}${App.statusBadge(a.news_status, a.news_status_label)}${App.contentBadge(a.content_status, a.content_status_label)}${App.scopeBadge(a.scope_level, a.scope_label)}${a.is_important ? App.badge('مهم', 'b-red') : ''}
        </div>
        <h3 style="font-size:15px;line-height:1.9;color:var(--navy)">${esc(a.title)}</h3>
        ${a.summary ? `<p class="small" style="color:var(--text-2);margin-top:6px">${esc(a.summary)}</p>` : ''}
      </div>

      <div class="d-section">
        <h4>مشخصات خبر</h4>
        <div class="kv">
          <div><span class="k">رسانه</span><span class="v">${esc(a.source_name || '—')}</span></div>
          <div><span class="k">تاریخ انتشار (نوشته رسانه)</span><span class="v">${esc(a.published_label || faDate(a.published_at))}</span></div>
          <div><span class="k">تاریخ گردآوری در سامانه</span><span class="v">${esc(a.collected_label || faDate(a.collected_at))}</span></div>
          <div><span class="k">نویسنده</span><span class="v">${esc(a.author || 'نامشخص')}</span></div>
          <div><span class="k">استان / شهرستان</span><span class="v">${esc(a.province || '—')}${a.county ? ' / ' + esc(a.county) : ''}</span></div>
          <div><span class="k">محدوده جغرافیایی</span><span class="v">${esc(a.scope_label || '—')}</span></div>
          <div><span class="k">موضوع اصلی</span><span class="v">${esc(a.topic_label || '—')}</span></div>
          <div><span class="k">روش تحلیل</span><span class="v">${a.analyzed_by === 'deepseek' ? 'DeepSeek + قواعد محلی' : 'تحلیلگر محلی قواعد زبانی'}</span></div>
          <div><span class="k">وضعیت خبری</span><span class="v">${esc(a.news_status_label || '—')}</span></div>
          <div><span class="k">مبنای تشخیص وضعیت خبری</span><span class="v" style="font-weight:400;font-size:11.8px">${esc(a.status_basis || '—')}</span></div>
          <div><span class="k">تعداد کلمات / طول متن</span><span class="v">${fa(a.word_count || 0)} کلمه</span></div>
          <div><span class="k">شناسه خبر / خوشه</span><span class="v">#${fa(a.id)}${a.cluster_id ? ` / خوشه ${fa(a.cluster_id)}` : ' / بدون خوشه'}${a.cluster_similarity !== null && a.cluster_similarity !== undefined && a.cluster_id ? ` (شباهت ${faDec(a.cluster_similarity, 2)})` : ''}</span></div>
        </div>
      </div>

      <div class="d-section">
        <h4>رویکرد خبر (موضع رسانه)</h4>
        <div class="stance-box">
          <div class="badges" style="margin-bottom:6px">
            ${App.sentimentBadge(a.sentiment, a.sentiment_label)} ${manualChip('sentiment')}
            <span class="chip">امتیاز: ${faDec(a.sentiment_score, 2)}</span>
            <span class="chip">اطمینان: ${faDec((a.sentiment_confidence || 0) * 100, 0)}٪</span>
          </div>
          <div class="small" style="color:var(--text-2)"><b>دلیل ارزیابی:</b> ${esc(a.sentiment_reason || '—')}</div>
          ${a.sentiment_evidence ? `<div class="evidence"><b>جمله شاهد:</b> «${esc(a.sentiment_evidence)}»</div>` : ''}
          ${a.sentiment_quote_influence ? `<div class="small muted">تأثیر نقل‌قول‌ها: ${esc(a.sentiment_quote_influence)}</div>` : ''}
          <details style="margin-top:8px">
            <summary class="small" style="cursor:pointer;color:var(--blue-600)">✎ اصلاح دستی رویکرد</summary>
            <div class="form-grid" style="margin-top:8px">
              <label class="field"><span>رویکرد</span><select id="edSentiment">${sentOptions}</select></label>
              <label class="field"><span>سطح اطمینان (۰ تا ۱)</span><input type="number" id="edConfidence" min="0" max="1" step="0.05" value="${a.sentiment_confidence ?? 0.7}"></label>
              <label class="field full"><span>دلیل ارزیابی</span><textarea id="edSentReason" rows="2">${esc(a.sentiment_reason || '')}</textarea></label>
              <label class="field full"><span>جمله شاهد</span><textarea id="edSentEvidence" rows="2">${esc(a.sentiment_evidence || '')}</textarea></label>
              <div class="full toolbar"><button class="btn btn-primary btn-sm" id="saveSentiment">ذخیره اصلاح رویکرد</button><span class="small muted">پس از ذخیره، خوشه‌بندی به‌روزرسانی می‌شود.</span></div>
            </div>
          </details>
        </div>
      </div>

      <div class="d-section">
        <h4>ارتباط با محور رصد ${manualChip('relevance_level')}</h4>
        <div class="small" style="color:var(--text-2)"><b>سطح:</b> ${esc(a.relevance_label || '—')} <span class="chip">امتیاز ${faDec(a.relevance_score, 1)}</span></div>
        <div class="small" style="color:var(--text-2);margin-top:4px">${esc(a.relevance_reason || '—')}</div>
        ${signalsHtml}
        <details style="margin-top:6px">
          <summary class="small" style="cursor:pointer;color:var(--blue-600)">✎ اصلاح دستی سطح ارتباط</summary>
          <div class="toolbar" style="margin-top:8px">
            <select id="edRelevance">${relOptions}</select>
            <button class="btn btn-primary btn-sm" id="saveRelevance">ذخیره</button>
            <span class="small muted">اخبار «نامرتبط» از تحلیل هسته کنار گذاشته می‌شوند.</span>
          </div>
        </details>
      </div>

      <div class="d-section">
        <h4>خوشه خبری و پوشش رسانه‌ها</h4>
        <div class="small muted" style="margin-bottom:6px">${cl ? `${fa(cl.article_count || 0)} انتشار از ${fa(cl.source_count || 0)} رسانه` : 'بدون خوشه'}</div>
        ${clusterHtml}
      </div>

      <div class="d-section">
        <h4>ویرایش طبقه‌بندی و اطلاعات</h4>
        <details>
          <summary class="small" style="cursor:pointer;color:var(--blue-600)">✎ نمایش فرم ویرایش کامل</summary>
          <div class="form-grid" style="margin-top:8px">
            <label class="field"><span>موضوع اصلی ${manualChip('primary_topic')}</span><select id="edTopic">${topicOptions}</select></label>
            <label class="field"><span>وضعیت خبری ${manualChip('news_status')}</span><select id="edStatus">${statusOptions}</select></label>
            <label class="field"><span>استان ${manualChip('province')}</span><select id="edProvince">${provOptions}</select></label>
            <label class="field"><span>شهرستان ${manualChip('county')}</span><input type="text" id="edCounty" value="${esc(a.county || '')}" placeholder="مثلاً: بیرجند"></label>
            <label class="field"><span>نویسنده ${manualChip('author')}</span><input type="text" id="edAuthor" value="${esc(a.author || '')}"></label>
            <label class="field"><span>تاریخ انتشار</span><input type="datetime-local" id="edPublished" value="${toLocalInput(a.published_at)}"></label>
            <label class="field full"><span>عنوان ${manualChip('title')}</span><input type="text" id="edTitle" value="${esc(a.title || '')}"></label>
            <label class="field full"><span>خلاصه ${manualChip('summary')}</span><textarea id="edSummary" rows="3">${esc(a.summary || '')}</textarea></label>
            <div class="full toolbar"><button class="btn btn-primary btn-sm" id="saveClassification">ذخیره طبقه‌بندی</button><span class="small muted">فیلدهای اصلاح‌شده دستی در تحلیل‌های بعدی حفظ می‌شوند.</span></div>
          </div>
        </details>
      </div>

      <div class="d-section">
        <h4>متن و محتوای خبر</h4>
        ${contentHtml}
        <div class="small muted" style="margin-top:7px">نشانی اصل خبر: <a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer" class="ltr">${esc(a.url)}</a></div>
        ${a.image_url ? `<div class="small muted">تصویر شاخص: <a href="${esc(a.image_url)}" target="_blank" rel="noopener noreferrer">${esc(truncate(a.image_url, 80))}</a></div>` : ''}
      </div>

      <div class="d-section">
        <h4>کلیدواژه‌ها، موضوعات و اشخاص/نهادها</h4>
        <div class="small muted" style="margin-bottom:3px">موضوعات تشخیص‌داده‌شده:</div>
        <div class="badges" style="margin-bottom:8px">${topics || '<span class="muted">—</span>'}</div>
        <div class="small muted" style="margin-bottom:3px">کلیدواژه‌های استخراج‌شده:</div>
        <div class="badges" style="margin-bottom:8px">${kw || '<span class="muted">—</span>'}</div>
        <div class="small muted" style="margin-bottom:3px">اشخاص و نهادها:</div>
        <div class="badges">${ents || '<span class="muted">—</span>'}</div>
      </div>
    `;

    // --- events ---
    body.querySelectorAll('[data-open]').forEach(btn => btn.addEventListener('click', () => openArticle(Number(btn.dataset.open))));
    const quickPatch = async (patch, okMsg) => {
      try { await api(`/articles/${a.id}`, { method: 'PATCH', body: patch }); toast(okMsg, 'ok'); await openArticle(a.id, { silent: true }); App.refresh({ keepScroll: true, silent: true }); }
      catch (e) { toast(e.message, 'err'); }
    };
    const bm = body.querySelector('[data-toggle-bm]'); if (bm) bm.addEventListener('click', () => quickPatch({ is_bookmarked: Number(bm.dataset.toggleBm) }, 'وضعیت نشان‌گذاری ذخیره شد.'));
    const imp = body.querySelector('[data-toggle-imp]'); if (imp) imp.addEventListener('click', () => quickPatch({ is_important: Number(imp.dataset.toggleImp) }, 'وضعیت «مهم» ذخیره شد.'));
    body.querySelectorAll('[data-reanalyze]').forEach(btn => btn.addEventListener('click', async () => {
      btn.disabled = true; const old = btn.textContent; btn.textContent = 'در حال بازتحلیل…';
      try {
        const res = await api(`/articles/${a.id}/reanalyze`, { method: 'POST', body: { useAI: btn.dataset.reanalyze === 'ai' } });
        toast(res.message || 'بازتحلیل انجام شد.', res.ai_error ? 'warn' : 'ok');
        await openArticle(a.id, { silent: true }); App.refresh({ keepScroll: true, silent: true });
      } catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.textContent = old; }
    }));
    const saveSent = body.querySelector('#saveSentiment');
    if (saveSent) saveSent.addEventListener('click', async () => {
      const payload = {
        sentiment: body.querySelector('#edSentiment').value,
        sentiment_confidence: Number(body.querySelector('#edConfidence').value),
        sentiment_reason: body.querySelector('#edSentReason').value.trim(),
        sentiment_evidence: body.querySelector('#edSentEvidence').value.trim()
      };
      if (!payload.sentiment_reason) { toast('لطفاً دلیل ارزیابی را وارد کنید.', 'warn'); return; }
      try {
        const res = await api(`/articles/${a.id}`, { method: 'PATCH', body: payload });
        toast(res.message || 'ذخیره شد.', 'ok');
        await openArticle(a.id, { silent: true }); App.refresh({ keepScroll: true, silent: true });
      } catch (e) { toast(e.message, 'err'); }
    });
    const saveRel = body.querySelector('#saveRelevance');
    if (saveRel) saveRel.addEventListener('click', async () => {
      try {
        const res = await api(`/articles/${a.id}`, { method: 'PATCH', body: { relevance_level: body.querySelector('#edRelevance').value } });
        toast(res.message || 'ذخیره شد.', 'ok');
        await openArticle(a.id, { silent: true }); App.refresh({ keepScroll: true, silent: true });
      } catch (e) { toast(e.message, 'err'); }
    });
    const saveCls = body.querySelector('#saveClassification');
    if (saveCls) saveCls.addEventListener('click', async () => {
      const pub = body.querySelector('#edPublished').value;
      const payload = {
        primary_topic: body.querySelector('#edTopic').value,
        news_status: body.querySelector('#edStatus').value,
        province: body.querySelector('#edProvince').value,
        county: body.querySelector('#edCounty').value.trim(),
        author: body.querySelector('#edAuthor').value.trim(),
        title: body.querySelector('#edTitle').value.trim(),
        summary: body.querySelector('#edSummary').value.trim()
      };
      if (!payload.title) { toast('عنوان نمی‌تواند خالی باشد.', 'warn'); return; }
      if (pub) { const dt = new Date(pub); if (!Number.isNaN(dt.getTime())) payload.published_at = dt.toISOString(); }
      try {
        const res = await api(`/articles/${a.id}`, { method: 'PATCH', body: payload });
        toast(res.message || 'ذخیره شد.', 'ok');
        await openArticle(a.id, { silent: true }); App.refresh({ keepScroll: true, silent: true });
      } catch (e) { toast(e.message, 'err'); }
    });
  }
  function toLocalInput(iso) {
    if (!iso) return '';
    const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  /* ------------------------------- ingest banner ----------------------------- */
  function renderIngestBanner(s) {
    const b = $('#ingestBanner'); const st = (s && s.state) || {};
    if (!st.running) {
      if (b.dataset.keep !== '1') b.hidden = true;
      return;
    }
    b.hidden = false; b.className = 'ingest-banner';
    const phaseLabel = { discover: 'کشف اخبار از منابع و موتور جست‌وجوی خبری', fetch: 'دریافت متن و تحلیل اخبار جدید', cluster: 'خوشه‌بندی و محاسبه شاخص‌ها', finalize: 'جمع‌بندی و ذخیره نتایج' }[st.phase] || 'در حال اجرا';
    const pr = st.progress || {};
    let detail = '';
    let pct = 0;
    if (st.phase === 'discover') { detail = pr.done !== undefined ? `پرس‌وجوهای انجام‌شده: ${fa(pr.done)} از ${fa(pr.total || '—')}` : ''; pct = pr.total ? Math.round((pr.done / pr.total) * 70) : 25; }
    else if (st.phase === 'fetch') { detail = pr.total !== undefined ? `پردازش خبر ${fa(pr.current || 0)} از ${fa(pr.total)}` : ''; pct = pr.total ? 70 + Math.round((pr.current / pr.total) * 28) : 80; }
    else { pct = 96; }
    b.innerHTML = `<div class="spinner" style="width:18px;height:18px;border-width:2px;margin:0"></div>
      <div><b>رصد خبری در حال اجراست…</b> <span class="small">${esc(phaseLabel)}${detail ? ' — ' + esc(detail) : ''}</span></div>
      <div class="progress"><i style="width:${Math.max(5, Math.min(100, pct))}%"></i></div>
      <span class="small">این عملیات ممکن است چند دقیقه طول بکشد؛ می‌توانید به کار خود ادامه دهید.</span>`;
  }
  async function pollIngest({ initial = false } = {}) {
    clearTimeout(App.ingestTimer);
    try {
      const s = await api('/ingest/status');
      renderIngestBanner(s);
      if (s.state && s.state.running) {
        App.ingestTimer = setTimeout(() => pollIngest(), 3000);
      } else if (!initial && App.ingestWasRunning) {
        const last = s.lastRun || {};
        const ok = last.status !== 'failed';
        toast(ok ? `رصد خبری پایان یافت: ${fa(last.new_count || 0)} خبر جدید، ${fa(last.updated_count || 0)} به‌روزرسانی.` : `رصد خبری با خطا مواجه شد: ${s.state.lastError || 'جزئیات در مدیریت منابع'}`, ok ? 'ok' : 'err', 6000);
        const banner = $('#ingestBanner');
        if (ok && s.lastRun) {
          banner.hidden = false; banner.className = 'ingest-banner done'; banner.dataset.keep = '1';
          banner.innerHTML = `<span>✅</span><div>رصد خبری پایان یافت: <b>${fa(last.new_count || 0)}</b> خبر جدید از <b>${fa(last.sources_count || last.new_count || 0)}</b> مورد، <b>${fa(last.clusters_count || 0)}</b> خوشه. برای بستن کلیک کنید.</div>`;
          banner.onclick = () => { banner.hidden = true; banner.dataset.keep = '0'; };
        }
        await loadMeta(); await App.refresh({ keepScroll: true, silent: true });
      }
      App.ingestWasRunning = Boolean(s.state && s.state.running);
    } catch (e) {
      if (!initial) console.warn('poll ingest failed', e);
    }
  }
  App.pollIngest = pollIngest;

  async function startIngest() {
    try {
      const s = await api('/ingest/status');
      if (s.state && s.state.running) { toast('رصد خبری دیگری هم‌اکنون در حال اجراست.', 'warn'); renderIngestBanner(s); pollIngest(); return; }
      const r = await api('/ingest', { method: 'POST', body: {} });
      if (!r.started) { toast(r.message || 'امکان شروع رصد نبود.', 'warn'); return; }
      toast('رصد خبری آغاز شد. پیشرفت در بالای صفحه نمایش داده می‌شود.', 'ok');
      App.ingestWasRunning = true;
      renderIngestBanner({ state: { running: true, phase: 'discover', progress: null } });
      pollIngest();
    } catch (e) { toast(e.message, 'err'); }
  }
  App.startIngest = startIngest;

  /* ------------------------------ global bindings ---------------------------- */
  function bindGlobal() {
    $('#menuBtn').addEventListener('click', openSidebar);
    $('#sidebarClose').addEventListener('click', closeSidebar);
    $('#sidebarOverlay').addEventListener('click', closeSidebar);
    $('#btnRefresh').addEventListener('click', async () => { await loadMeta().catch(() => {}); App.refresh({ keepScroll: true }); toast('داده‌ها به‌روزرسانی شد.', 'ok', 1800); });
    $('#btnReportQuick').addEventListener('click', () => { location.hash = '#/reports'; });
    $('#btnExportExcel').addEventListener('click', () => { window.location.href = App.exportUrl('/analytics/export', { format: 'xlsx' }); toast('در حال تهیه فایل اکسل تحلیل‌ها…', 'info'); });
    $('#btnIngest').addEventListener('click', startIngest);
    $('#drawerClose').addEventListener('click', closeDrawer);
    $('#drawerOverlay').addEventListener('click', closeDrawer);
    $('#modalClose').addEventListener('click', closeModal);
    $('#modalOverlay').addEventListener('click', (e) => { if (e.target.id === 'modalOverlay') closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('#modalOverlay').hidden) closeModal(); else if (drawer().classList.contains('open')) closeDrawer(); } });
    // delegation: open article / bookmark / important anywhere inside #view
    $('#view').addEventListener('click', async (e) => {
      const ob = e.target.closest('[data-open]');
      if (ob) { e.preventDefault(); openArticle(Number(ob.dataset.open)); return; }
      const bm = e.target.closest('[data-bookmark]');
      if (bm) {
        e.preventDefault(); e.stopPropagation();
        const id = Number(bm.dataset.bookmark); const val = bm.dataset.val === '1' ? 0 : 1;
        try { await api(`/articles/${id}`, { method: 'PATCH', body: { is_bookmarked: val } }); toast(val ? 'به نشان‌شده‌ها افزوده شد.' : 'از نشان‌شده‌ها حذف شد.', 'ok', 1800); App.refresh({ keepScroll: true, silent: true }); } catch (err) { toast(err.message, 'err'); }
        return;
      }
      const imp = e.target.closest('[data-important]');
      if (imp) {
        e.preventDefault(); e.stopPropagation();
        const id = Number(imp.dataset.important); const val = imp.dataset.val === '1' ? 0 : 1;
        try { await api(`/articles/${id}`, { method: 'PATCH', body: { is_important: val } }); toast(val ? 'به‌عنوان خبر مهم علامت خورد.' : 'علامت مهم برداشته شد.', 'ok', 1800); App.refresh({ keepScroll: true, silent: true }); } catch (err) { toast(err.message, 'err'); }
        return;
      }
    });
    document.addEventListener('click', (e) => {
      const card = e.target.closest('[data-goto]');
      if (card && !e.target.closest('button, a, input, select, textarea')) location.hash = card.dataset.goto;
    });
  }

  /* ---------------------------------- start --------------------------------- */
  async function start() {
    bindFilters();
    bindGlobal();
    try { await loadMeta(); }
    catch (e) { $('#view').innerHTML = App.errorBlock(`ارتباط با سرور برقرار نشد: ${e.message}`); return; }
    window.addEventListener('hashchange', App.renderRoute);
    let resizeT; window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (window.Charts && Charts.resizeAll) Charts.resizeAll(); }, 180); });
    App.renderRoute();
    pollIngest({ initial: true });
    // اگر article در hash اولیه بود، پس از رندر باز شود
    const { params } = parseHash();
    if (params.article) setTimeout(() => openArticle(Number(params.article)), 350);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.App = App;
})();
