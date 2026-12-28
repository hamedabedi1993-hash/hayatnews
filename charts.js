/* ==========================================================================
   نمودارها با ECharts (نسخه محلی) — تم سازمانی، فونت وزیرمتن، اعداد فارسی
   ========================================================================== */
(function () {
  'use strict';
  const FONT = 'Vazirmatn, Tahoma, sans-serif';
  const C = {
    blue: '#1b5fbd', blue2: '#4f8de0', navy: '#0b2a5b', yellow: '#f5b301',
    green: '#19a37d', red: '#de5a5a', gray: '#b7c3d3', slate: '#7b8ca3', teal: '#188fa7', purple: '#7a5cc4', orange: '#e08a2e'
  };
  const PALETTE = [C.blue, C.yellow, C.green, C.red, C.teal, C.purple, C.orange, C.blue2, C.slate, '#3b6ea5', '#9a6b3f', '#4c9a67'];
  const instances = [];
  const fa = (n) => { try { return Number(n || 0).toLocaleString('fa-IR'); } catch { return String(n); } };
  let mapGeoPromise = null;
  let mapRegistered = false;

  function fixProvinceName(s) {
    return String(s || '')
      .replace(/[\u200c-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
      .replace(/ي/g, 'ی').replace(/ك/g, 'ک')
      .replace(/\s+/g, ' ').trim();
  }
  const PROVINCE_ALIASES = { 'كهگيلويه و بوير احمد': 'کهگیلویه و بویراحمد', 'کهگیلویه و بویر احمد': 'کهگیلویه و بویراحمد', 'کهگیلویه وبویراحمد': 'کهگیلویه و بویراحمد', 'چهار محال و بختیاری': 'چهارمحال و بختیاری', 'آذربایجانغربی': 'آذربایجان غربی', 'آذربایجانشرقی': 'آذربایجان شرقی', 'سیستان وبلوچستان': 'سیستان و بلوچستان' };
  function normProv(s) { const f = fixProvinceName(s); return PROVINCE_ALIASES[f] || f; }

  function loadGeo() {
    if (!mapGeoPromise) {
      mapGeoPromise = fetch('/data/iran-provinces.geojson', { cache: 'force-cache' })
        .then(r => { if (!r.ok) throw new Error('دریافت فایل نقشه ناموفق بود'); return r.json(); })
        .then(geo => {
          for (const f of geo.features || []) { if (f.properties) f.properties.name = normProv(f.properties.name); }
          return geo;
        });
    }
    return mapGeoPromise;
  }

  function baseText() { return { fontFamily: FONT, color: '#3c4d63', fontSize: 12 }; }
  function tooltip(extra = {}) {
    return {
      trigger: 'axis', confine: true, backgroundColor: 'rgba(11,42,91,.94)', borderWidth: 0,
      textStyle: { color: '#fff', fontFamily: FONT, fontSize: 12.5 },
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(27,95,189,.06)' } },
      valueFormatter: (v) => (v === null || v === undefined ? '—' : fa(v)), ...extra
    };
  }
  function mk(el) {
    if (!el) return null;
    if (window.echarts && el.__chart) { try { el.__chart.dispose(); } catch { /* ignore */ } el.__chart = null; }
    const ins = instances.findIndex(x => x.el === el);
    if (ins >= 0) instances.splice(ins, 1);
    const chart = echarts.init(el, null, { renderer: 'canvas' });
    el.__chart = chart;
    instances.push({ el, chart });
    return chart;
  }
  function setOption(el, option) {
    const chart = mk(el); if (!chart) return null;
    chart.setOption(option, true);
    return chart;
  }
  function emptyState(el, text) { if (el) el.innerHTML = `<div class="chart-fallback">${text}</div>`; }
  /** گرادیان خطی برای رنگ‌آمیزی نمودارها (بدون وابستگی به کلاس‌های داخلی ECharts) */
  function grad(c1, c2, horizontal = false) {
    return { type: 'linear', x: 0, y: 0, x2: horizontal ? 1 : 0, y2: horizontal ? 0 : 1, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] };
  }

  /* -------------------------------- timeline -------------------------------- */
  function timeline(el, points, opts = {}) {
    if (!el) return;
    const pts = points || [];
    if (!pts.length || !pts.some(p => (p.publications || 0) + (p.allPublications || 0) > 0)) {
      if (opts.allowEmpty) { /* still draw empty axes */ } else { emptyState(el, 'داده‌ای برای نمایش در این بازه موجود نیست.'); return; }
    }
    const showAll = opts.showAll !== false;
    setOption(el, {
      textStyle: baseText(),
      color: [C.green, C.red, C.gray, C.blue],
      tooltip: tooltip({ formatter(params) {
        const p = params[0]; const d = pts[p.dataIndex];
        return `<div style="font-weight:700;margin-bottom:4px">${d.label}</div>
          <div>انتشار مرتبط: <b>${fa(p.dataIndex >= 0 ? d.publications : 0)}</b></div>
          <div>مثبت: ${fa(d.positive)} • منفی: ${fa(d.negative)} • خنثی: ${fa(d.neutral)}</div>
          ${showAll ? `<div>کل اخبار رصدشده (شامل نامرتبط): ${fa(d.allPublications)}</div>` : ''}
          <div>رسانه فعال: ${fa(d.sources)} • رویداد: ${fa(d.stories)}</div>`;
      } }),
      legend: { top: 0, icon: 'roundRect', itemWidth: 12, itemHeight: 8, itemGap: 14, textStyle: { fontFamily: FONT, fontSize: 11.5, color: '#3c4d63' } },
      grid: { left: 8, right: 12, top: 38, bottom: 6, containLabel: true },
      xAxis: { type: 'category', data: pts.map(p => p.label), axisLabel: { fontSize: 10.5, hideOverlap: true, fontFamily: FONT, color: '#5b6b82' }, axisTick: { show: false }, axisLine: { lineStyle: { color: '#dfe6f0' } } },
      yAxis: [
        { type: 'value', axisLabel: { fontSize: 10.5, formatter: (v) => fa(v), color: '#5b6b82' }, splitLine: { lineStyle: { color: '#eef2f7', type: 'dashed' } } },
        { type: 'value', show: false }
      ],
      series: [
        { name: 'مثبت', type: 'bar', stack: 'stance', barMaxWidth: 26, emphasis: { focus: 'series' }, data: pts.map(p => p.positive), itemStyle: { color: grad('#3ecaa4', '#149474'), borderRadius: [0, 0, 0, 0] } },
        { name: 'منفی', type: 'bar', stack: 'stance', barMaxWidth: 26, emphasis: { focus: 'series' }, data: pts.map(p => p.negative), itemStyle: { color: grad('#f4a3a3', '#d55252') } },
        { name: 'خنثی', type: 'bar', stack: 'stance', barMaxWidth: 26, emphasis: { focus: 'series' }, data: pts.map(p => p.neutral), itemStyle: { color: grad('#d6dfeb', '#b3c1d4'), borderRadius: [5, 5, 0, 0] } },
        {
          name: 'روند کل انتشار مرتبط', type: 'line', smooth: 0.35, symbol: 'circle', symbolSize: 7, data: pts.map(p => p.publications),
          lineStyle: { width: 2.6, color: C.blue, shadowColor: 'rgba(27,95,189,.35)', shadowBlur: 8, shadowOffsetY: 4 },
          itemStyle: { color: '#fff', borderColor: C.blue, borderWidth: 2.5 },
          areaStyle: { color: grad('rgba(27,95,189,.16)', 'rgba(27,95,189,0)') }, z: 5
        }
      ]
    });
  }

  /* ------------------------------- stance donut ------------------------------ */
  function donut(el, parts, opts = {}) {
    if (!el) return;
    const items = [
      { name: 'مثبت', value: Number(parts.positive || 0), itemStyle: { color: grad('#3ecaa4', '#0e8a68') } },
      { name: 'منفی', value: Number(parts.negative || 0), itemStyle: { color: grad('#f6a0a0', '#cc3d3d') } },
      { name: 'خنثی', value: Number(parts.neutral || 0), itemStyle: { color: grad('#dbe3ee', '#a9b8cb') } }
    ];
    const total = items.reduce((s, x) => s + x.value, 0);
    if (!total) { emptyState(el, 'در بازه و فیلترهای فعلی خبر مرتبطی برای تحلیل رویکرد وجود ندارد.'); return; }
    setOption(el, {
      textStyle: baseText(),
      tooltip: { trigger: 'item', confine: true, backgroundColor: 'rgba(11,42,91,.94)', borderWidth: 0, textStyle: { color: '#fff', fontFamily: FONT, fontSize: 12.5 }, formatter: (p) => `${p.name}: <b>${fa(p.value)}</b> انتشار (${fa(Math.round(p.percent))}٪)` },
      legend: { bottom: 0, icon: 'circle', itemWidth: 9, itemHeight: 9, itemGap: 16, textStyle: { fontFamily: FONT, fontSize: 12, color: '#3c4d63' } },
      title: opts.hideCenter ? undefined : {
        text: fa(total), subtext: opts.centerLabel || 'کل انتشار مرتبط', left: 'center', top: '35%',
        textStyle: { fontFamily: FONT, fontSize: 24, fontWeight: 800, color: C.navy }, subtextStyle: { fontFamily: FONT, fontSize: 11, color: '#6b7c93' }, itemGap: 2
      },
      series: [{
        type: 'pie', radius: opts.thin ? ['62%', '82%'] : ['56%', '78%'], center: ['50%', '44%'], avoidLabelOverlap: true, padAngle: 3,
        itemStyle: { borderRadius: 9, borderColor: '#fff', borderWidth: 3, shadowBlur: 10, shadowColor: 'rgba(16,42,84,.14)' },
        label: { show: false }, labelLine: { show: false },
        emphasis: { scale: true, scaleSize: 7, itemStyle: { shadowBlur: 18, shadowColor: 'rgba(16,42,84,.28)' } },
        data: items
      }]
    });
  }

  /* --------------------------- horizontal bar (ranking) --------------------------- */
  function hbar(el, rows, opts = {}) {
    if (!el) return;
    const list = (rows || []).slice().filter(r => r.value !== undefined);
    if (!list.length || !list.some(r => Number(r.value) > 0)) { emptyState(el, opts.emptyText || 'داده‌ای برای نمایش وجود ندارد.'); return; }
    const ordered = list.slice().reverse();
    setOption(el, {
      textStyle: baseText(),
      tooltip: tooltip({ trigger: 'axis', axisPointer: { type: 'shadow' }, formatter(params) { const p = params[0]; const r = ordered[p.dataIndex]; return `<div style="font-weight:700;margin-bottom:3px">${r.name}</div><div>${opts.label || 'مقدار'}: <b>${fa(r.value)}</b></div>${r.sub ? `<div style="font-size:11.5px;opacity:.85">${r.sub}</div>` : ''}`; } }),
      grid: { left: 8, right: opts.right || 40, top: 8, bottom: 4, containLabel: true },
      xAxis: { type: 'value', axisLabel: { fontSize: 10.5, formatter: (v) => fa(v), color: '#5b6b82' }, splitLine: { lineStyle: { color: '#eef2f7', type: 'dashed' } } },
      yAxis: { type: 'category', data: ordered.map(r => r.name), axisLabel: { fontFamily: FONT, fontSize: 11.5, color: '#33455d', width: opts.labelWidth || 110, overflow: 'truncate' }, axisTick: { show: false }, axisLine: { show: false } },
      series: [{
        type: 'bar', barMaxWidth: opts.barWidth || 18,
        showBackground: true, backgroundStyle: { color: '#f0f4fa', borderRadius: 6 },
        emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(27,95,189,.35)' } },
        data: ordered.map((r, i) => ({ value: r.value, itemStyle: { color: (r.color || (opts.colors ? opts.colors[i % opts.colors.length] : grad('#5c97e6', '#1b5fbd', true))), borderRadius: [0, 7, 7, 0] } })),
        label: { show: true, position: 'right', distance: 6, fontFamily: FONT, fontSize: 11.5, color: '#0b2a5b', fontWeight: 700, formatter: (p) => fa(p.value) }
      }]
    });
  }

  /* ------------------------------- stacked bar row ------------------------------- */
  function stackBarHtml(p, n, u) {
    const t = (p || 0) + (n || 0) + (u || 0) || 1;
    return `<div class="stack-bar" title="مثبت ${fa(p)} • منفی ${fa(n)} • خنثی ${fa(u)}"><i class="p" style="width:${(p || 0) / t * 100}%"></i><i class="n" style="width:${(n || 0) / t * 100}%"></i><i class="u" style="width:${(u || 0) / t * 100}%"></i></div>`;
  }

  /* --------------------------------- grouped bar -------------------------------- */
  function groupedBar(el, categories, series, opts = {}) {
    if (!el) return;
    if (!categories || !categories.length) { emptyState(el, opts.emptyText || 'داده‌ای برای نمایش وجود ندارد.'); return; }
    setOption(el, {
      textStyle: baseText(),
      color: opts.colors || [C.blue, '#cfd9e7'],
      tooltip: tooltip(),
      legend: { top: 0, textStyle: { fontFamily: FONT, fontSize: 11.5 } },
      grid: { left: 8, right: 12, top: 34, bottom: 6, containLabel: true },
      xAxis: { type: 'category', data: categories, axisLabel: { fontFamily: FONT, fontSize: 10.5, interval: 0, rotate: opts.rotate || 0, hideOverlap: true }, axisTick: { show: false }, axisLine: { lineStyle: { color: '#dfe6f0' } } },
      yAxis: { type: 'value', axisLabel: { fontSize: 10.5, formatter: (v) => fa(v) }, splitLine: { lineStyle: { color: '#eef2f7' } } },
      series: (series || []).map(s => ({ name: s.name, type: 'bar', barMaxWidth: 24, data: s.data, emphasis: { focus: 'series' }, itemStyle: { borderRadius: [5, 5, 0, 0] } }))
    });
  }

  /* ----------------------------------- map ----------------------------------- */
  async function iranMap(el, provinces, opts = {}) {
    if (!el) return;
    try {
      const geo = await loadGeo();
      if (!mapRegistered) { echarts.registerMap('iran', geo); mapRegistered = true; }
      const data = (provinces || []).map(p => ({ name: normProv(p.province), value: Number(p.publications || 0), raw: p }));
      const max = Math.max(1, ...data.map(d => d.value));
      setOption(el, {
        textStyle: baseText(),
        tooltip: {
          trigger: 'item', confine: true, backgroundColor: 'rgba(11,42,91,.94)', borderWidth: 0, textStyle: { color: '#fff', fontFamily: FONT, fontSize: 12.5 },
          formatter: (p) => {
            if (!p.data) return `${p.name}<br/>خبری در بازه فیلتر ثبت نشده است.`;
            const r = p.data.raw;
            return `<div style="font-weight:700;margin-bottom:3px">${r.province}</div><div>انتشار مرتبط: <b>${fa(r.publications)}</b></div><div>رویداد: ${fa(r.stories)} • رسانه: ${fa(r.sources)}</div><div>مثبت ${fa(r.sentiment.positive)} • منفی ${fa(r.sentiment.negative)} • خنثی ${fa(r.sentiment.neutral)}</div><div style="font-size:11px;opacity:.8">برای مشاهده جزئیات کلیک کنید</div>`;
          }
        },
        visualMap: {
          min: 0, max, left: 10, bottom: 10, text: ['بیشتر', 'کمتر'], calculable: false, itemWidth: 12, itemHeight: 118,
          textStyle: { fontFamily: FONT, fontSize: 11, color: '#3c4d63' },
          inRange: { color: ['#e9f1fb', '#c7dbf5', '#96bbe9', '#5a95df', '#2d70c8', '#174f9f', '#0b2a5b'] }
        },
        series: [{
          name: 'انتشار خبری', type: 'map', map: 'iran', roam: true, scaleLimit: { min: 0.9, max: 5 }, zoom: 1.06,
          layoutCenter: ['50%', '50%'], layoutSize: '105%',
          label: { show: false },
          itemStyle: { areaColor: '#edf2f8', borderColor: '#ffffff', borderWidth: 1, shadowColor: 'rgba(11,42,91,.16)', shadowBlur: 8, shadowOffsetY: 2 },
          emphasis: { label: { show: true, fontFamily: FONT, fontSize: 11, color: '#0b2a5b', fontWeight: 700 }, itemStyle: { areaColor: C.yellow, borderColor: '#fff', borderWidth: 1.4, shadowBlur: 14, shadowColor: 'rgba(11,42,91,.35)' } },
          select: { disabled: true },
          data
        }]
      });
      const chart = el.__chart;
      if (chart && chart.off) {
        chart.off('click');
        chart.on('click', (p) => { if (p.data && p.data.raw && opts.onClick) opts.onClick(p.data.raw); });
      }
    } catch (e) {
      emptyState(el, 'نمایش نقشه با خطا مواجه شد.');
      console.warn(e);
    }
  }

  /* ---------------------------------- network --------------------------------- */
  function network(el, nodes, links) {
    if (!el) return;
    if (!nodes || !nodes.length || !links || !links.length) { emptyState(el, 'در بازه و فیلترهای فعلی، رویداد چندرسانه‌ای (انتشار مشترک بین دو رسانه یا بیشتر) شناسایی نشد.'); return; }
    const maxW = Math.max(...links.map(l => l.weight), 1);
    const names = nodes.map(n => n.name);
    setOption(el, {
      textStyle: baseText(),
      color: PALETTE,
      tooltip: {
        confine: true, backgroundColor: 'rgba(11,42,91,.94)', borderWidth: 0, textStyle: { color: '#fff', fontFamily: FONT, fontSize: 12.5 },
        formatter: (p) => {
          if (p.dataType === 'edge') return `<b>${p.data.source}</b> ← <b>${p.data.target}</b><br/>تعداد رویداد مشترک: ${fa(p.data.value)}`;
          return `${p.name}<br/>مجموع پیوندها: ${fa(p.data.value)}`;
        }
      },
      series: [{
        type: 'graph', layout: 'force', roam: true, draggable: true, zoom: 1,
        force: { repulsion: 320, edgeLength: [90, 190], gravity: 0.08, friction: 0.2 },
        edgeSymbol: ['none', 'arrow'], edgeSymbolSize: [0, 8],
        label: { show: true, position: 'bottom', fontFamily: FONT, fontSize: 11, color: '#0b2a5b', formatter: (p) => p.name },
        edgeLabel: { show: false },
        lineStyle: { color: 'source', curveness: 0.12, opacity: 0.55, width: 1.2 },
        emphasis: { focus: 'adjacency', lineStyle: { width: 3, opacity: 0.9 } },
        data: nodes.map((n, i) => ({ name: n.name, value: n.totalWeight || 1, symbolSize: 16 + Math.min(26, (n.totalWeight || 1) * 3.2), itemStyle: { color: PALETTE[i % PALETTE.length], borderColor: '#fff', borderWidth: 2, shadowBlur: 10, shadowColor: 'rgba(11,42,91,.25)' } })),
        links: links.map(l => ({ source: l.from, target: l.to, value: l.weight, lineStyle: { width: 1 + (l.weight / maxW) * 4.5 } }))
      }]
    });
  }

  /* --------------------------------- scatter? -------------------------------- */
  window.Charts = {
    C, PALETTE, FONT, fa, normProv, timeline, donut, hbar, groupedBar, iranMap, network, stackBarHtml, emptyState,
    disposeAll() { for (const { el, chart } of instances) { try { chart.dispose(); } catch { /* ignore */ } if (el) el.__chart = null; } instances.length = 0; },
    resizeAll() { for (const { chart } of instances) { try { chart.resize(); } catch { /* ignore */ } } }
  };
})();
