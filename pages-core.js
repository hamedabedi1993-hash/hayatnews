/* ==========================================================================
   صفحات اصلی: داشبورد، اخبار، رسانه‌ها، صفحه رسانه، رویکرد رسانه‌ها
   ========================================================================== */
(function () {
  'use strict';
  const A = window.App; const C = window.Charts;
  const { esc, fa, faDec, faPct, faDate, articleItem, badge, empty, loading, errorBlock } = A;

  A.applyFiltersAndGo = function (patch, hash) {
    Object.assign(A.state.filters, patch);
    try { localStorage.setItem('emdad-monitor-filters-v1', JSON.stringify(A.state.filters)); } catch { /* ignore */ }
    if (location.hash === hash) { A.renderRoute(); return; }
    location.hash = hash;
    // همگام‌سازی ظاهر فیلترها (syncFilterUI از طریق renderRoute غیرمستقیم انجام نمی‌شود چون hashchange است)
    setTimeout(() => { try { A.syncFilterUI && A.syncFilterUI(); } catch { /* ignore */ } }, 0);
  };
  /** ابر واژگان متنی ساده (نسخه قدیمی — به‌عنوان جایگزین) */
  A.cloudHtml = function (words, opts = {}) {
    const list = (words || []).slice(0, opts.limit || 50);
    if (!list.length) return `<div class="empty">واژه‌ای برای نمایش نیست.</div>`;
    const max = Math.max(...list.map(w => w.count), 1); const min = Math.min(...list.map(w => w.count), 0);
    const palette = ['#0b2a5b', '#1b5fbd', '#0e8a68', '#7a5cc4', '#b26a00', '#188fa7', '#b03a3a', '#3d5a80', '#5a6f8c'];
    const items = list.map((w, i) => {
      const t = max === min ? 0.5 : (w.count - min) / (max - min);
      const size = (opts.small ? 12.5 : 13) + t * (opts.small ? 5 : (opts.maxPx ? opts.maxPx - 15 : 27));
      const color = palette[i % palette.length];
      const weight = opts.small ? 600 : (w.count >= max * 0.6 ? 800 : 600);
      const title = `«${w.word}» — ${fa(w.count)} خبر مرتبط${w.stories ? ` از ${fa(w.stories)} رویداد` : ''}`;
      return `<button type="button" data-cloud-word="${esc(w.word)}" title="${esc(title)}" style="font-size:${size.toFixed(1)}px;color:${color};font-weight:${weight}">${esc(w.word)}</button>`;
    });
    return `<div class="cloud ${opts.small ? 'cloud-sm' : ''}">${items.join('')}</div>`;
  };

  /* ---------------------- ابر واژگان دایره‌ای گرافیکی ---------------------- */
  const CLOUD_PALETTE = ['#0b2a5b', '#1b5fbd', '#0e8a78', '#6b4fc0', '#b06a00', '#177d99', '#b03a55', '#2f6b4f', '#3d5a80', '#4a57b8'];
  const discData = new Map();
  const discObservers = new Set();
  let discSeq = 0;
  let measureCtx2d = null;
  let fontsHooked = false;

  function getMeasureCtx() {
    if (measureCtx2d) return measureCtx2d;
    try { const c = document.createElement('canvas'); measureCtx2d = c.getContext('2d'); } catch { measureCtx2d = null; }
    return measureCtx2d;
  }

  /** Markup ابر واژگان دایره‌ای؛ چیدمان واقعی واژه‌ها پس از درج در DOM توسط layoutCloudDiscs انجام می‌شود */
  A.cloudDiscHtml = function (words, opts = {}) {
    const list = (words || []).filter(w => w && w.word).slice(0, opts.limit || 100);
    if (!list.length) return `<div class="empty"><span class="big">☁️</span><div>واژه‌ای برای نمایش نیست.</div></div>`;
    const id = 'cd' + (++discSeq);
    discData.set(id, list);
    const variant = opts.variant === 'compact' ? 'compact' : 'full';
    return `<div class="cloud-disc" data-cloud-disc data-cloud-id="${id}" data-variant="${variant}">
      <svg class="cd-rings" viewBox="0 0 400 400" aria-hidden="true">
        <circle cx="200" cy="200" r="197"></circle>
        <circle cx="200" cy="200" r="152" class="cd-ring-d"></circle>
        <circle cx="200" cy="200" r="108" class="cd-ring-faint"></circle>
        <circle cx="200" cy="200" r="64" class="cd-ring-d"></circle>
        <circle cx="200" cy="200" r="24" class="cd-ring-faint"></circle>
        <circle cx="298" cy="30" r="4.4" class="cd-dot-a"></circle>
        <circle cx="84" cy="298" r="3.6" class="cd-dot-b"></circle>
      </svg>
      <div class="cd-words" role="group" aria-label="ابر واژگان — برای جست‌وجوی اخبار هر واژه کلیک کنید"></div>
    </div>`;
  };

  /** چیدمان حلقه‌ای واژه‌ها داخل دایره: بزرگ‌ترین واژه‌ها نزدیک مرکز و واژه‌های کوچک‌تر به‌سمت پیرامون، بدون هم‌پوشانی */
  function layoutDisc(el, words) {
    const host = el.querySelector('.cd-words');
    if (!host) return;
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    el._lw = W; el._lh = H;
    const compact = el.dataset.variant === 'compact';
    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) / 2 - Math.max(5, Math.min(W, H) * 0.02);
    const list = (words || []).filter(w => w && w.word);
    const animate = !el._laid;
    host.textContent = '';
    host.classList.toggle('no-anim', !animate);
    if (!list.length || R < 40) return;

    const counts = list.map(w => Math.max(0, Number(w.count) || 0));
    const maxC = Math.max(...counts, 1), minC = Math.min(...counts, 0);
    const sMax = Math.sqrt(maxC), sMin = Math.sqrt(minC);
    // اندازه واژه‌ها بر پایه ریشه دوم فراوانی با توان ۱٫۳۵ تا واژه‌های پرتکرار واقعاً بزرگ و واژه‌های کم‌تکرار کوچک بمانند
    const maxPx = compact ? Math.max(20, Math.min(33, R * 0.195)) : Math.max(30, Math.min(52, R * 0.17));
    const minPx = compact ? 7.4 : 7.6;
    const items = list.map((w, i) => {
      const c = Math.max(0, Number(w.count) || 0);
      const t = sMax === sMin ? 0.5 : (Math.sqrt(c) - sMin) / (sMax - sMin);
      return {
        w, t, size: minPx + Math.pow(t, 1.35) * (maxPx - minPx),
        weight: t >= 0.78 ? 900 : t >= 0.5 ? 800 : t >= 0.22 ? 700 : 500,
        color: CLOUD_PALETTE[i % CLOUD_PALETTE.length]
      };
    });

    const ctx = getMeasureCtx();
    const padX = compact ? 2.4 : 3, padY = compact ? 1 : 1.2;
    const cell = compact ? 3 : 4;
    const rStep = compact ? 2 : 3;
    const arcStep = compact ? 4 : 5;
    const shrinkLevels = [1, 0.92, 0.85];
    const GA = 2.399963229728653;

    // شبکه اشغال برای بررسی سریع هم‌پوشانی (مختصات نسبت به مرکز دایره)
    const half = Math.ceil(R) + cell * 3;
    const side = Math.ceil((half * 2) / cell);
    const grid = new Uint8Array(side * side);
    const R2 = R * R;
    function placeAt(x, y, hw, hh) {
      // کل مستطیل واژه (با حاشیه) باید داخل دایره باشد
      if ((Math.abs(x) + hw) ** 2 + (Math.abs(y) + hh) ** 2 > R2) return false;
      const c0 = Math.max(0, Math.floor((x - hw + half) / cell)), c1 = Math.min(side - 1, Math.floor((x + hw + half) / cell));
      const r0 = Math.max(0, Math.floor((y - hh + half) / cell)), r1 = Math.min(side - 1, Math.floor((y + hh + half) / cell));
      for (let r = r0; r <= r1; r++) {
        const base = r * side;
        for (let c = c0; c <= c1; c++) if (grid[base + c]) return false;
      }
      for (let r = r0; r <= r1; r++) {
        const base = r * side;
        for (let c = c0; c <= c1; c++) grid[base + c] = 1;
      }
      return true;
    }

    const placed = [];
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      let done = false;
      for (let si = 0; si < shrinkLevels.length && !done; si++) {
        const size = it.size * shrinkLevels[si];
        let tw = 0;
        if (ctx) {
          ctx.font = `${it.weight} ${size.toFixed(1)}px Vazirmatn, "Segoe UI", Tahoma, sans-serif`;
          try { tw = ctx.measureText(it.w.word).width; } catch { tw = 0; }
        }
        if (!Number.isFinite(tw) || tw <= 0) tw = it.w.word.length * size * 0.56;
        const bw = Math.ceil(tw) + 2, bh = Math.ceil(size * 1.16);
        const hw = bw / 2 + padX, hh = bh / 2 + padY;
        // حلقه‌های هم‌مرکز از مرکز به بیرون؛ در هر حلقه همه زوایا با گام کمانی ریز آزمایش می‌شوند
        for (let r = 0; r <= R && !done; r += rStep) {
          const n = r < 6 ? 1 : Math.max(6, Math.floor((2 * Math.PI * r) / (arcStep + r * 0.012)));
          const ph = idx * GA + si * 1.3;
          for (let i = 0; i < n; i++) {
            const th = ph + (i / n) * Math.PI * 2;
            const x = r * Math.cos(th), y = r * Math.sin(th);
            if (x * x + y * y > R2) continue;
            if (placeAt(x, y, hw, hh)) {
              placed.push({ x: cx + x, y: cy + y, size, weight: it.weight, color: it.color, t: it.t, w: it.w });
              done = true;
              break;
            }
          }
        }
      }
    }
    el.dataset.placed = String(placed.length);
    el.dataset.total = String(items.length);

    const frag = document.createDocumentFragment();
    placed.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cd-w' + (p.t >= 0.78 ? ' cd-top' : '') + (p.size < 11.5 ? ' cd-xs' : '');
      b.dataset.cloudWord = p.w.word;
      b.style.left = p.x.toFixed(1) + 'px';
      b.style.top = p.y.toFixed(1) + 'px';
      b.style.fontSize = p.size.toFixed(2) + 'px';
      b.style.fontWeight = String(p.weight);
      b.style.color = p.color;
      if (animate) b.style.setProperty('--i', String(Math.min(i, 70)));
      const sp = document.createElement('span');
      sp.textContent = p.w.word;
      b.appendChild(sp);
      const cnt = fa(p.w.count);
      b.title = `«${p.w.word}» — ${cnt} خبر مرتبط${p.w.stories ? ` از ${fa(p.w.stories)} رویداد` : ''} • کلیک برای جست‌وجوی اخبار`;
      b.setAttribute('aria-label', b.title);
      frag.appendChild(b);
    });
    host.appendChild(frag);
    el._laid = true;
  }

  /** چیدمان همه ابرهای دایره‌ای موجود در یک ریشه DOM + واکنش به تغییر اندازه */
  A.layoutCloudDiscs = function (root = document) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-cloud-disc]').forEach(el => {
      const words = discData.get(el.dataset.cloudId) || el._words || [];
      el._words = words;
      layoutDisc(el, words);
      if ('ResizeObserver' in window) {
        if (el._ro) { try { el._ro.disconnect(); } catch { /* ignore */ } discObservers.delete(el._ro); }
        const ro = new ResizeObserver(() => {
          if (!el.isConnected) return;
          const w = el.clientWidth, h = el.clientHeight;
          if (!w || !h) return;
          if (Math.abs(w - (el._lw || 0)) < 2 && Math.abs(h - (el._lh || 0)) < 2) return;
          layoutDisc(el, el._words || []);
        });
        ro.observe(el);
        el._ro = ro;
        discObservers.add(ro);
      }
    });
    if (!fontsHooked && document.fonts && document.fonts.ready) {
      fontsHooked = true;
      document.fonts.ready.then(() => {
        document.querySelectorAll('[data-cloud-disc]').forEach(el => {
          if (!el.isConnected || !el.clientWidth) return;
          layoutDisc(el, el._words || []);
        });
      }).catch(() => { /* ignore */ });
    }
  };

  A.disposeCloudDiscs = function () {
    for (const ro of discObservers) { try { ro.disconnect(); } catch { /* ignore */ } }
    discObservers.clear();
    discData.clear();
  };

  function bindCloud(view) {
    if (!view || !view.querySelectorAll) return;
    const go = (word) => A.applyFiltersAndGo({ q: word }, '#/news');
    view.querySelectorAll('[data-cloud-disc]').forEach(disc => {
      if (disc.dataset.cloudBound) return;
      disc.dataset.cloudBound = '1';
      disc.addEventListener('click', (e) => {
        const b = e.target && e.target.closest ? e.target.closest('[data-cloud-word]') : null;
        if (!b || !disc.contains(b)) return;
        go(b.dataset.cloudWord);
      });
    });
    // دکمه‌های واژه بیرون از دایره (جدول پربسامدها، فهرست‌های کنار ابر و…)
    view.querySelectorAll('[data-cloud-word]').forEach(btn => {
      if (btn.closest('[data-cloud-disc]') || btn.dataset.cloudBound) return;
      btn.dataset.cloudBound = '1';
      btn.addEventListener('click', (e) => { e.preventDefault(); go(btn.dataset.cloudWord); });
    });
  }
  A.bindCloud = bindCloud;

  function rangeSub(d) { return d && d.range ? `بازه: ${esc(d.range.fromLabel)} تا ${esc(d.range.toLabel)}` : ''; }

  function alertHtml(a) {
    const lvl = a.level || 'low';
    const lvlLabel = { high: 'فوری', medium: 'مهم', low: 'اطلاعی' }[lvl] || '';
    return `<div class="alert-item lvl-${esc(lvl)}">
      <div class="alert-ico">${esc(a.icon || '🔔')}</div>
      <div style="flex:1;min-width:0">
        <div class="a-title">${esc(a.title)} ${badge(lvlLabel, lvl === 'high' ? 'b-red' : lvl === 'medium' ? 'b-amber' : 'b-gray')}</div>
        <div class="a-desc">${esc(a.description)}</div>
        ${a.action ? `<div class="a-action">← ${esc(a.action)}</div>` : ''}
      </div>
    </div>`;
  }
  A.alertHtml = alertHtml;

  function oppHtml(o, kind) {
    return `<div class="${kind === 'threat' ? 'threat-item' : 'opp-item'}">
      <div class="t">${esc(o.title)}</div>
      <div class="d">${esc(o.description || '')}</div>
      ${o.suggestion ? `<div class="s"><b>پیشنهاد:</b> ${esc(o.suggestion)}</div>` : ''}
    </div>`;
  }
  A.oppHtml = oppHtml;

  /* ================================ داشبورد ================================= */
  A.registerPage('dashboard', {
    title: 'داشبورد مدیریتی',
    crumb: 'نمای کلی پوشش رسانه‌ای اشتغال و توانمندسازی مددجویان',
    async render(view) {
      const d = await A.api('/dashboard?' + A.qs());
      const k = d.kpis || {}; const total = k.totalRelevant || 0;
      const share = (n) => total ? ((n / total) * 100).toFixed(1) : 0;
      const kpi = (label, value, sub, ico, cls = '', goto = '', title = '') => `<div class="card kpi ${cls} ${goto ? 'clickable' : ''}" ${goto ? `data-goto="${goto}"` : ''} ${title ? `title="${esc(title)}"` : ''}>
          <span class="k-ico" aria-hidden="true">${ico}</span><div class="k-main"><div class="k-label">${esc(label)}</div><div class="k-value">${value}</div></div><div class="k-sub">${sub}</div></div>`;
      const cmp = d.compare && d.compare.kpis ? d.compare.kpis : null;
      const deltaBadge = (key) => { if (!cmp || !cmp[key]) return ''; const v = cmp[key].deltaPct; const cls = v > 0 ? 'up' : v < 0 ? 'down' : 'flat'; return `<span class="delta ${cls}" title="نسبت به دوره هم‌طول قبل: ${fa(cmp[key].previous)}">${v > 0 ? '▲' : v < 0 ? '▼' : '■'} ${faDec(Math.abs(v), 1)}٪</span>`; };

      const kpis = `
        <div class="grid g-5">
          ${kpi('کل اخبار رصدشده', fa(k.totalMonitored), `مرتبط: ${fa(k.totalRelevant)} • نامرتبط: ${fa(k.unrelated)}`, '🗂️', 'accent', '', 'کل اخبار گردآوری‌شده از منابع در بازه انتخابی؛ شامل اخبار نامرتبط که از تحلیل هسته کنار گذاشته می‌شوند.')}
          ${kpi('انتشارهای مرتبط', fa(k.totalPublications), `میانگین برداشت هر رویداد: ${faDec(k.avgPickup, 2)} ${deltaBadge('publications')}`, '📰', 'accent')}
          ${kpi('رویدادهای منحصربه‌فرد', fa(k.uniqueStories), `رویدادهای چندرسانه‌ای: ${fa(k.multiSourceStories)} ${deltaBadge('uniqueStories')}`, '🧩', 'accent')}
          ${kpi('رسانه‌های فعال', fa(k.activeOutlets), `استان‌ها: ${fa(k.provincesWithNews)} • شهرستان‌ها: ${fa(k.countiesWithNews)}`, '🏛️', 'accent')}
          ${kpi('اخبار نیازمند بازبینی', fa(k.needsReview), `فقط عنوان/خلاصه: ${fa(k.metadataOnly)} • متن کامل: ${fa(k.fullText)}`, '🔎', k.needsReview ? 'accent-amber' : '')}
        </div>
        <div class="grid g-4 mt">
          ${kpi('رویکرد مثبت', fa(k.positive), `${faDec(share(k.positive), 1)}٪ از انتشارهای مرتبط ${deltaBadge('positive')}`, '👍', 'accent-green')}
          ${kpi('رویکرد منفی', fa(k.negative), `${faDec(share(k.negative), 1)}٪ از انتشارهای مرتبط ${deltaBadge('negative')}`, '👎', 'accent-red')}
          ${kpi('رویکرد خنثی', fa(k.neutral), `${faDec(share(k.neutral), 1)}٪ از انتشارهای مرتبط ${deltaBadge('neutral')}`, '➖', '')}
          ${kpi('بازنشر', fa(k.reposts), `اختصاصی: ${fa(k.exclusive)} • کل انتشار: ${fa(k.totalPublications)}`, '♻️', '', '', 'بازنشر شاخصی جداگانه از فعالیت تولیدی رسانه‌هاست.')}
        </div>`;

      const sum = d.summary || {};
      const summaryCard = `<div class="card summary-card">
        <div class="card-head"><h3>🧠 خلاصه هوشمند وضعیت پوشش</h3><div class="tools">${badge(sum.provider === 'deepseek' ? 'DeepSeek' : 'موتور محلی', 'b-blue')} ${d.range ? badge(`بازه منتهی به ${d.range.toLabel}`, 'b-gray') : ''}</div></div>
        <div class="card-body">
          <ul class="list summary-list">${(sum.bullets || [sum.text || '']).filter(Boolean).map(b => `<li>${esc(b)}</li>`).join('')}</ul>
          ${sum.aiText ? `<div class="note" style="margin-bottom:8px"><b>تحلیل DeepSeek:</b> ${esc(sum.aiText)}</div>` : ''}
          <div class="small muted">${esc(sum.note || '')}</div>
          <div class="toolbar" style="margin-top:10px">
            <a class="btn btn-primary btn-sm" href="#/assistant">پرسش و تحلیل با دستیار 🤖</a>
            <a class="btn btn-outline btn-sm" href="#/reports">مشاهده گزارش مدیریتی کامل 📑</a>
            <a class="btn btn-ghost btn-sm" href="${A.exportUrl('/summary', { days: A.qs().includes('days=') ? undefined : '7' })}" target="_blank" rel="noopener">نسخه JSON خلاصه</a>
          </div>
        </div>
      </div>`;

      const ts = d.topStory;
      const tsOrigin = ts ? ((ts.origin_article && ts.origin_article.source_name) || ts.origin_source_name || '—') : '';
      const topStoryCard = ts ? `<div class="card big-story mt">
        <div class="card-head"><h3>🔥 مهم‌ترین رویداد (بیشترین گستره رسانه‌ای)</h3><div class="tools">${badge(`${fa(ts.source_count)} رسانه`, 'b-gray')} ${badge(`${fa(ts.article_count)} انتشار`, 'b-gray')}</div></div>
        <div class="card-body">
          <span class="bs-kicker">رویداد شاخص بازه</span>
          <div class="story-title">${esc(ts.title)}</div>
          ${ts.lead ? `<p class="story-lead">${esc(ts.lead)}</p>` : ''}
          <div class="bs-stats">
            <div><span>گستره رسانه‌ای</span><b>${fa(ts.source_count)} رسانه</b></div>
            <div><span>انتشارهای ثبت‌شده</span><b>${fa(ts.article_count)} نسخه</b></div>
            <div><span>نخستین ناشر ثبت‌شده</span><b>${esc(tsOrigin)}</b></div>
          </div>
          <div class="badges" style="margin:10px 0 6px">${A.sentimentBadge(ts.dominant_sentiment, ts.sentiment_label)} ${badge(ts.topic_label || '', 'b-gray')} ${ts.province ? badge('📍 ' + ts.province, 'b-gray') : ''} ${ts.needs_review ? badge('نیازمند بازبینی منبع اولیه', 'b-gray') : ''}</div>
          <div class="story-note">${esc(ts.origin_note || '')} • رسانه‌های پوشش‌دهنده: ${esc((ts.sources || []).join('، '))}</div>
          <div class="toolbar" style="margin-top:12px">
            <a class="btn btn-outline btn-sm" href="#/clusters">مشاهده رویدادهای مشترک</a>
            <button class="btn btn-outline btn-sm" type="button" data-open="${ts.origin_article ? ts.origin_article.id : ''}">مشاهده اولین خبر ثبت‌شده</button>
          </div>
        </div>
      </div>` : `<div class="card mt"><div class="card-body">${empty('در این بازه خبر مرتبطی شناسایی نشد.', '📭')}</div></div>`;

      const stanceCard = `<div class="card">
        <div class="card-head"><h3>⚖️ توزیع رویکرد رسانه‌ها</h3><a class="btn btn-ghost btn-xs" href="#/stance">جزئیات ←</a></div>
        <div class="card-body">
          <div class="chart sm" id="dashStance" style="height:226px"></div>
          <div class="stance-pills">
            <div class="pill-stat pos"><span class="ps-top"><i class="dot"></i>مثبت</span><span class="ps-num"><b>${fa(k.positive)}</b><em>${faDec(share(k.positive), 1)}٪</em></span></div>
            <div class="pill-stat neg"><span class="ps-top"><i class="dot"></i>منفی</span><span class="ps-num"><b>${fa(k.negative)}</b><em>${faDec(share(k.negative), 1)}٪</em></span></div>
            <div class="pill-stat neu"><span class="ps-top"><i class="dot"></i>خنثی</span><span class="ps-num"><b>${fa(k.neutral)}</b><em>${faDec(share(k.neutral), 1)}٪</em></span></div>
          </div>
          <div class="note" style="margin-top:12px">موضع خود رسانه از انتقادهای نقل‌شده از زبان اشخاص تفکیک شده است؛ هر خبر دلیل، جمله شاهد، سطح اطمینان و امکان اصلاح دستی دارد.</div>
        </div>
      </div>`;

      const mediaCard = `<div class="card">
        <div class="card-head"><h3>🏆 فعال‌ترین رسانه‌ها</h3><span class="hint">بر اساس خبر منحصربه‌فرد (تولیدی/اختصاصی/تکمیلی)</span><a class="btn btn-ghost btn-xs" href="#/media">رتبه‌بندی کامل ←</a></div>
        <div class="card-body"><div class="chart" id="dashMedia" style="height:300px"></div>
          <div class="small muted">بازنشر شاخصی جداگانه است و در رتبه فعالیت تولیدی رسانه‌ها اثر ندارد.</div>
        </div>
      </div>`;

      const timelineCard = `<div class="card">
        <div class="card-head"><h3>📈 خط زمانی پوشش خبری</h3><span class="hint">انتشارهای مرتبط به تفکیک رویکرد</span><a class="btn btn-ghost btn-xs" href="#/timeline">نمایش کامل ←</a></div>
        <div class="card-body"><div class="chart" id="dashTimeline" style="height:300px"></div></div>
      </div>`;

      const mapCard = `<div class="card">
        <div class="card-head"><h3>🗺️ پراکندگی جغرافیایی پوشش</h3><span class="hint">${fa(d.nationalCount)} خبر در سطح ملی/بدون انتساب استانی</span><a class="btn btn-ghost btn-xs" href="#/map">تحلیل استانی ←</a></div>
        <div class="card-body"><div class="chart" id="dashMap" style="height:360px"></div></div>
      </div>`;

      const cloudWords = d.cloud || [];
      const cloudCard = `<div class="card cloud-card">
        <div class="card-head"><h3>☁️ ابر واژگان پربسامد</h3><div class="tools"><span class="hint">${fa(Math.min(44, cloudWords.length))} واژه پربسامد${cloudWords.length > 44 ? ` از ${fa(cloudWords.length)}` : ''}</span><a class="btn btn-ghost btn-xs" href="#/wordcloud">ابر کامل ←</a></div></div>
        <div class="card-body">
          <div class="cloud-stage">${cloudWords.length ? A.cloudDiscHtml(cloudWords, { limit: 44, variant: 'compact' }) : empty('در این بازه واژه‌ای برای نمایش نیست.', '☁️')}</div>
          <div class="small muted" style="margin-top:8px;text-align:center">اندازه واژه‌ها متناسب با تعداد اخبار است؛ با کلیک روی هر واژه، اخبار مرتبط جست‌وجو می‌شود.</div>
        </div>
      </div>`;

      const mc = d.mostCovered || [];
      const mostCoveredCard = `<div class="card">
        <div class="card-head"><h3>🔗 رویدادهای با بیشترین پوشش رسانه‌ای</h3><a class="btn btn-ghost btn-xs" href="#/clusters">همه رویدادها ←</a></div>
        <div class="card-body flush"><div class="table-wrap"><table class="tbl">
          <thead><tr><th>#</th><th>رویداد</th><th>گستره رسانه‌ای</th><th>انتشار</th><th>موضوع</th><th>رویکرد غالب</th><th>نخستین ناشر ثبت‌شده</th><th></th></tr></thead>
          <tbody>${mc.length ? mc.map((c, i) => `<tr>
            <td><span class="rank ${i < 3 ? 'r' + (i + 1) : ''}">${fa(i + 1)}</span></td>
            <td class="title-cell"><div>${esc(A.truncate(c.title, 90))}</div><div class="badges" style="margin-top:3px">${c.needs_review ? badge('نیازمند بازبینی', 'b-amber') : ''}${(c.sources || []).slice(0, 4).map(s => `<span class="chip">${esc(s)}</span>`).join('')}${(c.sources || []).length > 4 ? `<span class="chip">+${fa(c.sources.length - 4)}</span>` : ''}</div></td>
            <td class="nowrap"><b>${fa(c.source_count)}</b> رسانه</td>
            <td class="nowrap">${fa(c.article_count)} نسخه</td>
            <td>${esc(c.topic_label || '')}</td>
            <td>${A.sentimentBadge(c.dominant_sentiment, c.sentiment_label)}</td>
            <td class="small">${esc(c.origin_source_name || '—')}</td>
            <td class="nowrap"><button class="btn btn-ghost btn-xs" type="button" data-open="${c.origin_article ? c.origin_article.id : ''}">جزئیات</button></td>
          </tr>`).join('') : `<tr><td colspan="8">${empty('رویدادی برای نمایش نیست.', '📭')}</td></tr>`}</tbody>
        </table></div></div>
      </div>`;

      const alertsCard = `<div class="card">
        <div class="card-head"><h3>🚨 هشدارهای رسانه‌ای</h3><a class="btn btn-ghost btn-xs" href="#/opportunities">تحلیل کامل ←</a></div>
        <div class="card-body" style="padding-top:6px">${(d.alerts || []).length ? d.alerts.map(alertHtml).join('') : empty('در حال حاضر هشدار فعالی وجود ندارد.', '✅')}</div>
      </div>`;

      const importantCard = `<div class="card">
        <div class="card-head"><h3>⭐ اخبار مهم و اولویت‌دار</h3><span class="hint">اخبار علامت‌خورده «مهم»، رویدادهای پرمخاطب و اخبار منفی</span><a class="btn btn-ghost btn-xs" href="#/news">همه اخبار ←</a></div>
        <div class="card-body flush">${(d.latestImportant || []).length ? d.latestImportant.map(a => articleItem(a)).join('') : empty('خبری برای نمایش نیست.', '📭')}</div>
      </div>`;

      const oppThreatCard = `<div class="grid g-2">
        <div class="card"><div class="card-head"><h3 style="color:var(--green)">🌱 فرصت‌های رسانه‌ای</h3><a class="btn btn-ghost btn-xs" href="#/opportunities">همه ←</a></div><div class="card-body" style="padding-top:8px">${(d.opportunities || []).length ? d.opportunities.map(o => oppHtml(o, 'opp')).join('') : empty('فرصت برجسته‌ای شناسایی نشد.', '🌱')}</div></div>
        <div class="card"><div class="card-head"><h3 style="color:var(--red)">⚠️ تهدیدها و محورهای انتقادی</h3><a class="btn btn-ghost btn-xs" href="#/opportunities">همه ←</a></div><div class="card-body" style="padding-top:8px">${(d.threats || []).length ? d.threats.map(o => oppHtml(o, 'threat')).join('') : empty('تهدید برجسته‌ای شناسایی نشد.', '🛡️')}</div></div>
      </div>`;

      const wr = d.weeklyReport || {};
      const wrCard = `<div class="card mt">
        <div class="card-head"><h3>📑 گزارش مدیریتی ${esc(wr.rangeLabel || '')}</h3><div class="tools">
          <a class="btn btn-primary btn-sm" href="#/reports">مشاهده گزارش کامل (۱۵ بخش)</a>
          <a class="btn btn-outline btn-sm" href="${A.exportUrl('/reports/management/export', { format: 'pdf', save: '0' })}" target="_blank" rel="noopener">دانلود PDF</a>
          <a class="btn btn-outline btn-sm" href="${A.exportUrl('/reports/management/export', { format: 'docx', save: '0' })}" target="_blank" rel="noopener">دانلود Word</a>
        </div></div>
        <div class="card-body">
          <div class="badges" style="margin-bottom:8px">${(wr.sections || []).map((s, i) => `<span class="chip">${fa(i + 1)}. ${esc(s.title)}</span>`).join('')}</div>
          <div class="grid g-4" style="gap:8px">
            <div class="pill-stat">انتشار مرتبط <b>${fa(wr.kpis ? wr.kpis.totalRelevant : k.totalRelevant)}</b></div>
            <div class="pill-stat">رویداد منحصربه‌فرد <b>${fa(wr.kpis ? wr.kpis.uniqueStories : k.uniqueStories)}</b></div>
            <div class="pill-stat">هشدار فعال <b>${fa(wr.alerts || 0)}</b></div>
            <div class="pill-stat">فرصت / تهدید شناسایی‌شده <b>${fa((wr.opportunities || []).length)} / ${fa((wr.threats || []).length)}</b></div>
          </div>
          <div class="small muted" style="margin-top:8px">این گزارش به‌صورت خودکار از داده‌های واقعی بانک اطلاعاتی تولید می‌شود و شامل ۱۵ بخش استاندارد (خلاصه مدیریتی، روش، شاخص‌ها، روند، رسانه‌ها، رویکرد، موضوعات، رویدادها، جغرافیا، شبکه، فرصت‌ها، تهدیدها، هشدارها، کیفیت داده و پیشنهادها) است.</div>
        </div>
      </div>`;

      const scopeChips = Object.entries(d.counts && d.counts.byScope || {}).map(([kk, v]) => `<span class="chip">${esc({ national: 'ملی', provincial: 'استانی', city: 'شهرستانی' }[kk] || kk)}: ${fa(v)}</span>`).join('');
      const contentChips = Object.entries(d.counts && d.counts.byContent || {}).map(([kk, v]) => `<span class="chip">${esc({ full: 'متن کامل', partial: 'متن بخشی', metadata_only: 'فقط عنوان/خلاصه' }[kk] || kk)}: ${fa(v)}</span>`).join('');

      const hero = `<section class="dash-hero" aria-label="خلاصه وضعیت بازه">
        <div class="hero-copy">
          <span class="hero-kicker">سامانه هوشمند رصد و تحلیل رسانه‌ای اشتغال</span>
          <h2>داشبورد مدیریتی پوشش رسانه‌ای</h2>
          <div class="hero-sub">${rangeSub(d)}${d.topTopic ? ` • موضوع غالب: <b>${esc(d.topTopic.label)}</b> (${fa(d.topTopic.publications)} انتشار)` : ''}${d.topOutlet ? ` • فعال‌ترین رسانه: <b>${esc(d.topOutlet.source_name)}</b>` : ''}</div>
          <div class="hero-chips">${scopeChips} ${contentChips}</div>
        </div>
        <div class="hero-side">
          <div class="hero-live">${d.lastIngestAt ? `<span class="live-dot"></span> آخرین رصد: ${esc(faDate(d.lastIngestAt))}` : 'هنوز رصدی ثبت نشده'}</div>
          <div class="hero-mini">
            <span><b>${fa(k.totalMonitored)}</b> خبر رصدشده</span>
            <span><b>${fa(k.activeOutlets)}</b> رسانه فعال</span>
            <span><b>${fa(k.provincesWithNews)}</b> استان دارای خبر</span>
          </div>
        </div>
      </section>`;

      view.innerHTML = `
        ${hero}
        ${kpis}
        <div class="grid g-3-2 mt">${summaryCard}${stanceCard}</div>
        ${topStoryCard}
        <div class="grid g-3-2 mt">${timelineCard}${mediaCard}</div>
        <div class="grid g-3-2 mt">${mapCard}${cloudCard}</div>
        <div class="mt">${mostCoveredCard}</div>
        <div class="grid g-2-1 mt">${importantCard}${alertsCard}</div>
        <div class="mt">${oppThreatCard}</div>
        ${wrCard}
      `;

      // charts
      C.timeline(view.querySelector('#dashTimeline'), d.timeline || []);
      C.donut(view.querySelector('#dashStance'), { positive: k.positive, negative: k.negative, neutral: k.neutral });
      C.hbar(view.querySelector('#dashMedia'), (d.topMedia || []).map(m => ({ name: m.source_name, value: m.unique_articles, sub: `بازنشر: ${fa(m.repost_count)} • کل انتشار: ${fa(m.total_publications)} • اختصاصی: ${fa(m.exclusive_count)}` })), { label: 'خبر منحصربه‌فرد', labelWidth: 105 });
      C.iranMap(view.querySelector('#dashMap'), d.map || [], {
        onClick: (r) => { A.applyFiltersAndGo({ province: r.province }, '#/map'); }
      });
      A.layoutCloudDiscs(view);
      bindCloud(view);
    }
  });

  /* ================================== اخبار ================================== */
  const NEWS_UX_KEY = 'emdad-monitor-news-ux-v1';
  function newsUx() { try { return { sort: 'newest', exclude: '1', ...JSON.parse(localStorage.getItem(NEWS_UX_KEY) || '{}') }; } catch { return { sort: 'newest', exclude: '1' }; } }
  function saveNewsUx(v) { try { localStorage.setItem(NEWS_UX_KEY, JSON.stringify(v)); } catch { /* ignore */ } }

  A.registerPage('news', {
    title: 'اخبار رصدشده',
    crumb: 'فهرست کامل اخبار با فیلتر، جست‌وجو، نشان‌گذاری و ویرایش تحلیل',
    async render(view, params) {
      const ux = newsUx();
      const p = Math.max(1, Number(params.page || 1));
      const viewKey = params.view || 'all';
      const extra = { page: p, limit: 25, sort: ux.sort };
      if (ux.exclude === '1') extra.exclude_unrelated = '1';
      if (viewKey === 'bookmarked') extra.bookmarked = '1';
      else if (viewKey === 'important') extra.important = '1';
      else if (viewKey === 'review') extra.review = '1';

      const d = await A.api('/articles?' + A.qs(extra));
      const f = d.facets || {};
      const relChips = Object.entries(f.relevance || {}).map(([kk, v]) => `${esc({ fully_related: 'کاملاً مرتبط', related: 'مرتبط', indirect: 'غیرمستقیم', unrelated: 'نامرتبط' }[kk] || kk)}: ${fa(v)}`).join(' • ');
      const sentChips = Object.entries(f.sentiment || {}).map(([kk, v]) => `${esc({ positive: 'مثبت', negative: 'منفی', neutral: 'خنثی' }[kk] || kk)}: ${fa(v)}`).join(' • ');
      const statusChips = Object.entries(f.news_status || {}).map(([kk, v]) => `${esc({ exclusive: 'اختصاصی', produced: 'تولیدی', repost: 'بازنشر', supplementary: 'تکمیلی' }[kk] || kk)}: ${fa(v)}`).join(' • ');

      const tabs = [
        ['all', 'همه اخبار'], ['bookmarked', '★ نشان‌شده‌ها'], ['important', '⚑ مهم‌ها'], ['review', '🔎 نیازمند بازبینی']
      ].map(([kk, label]) => `<button type="button" class="tab ${viewKey === kk ? 'active' : ''}" data-view="${kk}">${label}</button>`).join('');

      view.innerHTML = `
        <div class="page-head">
          <div><h2>${viewKey === 'all' ? 'اخبار رصدشده' : viewKey === 'bookmarked' ? 'اخبار نشان‌شده' : viewKey === 'important' ? 'اخبار مهم' : 'اخبار نیازمند بازبینی'}</h2>
          <div class="sub">${rangeSub(d)} • ${fa(d.total)} خبر مطابق فیلترها${viewKey === 'all' && ux.exclude === '1' ? ' (اخبار نامرتبط پنهان شده‌اند)' : ''}</div></div>
          <div class="page-actions">
            <a class="btn btn-outline btn-sm" href="${A.exportUrl('/analytics/export', { format: 'xlsx' })}">⬇ خروجی اکسل (همین فیلترها)</a>
          </div>
        </div>
        <div class="card mb"><div class="card-body" style="padding-bottom:10px">
          <div class="tabs" id="newsTabs">${tabs}</div>
          <div class="toolbar">
            <label>مرتب‌سازی:
              <select id="newsSort">
                <option value="newest" ${ux.sort === 'newest' ? 'selected' : ''}>جدیدترین انتشار</option>
                <option value="oldest" ${ux.sort === 'oldest' ? 'selected' : ''}>قدیمی‌ترین انتشار</option>
                <option value="pickup" ${ux.sort === 'pickup' ? 'selected' : ''}>بیشترین گستره رسانه‌ای</option>
                <option value="relevant" ${ux.sort === 'relevant' ? 'selected' : ''}>بیشترین امتیاز ارتباط</option>
                <option value="confidence" ${ux.sort === 'confidence' ? 'selected' : ''}>بیشترین اطمینان تحلیل رویکرد</option>
              </select>
            </label>
            <label class="check"><input type="checkbox" id="newsExclude" ${ux.exclude === '1' ? 'checked' : ''}> پنهان‌کردن اخبار نامرتبط</label>
            <span class="fb-spacer"></span>
            <span class="small muted">ترکیب فیلتر فعلی — ${relChips}</span>
          </div>
          <div class="small muted" style="margin-top:4px">${sentChips} ${statusChips ? ' | ' + statusChips : ''}</div>
        </div></div>
        <div class="card"><div class="card-body flush" id="newsList">
          ${d.items && d.items.length ? d.items.map(a => articleItem(a)).join('') : empty('خبری با این فیلترها یافت نشد. بازه زمانی را بزرگ‌تر کنید یا فیلترها را بردارید.', '🔍')}
        </div>
        ${d.pages > 1 ? `<div class="pager">
          <button class="btn btn-outline btn-sm" data-page="${p - 1}" ${p <= 1 ? 'disabled' : ''}>→ صفحه قبل</button>
          <span class="pg-info">صفحه ${fa(p)} از ${fa(d.pages)} • ${fa(d.total)} خبر</span>
          <button class="btn btn-outline btn-sm" data-page="${p + 1}" ${p >= d.pages ? 'disabled' : ''}>صفحه بعد ←</button>
        </div>` : (d.total > 0 ? `<div class="pager"><span class="pg-info">${fa(d.total)} خبر — همه در یک صفحه</span></div>` : '')}
        </div>
        <div class="note mt">راهنما: با کلیک روی عنوان هر خبر، جزئیات کامل، متن (در صورت دسترسی)، جمله شاهد تحلیل رویکرد و امکان <b>اصلاح دستی</b> باز می‌شود. دکمه‌های ☆ (نشان‌گذاری) و ⚑ (مهم) در هر ردیف قابل استفاده‌اند. «بازنشر» بودن هر خبر در ستون شاخه‌ها/برچسب‌ها مشخص است و به‌صورت شاخصی جدا از تولید رسانه‌ها گزارش می‌شود.</div>
      `;

      // tabs
      view.querySelectorAll('#newsTabs .tab').forEach(t => t.addEventListener('click', () => {
        const v = t.dataset.view;
        A.navTo(v === 'all' ? '#/news' : `#/news?view=${v}`);
      }));
      const sortEl = view.querySelector('#newsSort');
      if (sortEl) sortEl.addEventListener('change', () => { saveNewsUx({ ...ux, sort: sortEl.value }); delete A.currentParams.page; A.refresh(); });
      const exEl = view.querySelector('#newsExclude');
      if (exEl) exEl.addEventListener('change', () => { saveNewsUx({ ...ux, exclude: exEl.checked ? '1' : '0' }); delete A.currentParams.page; A.refresh({ keepScroll: true }); });
      view.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => {
        const np = Number(b.dataset.page); if (!np || b.disabled) return;
        A.currentParams.page = np; A.refresh();
      }));
    }
  });

  /* ================================== رسانه‌ها ================================= */
  A.registerPage('media', {
    title: 'فعال‌ترین رسانه‌ها',
    crumb: 'رتبه‌بندی رسانه‌ها بر اساس فعالیت واقعی و تولید خبر منحصربه‌فرد',
    async render(view) {
      const d = await A.api('/media?' + A.qs());
      const t = d.totals || {};
      const rows = d.ranking || [];
      const kpi = (label, value, ico) => `<div class="card kpi"><span class="k-ico">${ico}</span><div class="k-label">${esc(label)}</div><div class="k-value">${value}</div></div>`;
      view.innerHTML = `
        <div class="page-head">
          <div><h2>رتبه‌بندی فعالیت رسانه‌ها</h2><div class="sub">${rangeSub(d)} • رتبه‌بندی بر اساس «خبر منحصربه‌فرد» (تولیدی، اختصاصی و گزارش تکمیلی) — بازنشر شاخصی جداگانه است</div></div>
          <div class="page-actions">
            <a class="btn btn-outline btn-sm" href="${A.exportUrl('/analytics/export', { format: 'xlsx' })}">⬇ خروجی اکسل</a>
          </div>
        </div>
        <div class="grid g-5">
          ${kpi('رسانه‌های فعال', fa(t.outlets), '🏛️')}
          ${kpi('کل انتشارهای مرتبط', fa(t.total_publications), '📰')}
          ${kpi('خبر منحصربه‌فرد', fa(t.unique_articles), '✍️')}
          ${kpi('اختصاصی', fa(t.exclusive), '⭐')}
          ${kpi('بازنشر', fa(t.reposts), '♻️')}
        </div>
        <div class="card mt">
          <div class="card-head"><h3>📊 مقایسه فعالیت تولیدی و بازنشر رسانه‌ها</h3><span class="hint">نمودار میله‌ای: تعداد خبر منحصربه‌فرد (آبی) در برابر بازنشر (طوسی)</span></div>
          <div class="card-body"><div class="chart" id="mediaChart" style="height:${Math.max(240, Math.min(460, rows.length * 28 + 60))}px"></div></div>
        </div>
        <div class="card mt">
          <div class="card-head"><h3>🏆 جدول رتبه‌بندی رسانه‌ها</h3><span class="hint">با کلیک روی نام رسانه، صفحه اخبار همان رسانه باز می‌شود</span></div>
          <div class="card-body flush"><div class="table-wrap"><table class="tbl">
            <thead><tr>
              <th>رتبه</th><th>رسانه</th><th>خبر منحصربه‌فرد</th><th>اختصاصی</th><th>بازنشر</th><th>کل انتشار</th><th>رویدادهای پوشش‌داده</th><th>میانگین برداشت</th><th>رویکرد (مثبت/منفی/خنثی)</th><th>موضوعات اصلی</th><th>استان‌های شاخص</th><th></th>
            </tr></thead>
            <tbody>${rows.length ? rows.map(m => `<tr>
              <td><span class="rank ${m.rank <= 3 ? 'r' + m.rank : ''}">${fa(m.rank)}</span></td>
              <td class="title-cell"><a href="#/outlet/${m.source_id}" style="color:var(--navy)">${esc(m.source_name)}</a><div class="sub">${esc({ news_agency: 'خبرگزاری', newspaper: 'روزنامه', news_site: 'پایگاه خبری', local: 'رسانه استانی/محلی', other: 'سایر' }[m.kind] || m.kind || '')}${m.scope === 'local' ? ' • استانی/محلی' : ' • سراسری'}</div></td>
              <td style="min-width:130px"><div class="bar-row"><div class="bar"><i style="width:${m.bar}%"></i></div><span class="v">${fa(m.unique_articles)}</span></div></td>
              <td>${m.exclusive_count ? `<span class="badge b-amber">${fa(m.exclusive_count)}</span>` : '<span class="muted">۰</span>'}</td>
              <td style="min-width:110px"><div class="bar-row"><div class="bar" style="--c:#9fb0c6"><i style="width:${m.repostBar}%;background:#9fb0c6"></i></div><span class="v">${fa(m.repost_count)}</span></div></td>
              <td><b>${fa(m.total_publications)}</b></td>
              <td>${fa(m.unique_stories)} <span class="sub">(${fa(m.multi_source_stories)} چندرسانه‌ای)</span></td>
              <td>${faDec(m.avg_pickup, 2)}</td>
              <td style="min-width:130px">${C.stackBarHtml(m.sentiment.positive, m.sentiment.negative, m.sentiment.neutral)}<div class="sub" style="margin-top:2px">${fa(m.sentiment.positive)} / ${fa(m.sentiment.negative)} / ${fa(m.sentiment.neutral)}</div></td>
              <td>${(m.top_topics || []).slice(0, 2).map(x => `<span class="chip">${esc(x.label)} (${fa(x.count)})</span>`).join(' ') || '—'}</td>
              <td>${(m.provinces || []).slice(0, 2).map(x => `<span class="chip">${esc(x.name)} (${fa(x.count)})</span>`).join(' ') || '—'}</td>
              <td class="nowrap"><a class="btn btn-ghost btn-xs" href="#/outlet/${m.source_id}">اخبار این رسانه ←</a></td>
            </tr>`).join('') : `<tr><td colspan="12">${empty('در بازه و فیلترهای فعلی رسانه فعالی وجود ندارد.', '🏛️')}</td></tr>`}</tbody>
          </table></div></div>
          <div class="card-foot">${esc(d.note || '')}</div>
        </div>
      `;
      C.hbar(view.querySelector('#mediaChart'), rows.map(m => ({ name: m.source_name, value: m.unique_articles, sub: `بازنشر: ${fa(m.repost_count)} • کل انتشار: ${fa(m.total_publications)}` })), { label: 'خبر منحصربه‌فرد', labelWidth: 130, barWidth: 13 });
      // نمودار میله‌ای گروه‌بندی‌شده تولید در برابر بازنشر
      const box = view.querySelector('#mediaChart');
      if (box && rows.length) {
        C.groupedBar(box, rows.map(m => m.source_name), [
          { name: 'خبر منحصربه‌فرد', data: rows.map(m => m.unique_articles) },
          { name: 'بازنشر', data: rows.map(m => m.repost_count) }
        ], { colors: ['#1b5fbd', '#b7c3d3'], rotate: rows.length > 8 ? 24 : 0 });
        box.style.height = Math.max(300, Math.min(520, rows.length * 34 + 110)) + 'px';
        setTimeout(() => C.resizeAll(), 50);
      }
    }
  });

  /* ================================= صفحه رسانه ================================ */
  A.registerPage('outlet', {
    title: 'صفحه رسانه',
    crumb: 'نمای تفصیلی اخبار، رویکرد و موضوعات یک رسانه',
    async render(view, params) {
      const id = Number(params.id);
      if (!id) { view.innerHTML = errorBlock('شناسه رسانه نامعتبر است.'); return; }
      const extra = A.state.filters.days === 'custom' ? { from: A.state.filters.from, to: A.state.filters.to } : { days: A.state.filters.days === 'all' ? '30' : A.state.filters.days };
      let d;
      try { d = await A.api(`/outlets/${id}?${new URLSearchParams(extra)}`); }
      catch (e) { view.innerHTML = errorBlock(e.message); return; }
      const s = d.source || {}; const st = d.stats; const stance = d.stance || { positive: 0, negative: 0, neutral: 0 };
      const statusCls = { ok: 'b-green', limited: 'b-amber', error: 'b-red', blocked: 'b-red', pending: 'b-gray', discovered: 'b-blue' }[s.status] || 'b-gray';
      const statusLabel = { ok: 'فعال/در دسترس', limited: 'دسترسی محدود', error: 'خطا در دسترسی', blocked: 'مسدود', pending: 'بررسی‌نشده', discovered: 'خودکشف' }[s.status] || s.status;
      const stat = (label, val, sub = '') => `<div class="card kpi"><div class="k-label">${esc(label)}</div><div class="k-value">${val}</div><div class="k-sub">${sub}</div></div>`;
      view.innerHTML = `
        <div class="page-head">
          <div><h2>${esc(s.name || 'رسانه')}</h2><div class="sub">${esc(s.kind_label || '')} • ${esc(s.scope_label || '')}${s.province ? ' • ' + esc(s.province) : ''} • ${rangeSub(d)}</div></div>
          <div class="page-actions">
            <a class="btn btn-ghost btn-sm" href="#/media">→ بازگشت به رتبه‌بندی رسانه‌ها</a>
            ${s.base_url ? `<a class="btn btn-outline btn-sm" href="${esc(s.base_url)}" target="_blank" rel="noopener noreferrer">پایگاه خبری ↗</a>` : ''}
            ${s.feed_url ? `<a class="btn btn-outline btn-sm" href="${esc(s.feed_url)}" target="_blank" rel="noopener noreferrer">فید RSS ↗</a>` : ''}
          </div>
        </div>
        <div class="card mb"><div class="card-body" style="padding:11px 15px">
          <div class="badges" style="margin-bottom:5px">${badge('وضعیت دسترسی: ' + statusLabel, statusCls)} ${s.enabled ? badge('فعال در رصد', 'b-green') : badge('غیرفعال', 'b-gray')} ${(s.domains || []).map(x => `<span class="chip ltr">${esc(x)}</span>`).join(' ')}</div>
          <div class="small" style="color:var(--text-2)">${esc(s.status_note || 'وضعیت دسترسی این منبع هنوز بررسی نشده است.')}</div>
          ${s.last_checked_at ? `<div class="small muted" style="margin-top:3px">آخرین بررسی سلامت: ${esc(faDate(s.last_checked_at))}</div>` : ''}
        </div></div>
        <div class="grid g-5">
          ${stat('خبر منحصربه‌فرد', fa(st ? st.unique_articles : 0), st ? `رتبه ${fa(st.rank)} در بازه` : 'در بازه انتخابی خبری نیست')}
          ${stat('کل انتشار', fa(st ? st.total_publications : 0), st ? `بازنشر: ${fa(st.repost_count)} • اختصاصی: ${fa(st.exclusive_count)}` : '')}
          ${stat('رویدادهای پوشش‌داده', fa(st ? st.unique_stories : 0), st ? `چندرسانه‌ای: ${fa(st.multi_source_stories)}` : '')}
          ${stat('میانگین برداشت', st ? faDec(st.avg_pickup, 2) : '۰', 'تعداد نسخه‌های هر رویداد در خوشه‌های این رسانه')}
          ${stat('کل اخبار ثبت‌شده (کل دوره)', fa((d.articles || []).length), 'شامل همه اخبار ذخیره‌شده از این رسانه')}
        </div>
        <div class="grid g-3-2 mt">
          <div class="card"><div class="card-head"><h3>📈 روند انتشار این رسانه</h3></div><div class="card-body"><div class="chart" id="outletTimeline"></div></div></div>
          <div class="card"><div class="card-head"><h3>⚖️ رویکرد اخبار این رسانه در بازه</h3></div><div class="card-body"><div class="chart sm" id="outletStance"></div></div></div>
        </div>
        <div class="grid g-2 mt">
          <div class="card"><div class="card-head"><h3>🧩 موضوعات تحت پوشش</h3></div><div class="card-body">${(d.topics || []).length ? (d.topics || []).map(t => `<div class="bar-row" style="margin-bottom:6px"><span style="min-width:150px;font-size:12.5px">${esc(t.label)}</span><div class="bar"><i style="width:${t.share}%"></i></div><span class="v">${fa(t.publications)}</span></div>`).join('') : empty('داده‌ای نیست.', '🧩')}</div></div>
          <div class="card"><div class="card-head"><h3>📍 استان‌های مورد اشاره</h3></div><div class="card-body">${(d.provinces || []).length ? (d.provinces || []).map(p => `<div class="bar-row" style="margin-bottom:6px"><span style="min-width:150px;font-size:12.5px">${esc(p.province)}</span><div class="bar"><i style="width:${Math.round(p.publications / Math.max(1, d.provinces[0].publications) * 100)}%"></i></div><span class="v">${fa(p.publications)}</span></div>`).join('') : empty('داده‌ای نیست.', '📍')}</div></div>
        </div>
        <div class="card mt">
          <div class="card-head"><h3>📰 اخبار ثبت‌شده از این رسانه</h3><span class="hint">${fa((d.articles || []).length)} خبر در کل بانک اطلاعاتی (همه دوره‌ها)</span></div>
          <div class="card-body flush">${(d.articles || []).length ? d.articles.map(a => articleItem(a)).join('') : empty('هنوز خبری از این رسانه ثبت نشده است.', '📰')}</div>
        </div>
      `;
      C.timeline(view.querySelector('#outletTimeline'), d.timeline || [], { showAll: false });
      C.donut(view.querySelector('#outletStance'), stance);
    }
  });

  /* =============================== رویکرد رسانه‌ها =============================== */
  A.registerPage('stance', {
    title: 'رویکرد رسانه‌ها',
    crumb: 'تحلیل موضع رسانه‌ها، تفکیک انتقاد نقل‌شده از موضع رسانه و سطح اطمینان',
    async render(view) {
      const d = await A.api('/stance?' + A.qs());
      const c = d.count || { positive: 0, negative: 0, neutral: 0 }; const sh = d.share || {};
      const conf = d.confidence || { high: 0, medium: 0, low: 0 };
      const shareCard = (label, n, pct, cls, ico, color) => `<div class="card kpi"><span class="k-ico">${ico}</span><div class="k-label">${label}</div><div class="k-value" style="color:${color}">${fa(n)}</div><div class="k-sub">${faDec(pct, 1)}٪ از ${fa(d.total)} انتشار مرتبط</div><div class="bar ${cls}" style="margin-top:6px"><i style="width:${Math.min(100, pct)}%"></i></div></div>`;
      view.innerHTML = `
        <div class="page-head">
          <div><h2>تحلیل رویکرد رسانه‌ها</h2><div class="sub">${rangeSub(d)} • کل انتشارهای مرتبط تحلیل‌شده: ${fa(d.total)} • اصلاحات دستی ثبت‌شده: ${fa(d.manualOverrides || 0)}</div></div>
        </div>
        <div class="grid g-4">
          ${shareCard('رویکرد مثبت', c.positive, sh.positive || 0, 'green', '👍', 'var(--green)')}
          ${shareCard('رویکرد منفی', c.negative, sh.negative || 0, 'red', '👎', 'var(--red)')}
          ${shareCard('رویکرد خنثی', c.neutral, sh.neutral || 0, 'amber', '➖', '#6b7c93')}
          <div class="card kpi"><span class="k-ico">🎯</span><div class="k-label">سطح اطمینان تحلیل</div><div class="k-value" style="font-size:19px">${fa(conf.high)} <span class="small muted">بالا</span> / ${fa(conf.medium)} <span class="small muted">متوسط</span> / ${fa(conf.low)} <span class="small muted">پایین</span></div><div class="k-sub">بالا ≥ ۷۵٪ • متوسط ۶۰–۷۵٪ • پایین &lt; ۶۰٪</div></div>
        </div>
        <div class="grid g-2-1 mt">
          <div class="card"><div class="card-head"><h3>⚖️ توزیع کلی رویکرد</h3></div><div class="card-body"><div class="chart" id="stanceDonut" style="height:300px"></div></div></div>
          <div class="card"><div class="card-head"><h3>📖 روش تحلیل رویکرد</h3></div><div class="card-body">
            <p class="small" style="line-height:2;color:var(--text-2)">${esc(d.method || '')}</p>
            <ul class="list small" style="color:var(--text-2)">
              <li><b>تفکیک موضع رسانه از نقل‌قول:</b> انتقاد یا تمجید نقل‌شده از زبان اشخاص با وزن کمتری در تعیین موضع رسانه لحاظ می‌شود.</li>
              <li><b>قابلیت بازبینی:</b> هر خبر در کشوی جزئیات، دکمه «اصلاح دستی رویکرد» دارد و دلیل و جمله شاهد قابل ویرایش است.</li>
              <li><b>هشدار:</b> اخبار دارای رویکرد منفی با اطمینان پایین باید توسط کارشناس رسانه‌ای بازبینی شوند.</li>
            </ul>
            ${(d.manualOverrides || 0) ? `<div class="note">${fa(d.manualOverrides)} خبر دارای اصلاح دستی رویکرد توسط کاربر است؛ این اصلاحات در همه شاخص‌ها اعمال شده‌اند.</div>` : ''}
          </div></div>
        </div>
        <div class="card mt">
          <div class="card-head"><h3>🏛️ رویکرد به تفکیک رسانه</h3><span class="hint">ستون «سهم منفی» نشان‌دهنده تمرکز پوشش انتقادی هر رسانه است</span></div>
          <div class="card-body flush"><div class="table-wrap"><table class="tbl">
            <thead><tr><th>رسانه</th><th>کل انتشار</th><th>مثبت</th><th>منفی</th><th>خنثی</th><th style="min-width:160px">ترکیب رویکرد</th><th>سهم منفی</th><th></th></tr></thead>
            <tbody>${(d.byOutlet || []).length ? d.byOutlet.map(o => { const tt = o.total || 1; return `<tr>
              <td class="title-cell"><a href="#/outlet/${o.source_id}" style="color:var(--navy)">${esc(o.source_name)}</a></td>
              <td>${fa(o.total)}</td><td>${fa(o.positive || 0)}</td><td>${fa(o.negative || 0)}</td><td>${fa(o.neutral || 0)}</td>
              <td>${C.stackBarHtml(o.positive, o.negative, o.neutral)}</td>
              <td>${o.negative ? badge(faDec((o.negative / tt) * 100, 1) + '٪', 'b-red') : '<span class="muted">۰٪</span>'}</td>
              <td class="nowrap"><a class="btn btn-ghost btn-xs" href="#/outlet/${o.source_id}">جزئیات ←</a></td>
            </tr>`; }).join('') : `<tr><td colspan="8">${empty('داده‌ای برای نمایش نیست.', '⚖️')}</td></tr>`}</tbody>
          </table></div></div>
        </div>
        <div class="card mt">
          <div class="card-head"><h3>🧩 رویکرد به تفکیک موضوع</h3></div>
          <div class="card-body flush"><div class="table-wrap"><table class="tbl">
            <thead><tr><th>موضوع</th><th>انتشار</th><th>مثبت</th><th>منفی</th><th>خنثی</th><th style="min-width:160px">ترکیب رویکرد</th><th></th></tr></thead>
            <tbody>${(d.topics || []).map(t => `<tr><td class="title-cell">${esc(t.label)}</td><td>${fa(t.publications)}</td><td>${fa(t.positive || 0)}</td><td>${fa(t.negative || 0)}</td><td>${fa(t.neutral || 0)}</td><td>${C.stackBarHtml(t.positive, t.negative, t.neutral)}</td><td><button class="btn btn-ghost btn-xs" type="button" data-stance-topic="${esc(t.id)}">اخبار این موضوع ←</button></td></tr>`).join('') || `<tr><td colspan="7">${empty('داده‌ای نیست.', '🧩')}</td></tr>`}</tbody>
          </table></div></div>
        </div>
        <div class="grid g-2 mt">
          <div class="card"><div class="card-head"><h3 style="color:var(--red)">👎 تازه‌ترین اخبار با رویکرد منفی</h3><span class="hint">${fa(c.negative)} انتشار</span></div><div class="card-body flush">${(d.latestNegative || []).length ? d.latestNegative.map(a => articleItem(a, { showStatus: false })).join('') : empty('در این بازه خبر منفی‌ای شناسایی نشد.', '🛡️')}</div></div>
          <div class="card"><div class="card-head"><h3 style="color:var(--green)">👍 تازه‌ترین اخبار با رویکرد مثبت</h3><span class="hint">${fa(c.positive)} انتشار</span></div><div class="card-body flush">${(d.latestPositive || []).length ? d.latestPositive.map(a => articleItem(a, { showStatus: false })).join('') : empty('در این بازه خبر مثبتی شناسایی نشد.', '👍')}</div></div>
        </div>
      `;
      C.donut(view.querySelector('#stanceDonut'), c);
      view.querySelectorAll('[data-stance-topic]').forEach(b => b.addEventListener('click', () => A.applyFiltersAndGo({ topic: b.dataset.stanceTopic }, '#/news')));
    }
  });
})();
