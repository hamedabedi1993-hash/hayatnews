/* ==========================================================================
   صفحات تحلیل: اخبار مشترک، خط زمانی، ابر واژگان، نقشه، موضوعات، شبکه،
   فرصت‌ها و تهدیدها، مقایسه دو دوره
   ========================================================================== */
(function () {
  'use strict';
  const A = window.App; const C = window.Charts;
  const { esc, fa, faDec, faDate, badge, empty, errorBlock, articleItem } = A;

  const rangeSub = (d) => d && d.range ? `بازه: ${esc(d.range.fromLabel)} تا ${esc(d.range.toLabel)}` : (d && d.currentRange ? `بازه فعلی: ${esc(d.currentRange.fromLabel)} تا ${esc(d.currentRange.toLabel)} | دوره قبل: ${esc(d.previousRange.fromLabel)} تا ${esc(d.previousRange.toLabel)}` : '');
  A.rangeSub = rangeSub;

  function clusterIdFromKey(key) { return key && /^c\d+$/.test(key) ? key.slice(1) : ''; }

  /** کارت یک رویداد/خوشه خبری */
  A.clusterCard = function (c, opts = {}) {
    const members = (c.articles || []).filter(a => (a.id !== (c.origin_article && c.origin_article.id)) || (c.articles || []).length === 1);
    const cid = c.cluster_id || clusterIdFromKey(c.key);
    return `<div class="story-card ${c.needs_review ? 'review' : ''}">
      <div class="story-head">
        <div style="flex:1;min-width:0">
          <div class="story-title">${esc(c.title)}</div>
          ${c.lead ? `<div class="story-lead">${esc(c.lead)}</div>` : ''}
        </div>
        <div class="badges" style="flex:0 0 auto">
          ${badge(`${fa(c.source_count)} رسانه`, 'b-blue')}${badge(`${fa(c.article_count)} انتشار`, 'b-navy')}${c.needs_review ? badge('نیازمند بازبینی', 'b-amber') : ''}${opts.showSentiment !== false ? A.sentimentBadge(c.dominant_sentiment, c.sentiment_label) : ''}
        </div>
      </div>
      <div class="story-meta">
        ${A.topicBadge(c.main_topic, c.topic_label)}${c.province ? `<span class="chip">📍 ${esc(c.province)}</span>` : ''}
        <span>🕒 اولین انتشار: ${esc(c.first_label || faDate(c.first_published_at))}</span>
        <span>آخرین انتشار: ${esc(c.last_label || faDate(c.last_published_at))}</span>
      </div>
      <div class="story-note">${esc(c.origin_note || '')}${c.status_note && c.needs_review ? ` <span class="tag-high">(${esc(c.status_note)})</span>` : ''}</div>
      ${(c.articles || []).length > 1 ? `<div class="member-list">
        ${c.articles.map(a => `<div class="member">
          <span class="m-src">${esc(a.source_name)}</span>
          <span class="m-title"><button type="button" data-open="${a.id}">${esc(a.title)}</button> ${A.statusBadge(a.news_status, a.news_status_label)} ${A.sentimentBadge(a.sentiment, a.sentiment_label)}</span>
          <span class="m-time">${esc(a.published_label || A.faDate(a.published_at))}</span>
        </div>`).join('')}
      </div>` : (c.origin_article ? `<div class="member-list"><div class="member"><span class="m-src">${esc(c.origin_article.source_name)}</span><span class="m-title"><button type="button" data-open="${c.origin_article.id}">${esc(c.origin_article.title)}</button></span><span class="m-time">${esc(c.origin_article.published_label || '')}</span></div></div>` : '')}
      <div class="toolbar" style="margin-top:8px">
        ${cid ? `<button class="btn btn-outline btn-xs" type="button" data-cluster-news="${cid}">نمایش اخبار این رویداد (${fa(c.article_count)})</button>` : ''}
        ${cid && c.needs_review ? `<button class="btn btn-ghost btn-xs" type="button" data-cluster-news="${cid}" title="در فهرست اخبار، هر خبر را می‌توانید باز یا طبقه‌بندی‌اش را اصلاح کنید">بازبینی دستی اخبار رویداد ←</button>` : ''}
      </div>
    </div>`;
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cluster-news]');
    if (b) { A.applyFiltersAndGo({ cluster: b.dataset.clusterNews }, '#/news'); }
  });

  /* =============================== اخبار مشترک =============================== */
  const clUx = { multi: false, review: false };
  A.registerPage('clusters', {
    title: 'اخبار مشترک و رویدادها',
    crumb: 'خوشه‌بندی اخبار هم‌رویداد با حفظ نسخه مستقل هر رسانه',
    async render(view) {
      const d = await A.api('/clusters?' + A.qs({ multi: clUx.multi ? '1' : '', review: clUx.review ? '1' : '', limit: 40, page: '' }));
      view.innerHTML = `
        <div class="page-head">
          <div><h2>اخبار مشترک و رویدادهای رسانه‌ای</h2><div class="sub">${rangeSub(d)} • ${fa(d.total)} رویداد شناسایی‌شده که ${fa(d.multi)} رویداد چندرسانه‌ای است</div></div>
          <div class="page-actions">
            <label class="check"><input type="checkbox" id="clMulti" ${clUx.multi ? 'checked' : ''}> فقط رویدادهای چندرسانه‌ای</label>
            <label class="check"><input type="checkbox" id="clReview" ${clUx.review ? 'checked' : ''}> فقط نیازمند بازبینی (${fa(d.review)})</label>
          </div>
        </div>
        <div class="grid g-4 mb">
          <div class="card kpi accent"><div class="k-label">کل رویدادهای شناسایی‌شده</div><div class="k-value">${fa(d.total)}</div><div class="k-sub">خوشه‌های خبری در بازه فیلتر</div></div>
          <div class="card kpi accent"><div class="k-label">رویدادهای چندرسانه‌ای</div><div class="k-value">${fa(d.multi)}</div><div class="k-sub">پوشش‌داده‌شده توسط ۲ رسانه یا بیشتر</div></div>
          <div class="card kpi ${d.review ? 'accent-amber' : ''}"><div class="k-label">نیازمند بازبینی دستی</div><div class="k-value">${fa(d.review)}</div><div class="k-sub">شباهت مرزی، ترتیب انتشار نامطمئن یا منبع اولیه تأییدنشده</div></div>
          <div class="card kpi"><div class="k-label">میانگین پوشش هر رویداد</div><div class="k-value">${faDec(d.total ? (d.clusters.reduce((s, c) => s + c.article_count, 0) / d.total) : 0, 2)}</div><div class="k-sub">نسخه به ازای هر رویداد (در فهرست نمایش‌داده‌شده)</div></div>
        </div>
        <div id="clusterList">${(d.clusters || []).length ? d.clusters.map(c => A.clusterCard(c)).join('') : `<div class="card"><div class="card-body">${empty(clUx.multi || clUx.review ? 'رویدادی با این شرط در بازه و فیلترهای فعلی وجود ندارد.' : 'خبر مرتبطی در این بازه یافت نشد.', '🔗')}</div></div>`}</div>
        ${(d.clusters || []).length >= 40 ? `<div class="note mt">فهرست به ۴۰ رویداد نخست (بر اساس گستره رسانه‌ای) محدود شده است؛ برای دیدن رویدادهای بیشتر بازه زمانی یا فیلترها را محدودتر کنید.</div>` : ''}
        <div class="note mt"><b>راهنمای روش خوشه‌بندی:</b> ${esc(d.note || '')} <br>معیارها: شباهت عنوان، خلاصه و متن، اشتراک ارقام کلیدی (مانند «۳۰۰ مگاوات» یا «۳۰۰ میلیون تومان»)، استان، نقل‌قول‌ها و فاصله زمانی (حداکثر ۱۰ روز). اگر دو خبر ارقام کلیدی متفاوت و بدون اشتراک داشته باشند، علی‌رغم شباهت متنی ادغام نمی‌شوند. موارد دارای شباهت مرزی به‌جای ادغام خودکار، برای بازبینی دستی علامت می‌خورند.</div>
      `;
      const m = view.querySelector('#clMulti'); const r = view.querySelector('#clReview');
      if (m) m.addEventListener('change', () => { clUx.multi = m.checked; A.refresh({ keepScroll: true }); });
      if (r) r.addEventListener('change', () => { clUx.review = r.checked; A.refresh({ keepScroll: true }); });
    }
  });

  /* ================================= خط زمانی ================================= */
  const tlUx = { granularity: 'day' };
  A.registerPage('timeline', {
    title: 'خط زمانی پوشش خبری',
    crumb: 'روند انتشار اخبار مرتبط و ترکیب رویکرد در طول زمان',
    async render(view) {
      const d = await A.api('/timeline?' + A.qs({ granularity: tlUx.granularity }));
      const pts = d.points || [];
      const top = (d.topDays || []).filter(p => p.publications > 0);
      view.innerHTML = `
        <div class="page-head">
          <div><h2>خط زمانی پوشش خبری</h2><div class="sub">${rangeSub(d)} • دانه‌بندی: ${tlUx.granularity === 'week' ? 'هفتگی' : 'روزانه'}</div></div>
          <div class="page-actions">
            <div class="fb-presets" role="group" aria-label="دانه‌بندی زمانی">
              <button type="button" class="chip-btn ${tlUx.granularity === 'day' ? 'active' : ''}" data-gran="day">روزانه</button>
              <button type="button" class="chip-btn ${tlUx.granularity === 'week' ? 'active' : ''}" data-gran="week">هفتگی</button>
            </div>
          </div>
        </div>
        <div class="card"><div class="card-head"><h3>📈 روند انتشارهای مرتبط و ترکیب رویکرد</h3><span class="hint">میله‌های انباشته: مثبت/منفی/خنثی — خط آبی: کل انتشار مرتبط در هر ${tlUx.granularity === 'week' ? 'هفته' : 'روز'}</span></div>
          <div class="card-body"><div class="chart lg" id="tlChart"></div></div>
        </div>
        ${top.length ? `<div class="section-title">روزهای اوج خبری</div>
        <div class="grid g-3">
          ${top.slice(0, 3).map((p, i) => `<div class="card"><div class="card-body">
            <div class="badges" style="margin-bottom:6px">${badge(`اوج ${fa(i + 1)}`, i === 0 ? 'b-amber' : 'b-blue')}<span class="chip">${esc(p.label || p.key)}</span></div>
            <div style="font-size:20px;font-weight:900;color:var(--navy)">${fa(p.publications)} <span class="small muted" style="font-weight:400">انتشار مرتبط</span></div>
            <div class="small muted" style="margin:3px 0 6px">مثبت ${fa(p.positive)} • منفی ${fa(p.negative)} • خنثی ${fa(p.neutral)} ${p.topProvince ? `• استان شاخص: ${esc(p.topProvince)}` : ''}</div>
            ${(p.topStories || []).length ? `<ul class="list small">${p.topStories.map(s => `<li style="padding:4px 0">${A.sentimentBadge(s.dominant_sentiment, '')} ${esc(s.title)} <span class="muted">(${fa(s.source_count)} رسانه)</span></li>`).join('')}</ul>` : '<div class="small muted">رویداد شاخصی برای این روز ثبت نشده است.</div>'}
          </div></div>`).join('')}
        </div>` : ''}
        <div class="card mt"><div class="card-head"><h3>📋 جدول داده‌های خط زمانی</h3><span class="hint">${fa(pts.length)} ${tlUx.granularity === 'week' ? 'هفته' : 'روز'}</span></div>
          <div class="card-body flush"><div class="table-wrap"><table class="tbl data-table-compact">
            <thead><tr><th>${tlUx.granularity === 'week' ? 'هفته' : 'روز (شمسی)'}</th><th>انتشار مرتبط</th><th>مثبت</th><th>منفی</th><th>خنثی</th>${tlUx.granularity === 'week' ? '' : '<th>کل اخبار رصدشده</th><th>رسانه فعال</th><th>رویداد</th><th>استان شاخص</th>'}</tr></thead>
            <tbody>${pts.slice().reverse().map(p => `<tr><td><b>${esc(p.label || p.key)}</b></td><td>${fa(p.publications || 0)}</td><td>${fa(p.positive || 0)}</td><td>${fa(p.negative || 0)}</td><td>${fa(p.neutral || 0)}</td>${tlUx.granularity === 'week' ? '' : `<td>${fa(p.allPublications || 0)}</td><td>${fa(p.sources || 0)}</td><td>${fa(p.stories || 0)}</td><td>${esc(p.topProvince || '—')}</td>`}</tr>`).join('')}</tbody>
          </table></div></div>
        </div>
        <div class="note mt">تاریخ‌ها بر اساس تقویم شمسی و منطقه زمانی تهران نمایش داده می‌شوند. «انتشار مرتبط» فقط اخبار غیرنامرتبط را شامل می‌شود؛ «کل اخبار رصدشده» شامل اخبار نامرتبط نیز هست.</div>
      `;
      const box = view.querySelector('#tlChart');
      if (tlUx.granularity === 'week') {
        // برای نمایش هفتگی، نقاط فاقد برخی فیلدها هستند؛ نمودار ساده‌تر می‌سازیم
        const chart = window.echarts.init(box);
        box.__chart = chart;
        A.trackChart(() => chart.dispose());
        const total = pts.reduce((s, p) => s + (p.publications || 0), 0);
        if (!pts.length || !total) { box.innerHTML = '<div class="chart-fallback">داده‌ای برای نمایش نیست.</div>'; }
        else chart.setOption({
          textStyle: { fontFamily: C.FONT, color: '#3c4d63', fontSize: 12 },
          tooltip: { trigger: 'axis', confine: true, backgroundColor: 'rgba(11,42,91,.94)', borderWidth: 0, textStyle: { color: '#fff', fontFamily: C.FONT }, valueFormatter: (v) => fa(v) },
          legend: { top: 0, textStyle: { fontFamily: C.FONT, fontSize: 11.5 } },
          grid: { left: 8, right: 12, top: 34, bottom: 6, containLabel: true },
          xAxis: { type: 'category', data: pts.map(p => p.label || p.key), axisLabel: { fontFamily: C.FONT, fontSize: 10.5, hideOverlap: true }, axisTick: { show: false } },
          yAxis: { type: 'value', axisLabel: { formatter: (v) => fa(v) }, splitLine: { lineStyle: { color: '#eef2f7' } } },
          series: [
            { name: 'مثبت', type: 'bar', stack: 's', data: pts.map(p => p.positive || 0), itemStyle: { color: '#19a37d' }, barMaxWidth: 30 },
            { name: 'منفی', type: 'bar', stack: 's', data: pts.map(p => p.negative || 0), itemStyle: { color: '#de5a5a' } },
            { name: 'خنثی', type: 'bar', stack: 's', data: pts.map(p => p.neutral || 0), itemStyle: { color: '#b7c3d3', borderRadius: [4, 4, 0, 0] } },
            { name: 'کل انتشار مرتبط', type: 'line', smooth: true, symbolSize: 6, data: pts.map(p => p.publications || 0), lineStyle: { color: '#1b5fbd', width: 2.5 }, itemStyle: { color: '#1b5fbd' } }
          ]
        });
        A.trackChart(() => { try { chart.dispose(); } catch { /* ignore */ } });
      } else {
        C.timeline(box, pts);
      }
      view.querySelectorAll('[data-gran]').forEach(b => b.addEventListener('click', () => { tlUx.granularity = b.dataset.gran; A.refresh({ keepScroll: true }); }));
    }
  });

  /* ================================= ابر واژگان ================================ */
  A.registerPage('wordcloud', {
    title: 'ابر واژگان',
    crumb: 'واژه‌های پربسامد در اخبار مرتبط اشتغال و توانمندسازی',
    async render(view) {
      const d = await A.api('/wordcloud?' + A.qs({ limit: 130 }));
      const words = d.words || [];
      const max = words.length ? words[0].count : 1;
      const top = words.slice(0, 45);
      const sumAll = words.reduce((s, w) => s + w.count, 0) || 1;
      const top5Share = Math.round(words.slice(0, 5).reduce((s, w) => s + w.count, 0) / sumAll * 100);
      view.innerHTML = `
        <div class="page-head">
          <div><h2>ابر واژگان پوشش خبری</h2><div class="sub">${rangeSub(d)} • ${fa(d.totalArticles || 0)} انتشار مرتبط • ${fa(words.length)} واژه کلیدی استخراج‌شده</div></div>
          <div class="page-actions">
            ${words.length ? badge(`پرتکرارترین واژه: ${words[0].word} (${fa(words[0].count)} خبر)`, 'b-blue') : ''}
            ${words.length ? badge(`۱۰ واژه نخست: ${fa(words.slice(0, 10).reduce((s, w) => s + w.count, 0))} بار`, 'b-gray') : ''}
          </div>
        </div>
        <div class="card cloud-card"><div class="card-head"><h3>☁️ ابر واژگان اخبار مرتبط</h3><span class="hint">اندازه واژه‌ها متناسب با تعداد اخبار دارای آن واژه است • چیدمان دایره‌ای از واژه‌های بزرگ به کوچک</span></div>
          <div class="card-body">
            ${words.length ? `<div class="cloud-layout">
              <aside class="cloud-side cloud-side-r">
                <div class="cs-head">🔥 پرتکرارترین واژه‌ها</div>
                <div class="cs-bars">
                  ${words.slice(0, 8).map(w => `<button type="button" class="cs-bar" data-cloud-word="${esc(w.word)}" title="جست‌وجوی اخبار «${esc(w.word)}»">
                    <span class="cs-word">${esc(w.word)}</span>
                    <span class="cs-track"><i style="width:${Math.max(6, Math.round(w.count / max * 100))}%"></i></span>
                    <span class="cs-count">${fa(w.count)}</span>
                  </button>`).join('')}
                </div>
                <div class="cs-foot">عدد مقابل هر واژه = تعداد اخبار دارای آن واژه</div>
              </aside>
              <div class="cloud-stage">${A.cloudDiscHtml(words, { limit: 130, variant: 'full' })}</div>
              <aside class="cloud-side cloud-side-l">
                <div class="cs-head">📌 نگاه سریع</div>
                <div class="cs-stats">
                  <div><b>${fa(d.totalArticles || 0)}</b><span>انتشار مرتبط در بازه</span></div>
                  <div><b>${fa(words.length)}</b><span>واژه کلیدی استخراج‌شده</span></div>
                  <div><b>${faDec(top5Share, 0)}٪</b><span>سهم ۵ واژه نخست از کل تکرارها</span></div>
                  <div><b>${esc(words[0].word)}</b><span>پرتکرارترین واژه (${fa(words[0].count)} خبر)</span></div>
                </div>
                <div class="cs-foot">ابر واژگان در چند سطح اندازه رسم شده است؛ واژه‌های بزرگ‌تر در اخبار بیشتری تکرار شده‌اند.</div>
              </aside>
            </div>` : `<div class="cloud-stage">${empty('در بازه و فیلترهای فعلی خبر مرتبطی وجود ندارد.', '☁️')}</div>`}
            ${words.length ? `<div class="cloud-legend">
              <span class="cl-scale"><i style="width:8px;height:8px"></i><i style="width:13px;height:13px"></i><i style="width:19px;height:19px"></i> اندازه واژه = تعداد اخبار دارای آن واژه</span>
              <span>🖱️ با کلیک روی هر واژه، اخبار مرتبط با آن جست‌وجو می‌شود</span>
              <span>واژه‌های عمومی و توقف‌واژه‌ها حذف شده‌اند</span>
            </div>` : ''}
          </div>
        </div>
        <div class="grid g-3-2 mt">
          <div class="card"><div class="card-head"><h3>📊 پربسامدترین واژه‌ها</h3><span class="hint">تعداد اخبار دارای واژه / تعداد رویدادهای دارای واژه</span></div>
            <div class="card-body flush"><div class="table-wrap"><table class="tbl data-table-compact">
              <thead><tr><th>#</th><th>واژه</th><th style="min-width:160px">تعداد اخبار</th><th>رویدادها</th><th>سهم از اخبار</th><th></th></tr></thead>
              <tbody>${top.map((w, i) => `<tr>
                <td><span class="rank ${i < 3 ? 'r' + (i + 1) : ''}">${fa(i + 1)}</span></td>
                <td><b>${esc(w.word)}</b></td>
                <td><div class="bar-row"><div class="bar"><i style="width:${Math.round(w.count / max * 100)}%"></i></div><span class="v">${fa(w.count)}</span></div></td>
                <td>${fa(w.stories || 0)}</td>
                <td>${faDec(d.totalArticles ? (w.count / d.totalArticles * 100) : 0, 1)}٪</td>
                <td><button class="btn btn-ghost btn-xs" type="button" data-cloud-word="${esc(w.word)}">اخبار واژه ←</button></td>
              </tr>`).join('') || `<tr><td colspan="6">${empty('واژه‌ای برای نمایش نیست.', '☁️')}</td></tr>`}</tbody>
            </table></div></div>
          </div>
          <div class="card"><div class="card-head"><h3>💡 نمونه رویدادهای مرتبط با واژه‌های پرتکرار</h3></div>
            <div class="card-body">${(d.examples || []).length ? (d.examples || []).map(c => `<div class="opp-item" style="border-inline-start-color:var(--blue)"><div class="t">${esc(c.title)}</div><div class="s">${esc(c.topic_label || '')} • ${fa(c.source_count)} رسانه${clusterIdFromKey(c.key) ? ` • <button class="btn btn-ghost btn-xs" type="button" data-cluster-news="${clusterIdFromKey(c.key)}">اخبار رویداد</button>` : ''}</div></div>`).join('') : empty('نمونه‌ای موجود نیست.', '💡')}</div>
          </div>
        </div>
        <div class="note mt">واژه‌ها از عنوان، خلاصه و متن کامل اخبار مرتبط (پس از حذف توقف‌واژه‌ها و ریشه‌یابی ساده) استخراج شده‌اند. ${esc(d.note || '')}</div>
      `;
      A.layoutCloudDiscs(view);
      A.bindCloud(view);
    }
  });

  /* =================================== نقشه ================================== */
  A.registerPage('map', {
    title: 'نقشه ایران',
    crumb: 'تحلیل جغرافیایی پوشش خبری اشتغال به تفکیک استان و شهرستان',
    async render(view) {
      const d = await A.api('/map?' + A.qs());
      const provs = d.provinces || [];
      const maxP = provs.length ? provs[0].publications : 1;
      const national = d.nationalCount || 0;
      view.innerHTML = `
        <div class="page-head">
          <div><h2>تحلیل جغرافیایی پوشش خبری</h2><div class="sub">${rangeSub(d)} • ${fa(provs.length)} استان دارای خبر • ${fa(national)} خبر در سطح ملی/بدون انتساب استانی • کل انتشار مرتبط: ${fa(d.totalRelevant || 0)}</div></div>
        </div>
        <div class="map-layout">
          <div class="card map-box"><div class="card-head"><h3>🗺️ نقشه پراکندگی انتشار خبری در استان‌ها</h3><span class="hint">رنگ تیره‌تر = انتشار بیشتر • برای بزرگ‌نمایی اسکرول/درو‌کشیدن</span></div>
            <div class="card-body"><div class="chart" id="iranMap"></div></div>
          </div>
          <div class="card"><div class="card-head"><h3>📍 رتبه استان‌ها</h3><span class="hint">${fa(provs.length)} استان</span></div>
            <div class="card-body prov-list" style="padding-top:8px">
              <div class="pill-stat" style="margin-bottom:8px">🌐 ملی / بدون انتساب استانی <b>${fa(national)}</b> <span class="small muted">انتشار</span></div>
              ${provs.length ? provs.map((p, i) => `<div style="padding:7px 0;border-bottom:1px solid var(--border-soft)">
                <div style="display:flex;justify-content:space-between;gap:6px;align-items:center">
                  <span><span class="rank" style="width:20px;height:20px;font-size:10.5px;${i < 3 ? 'background:var(--yellow);color:#2a1f00' : ''}">${fa(i + 1)}</span> <b style="font-size:13px">${esc(p.province)}</b></span>
                  <button class="btn btn-ghost btn-xs" type="button" data-prov-news="${esc(p.province)}">اخبار استان ←</button>
                </div>
                <div class="bar-row" style="margin-top:4px"><div class="bar"><i style="width:${Math.round(p.publications / maxP * 100)}%"></i></div><span class="v">${fa(p.publications)}</span></div>
                <div class="small muted" style="margin-top:2px">${fa(p.stories)} رویداد • ${fa(p.sources)} رسانه • ${C.stackBarHtml(p.sentiment.positive, p.sentiment.negative, p.sentiment.neutral)} <span class="small">مثبت ${fa(p.sentiment.positive)} / منفی ${fa(p.sentiment.negative)} / خنثی ${fa(p.sentiment.neutral)}</span></div>
              </div>`).join('') : empty('در بازه و فیلترهای فعلی خبر قابل انتساب به استانی شناسایی نشد.', '🗺️')}
            </div>
          </div>
        </div>
        <div class="grid g-2 mt">
          <div class="card"><div class="card-head"><h3>🏙️ شهرستان‌های دارای بیشترین پوشش</h3></div><div class="card-body">${(d.topCounties || []).length ? (d.topCounties || []).map(c => `<span class="chip" style="margin:0 0 6px 6px;font-size:12.5px;padding:3px 10px">${esc(c.name)} <b>(${fa(c.count)})</b></span>`).join('') : empty('نام شهرستانی در اخبار این بازه استخراج نشد.', '🏙️')}</div></div>
          <div class="card"><div class="card-head"><h3>📋 جدول استانی</h3></div><div class="card-body flush"><div class="table-wrap"><table class="tbl data-table-compact">
            <thead><tr><th>استان</th><th>انتشار</th><th>رویداد</th><th>رسانه</th><th>مثبت/منفی/خنثی</th><th>موضوعات شاخص</th><th>شهرستان‌ها</th></tr></thead>
            <tbody>${provs.map(p => `<tr><td><b>${esc(p.province)}</b></td><td>${fa(p.publications)}</td><td>${fa(p.stories)}</td><td>${fa(p.sources)}</td><td>${fa(p.sentiment.positive)} / ${fa(p.sentiment.negative)} / ${fa(p.sentiment.neutral)}</td><td>${(p.top_topics || []).slice(0, 2).map(t => esc(t.label)).join('، ') || '—'}</td><td>${(p.counties || []).slice(0, 3).map(c => esc(c.name)).join('، ') || '—'}</td></tr>`).join('') || `<tr><td colspan="7">${empty('داده‌ای موجود نیست.', '🗺️')}</td></tr>`}</tbody>
          </table></div></div></div>
        </div>
        <div class="note mt">${esc(d.note || '')} <b>هشدار روش‌شناسی:</b> نام استان‌ها از روی متن استخراج می‌شود؛ ذکر نام شهرهای شاخص نیز برای انتساب استانی استفاده می‌شود. مواردی مانند «خبرگزاری فارس» به‌عنوان نام استان شناسایی نمی‌شوند، اما ممکن است تشخیص برخی نام‌های مشترک نیازمند بازبینی دستی باشد. برای اصلاح استان هر خبر، از کشوی جزئیات خبر استفاده کنید.</div>
      `;
      C.iranMap(view.querySelector('#iranMap'), provs, { onClick: (r) => A.applyFiltersAndGo({ province: r.province }, '#/news') });
      view.querySelectorAll('[data-prov-news]').forEach(b => b.addEventListener('click', () => A.applyFiltersAndGo({ province: b.dataset.provNews }, '#/news')));
    }
  });

  /* ================================== موضوعات ================================= */
  A.registerPage('topics', {
    title: 'تحلیل موضوعات',
    crumb: 'پوشش ۱۶ محور موضوعی اشتغال، کارآفرینی و توانمندسازی',
    async render(view) {
      const d = await A.api('/topics?' + A.qs());
      const list = d.list || [];
      const max = list.length ? list[0].publications : 1;
      const domSent = (t) => {
        const arr = [['positive', t.sentiment.positive || 0, 'مثبت'], ['negative', t.sentiment.negative || 0, 'منفی'], ['neutral', t.sentiment.neutral || 0, 'خنثی']];
        arr.sort((a, b) => b[1] - a[1]);
        return arr[0][1] > 0 ? arr[0][2] : '—';
      };
      view.innerHTML = `
        <div class="page-head">
          <div><h2>تحلیل موضوعی پوشش خبری</h2><div class="sub">${rangeSub(d)} • ${fa(list.length)} موضوع دارای خبر • ${fa(d.totalPublications || 0)} انتشار مرتبط • ${fa(d.uniqueStories || 0)} رویداد</div></div>
        </div>
        <div class="grid g-3-2 mb">
          <div class="card"><div class="card-head"><h3>🧩 سهم موضوعات از کل انتشارهای مرتبط</h3></div><div class="card-body"><div class="chart" id="topicChart" style="height:${Math.max(260, Math.min(430, list.length * 26 + 50))}px"></div></div></div>
          <div class="card"><div class="card-head"><h3>📌 نکات کلیدی</h3></div><div class="card-body"><ul class="list small" style="color:var(--text-2);line-height:2">
            ${list.slice(0, 4).map((t) => `<li><b>${esc(t.label)}</b>: ${fa(t.publications)} انتشار (${faDec(t.share, 1)}٪)، ${fa(t.stories)} رویداد از ${fa(t.sources)} رسانه؛ رویکرد غالب: ${domSent(t)}</li>`).join('')}
            ${list.some(t => t.id === 'other') ? `<li>موضوع «سایر موضوعات» شامل اخبار مرتبط با اشتغال و توانمندسازی است که در ۱۶ محور تعریف‌شده قرار نمی‌گیرند؛ با ویرایش دستی موضوع در جزئیات هر خبر می‌توانید آن را به یک محور مشخص منتقل کنید.</li>` : ''}
          </ul><div class="note">${esc(d.note || '')}</div></div></div>
        </div>
        ${list.map(t => `<div class="card mt"><div class="card-head">
            <h3>${esc(t.label)} <span class="hint">${faDec(t.share, 1)}٪ از انتشارهای مرتبط</span></h3>
            <div class="tools"><button class="btn btn-outline btn-xs" type="button" data-topic-news="${esc(t.id)}">نمایش اخبار این موضوع ←</button></div>
          </div><div class="card-body">
            <div class="grid g-4" style="gap:8px;margin-bottom:8px">
              <div class="pill-stat">انتشار <b>${fa(t.publications)}</b></div>
              <div class="pill-stat">رویداد <b>${fa(t.stories)}</b></div>
              <div class="pill-stat">رسانه <b>${fa(t.sources)}</b></div>
              <div class="pill-stat">مثبت/منفی/خنثی <b>${fa(t.sentiment.positive)}/${fa(t.sentiment.negative)}/${fa(t.sentiment.neutral)}</b></div>
            </div>
            <div class="bar-row" style="margin-bottom:6px"><div class="bar"><i style="width:${Math.round(t.publications / max * 100)}%"></i></div><span class="v">${fa(t.publications)}</span></div>
            <div style="margin:5px 0 8px">${C.stackBarHtml(t.sentiment.positive, t.sentiment.negative, t.sentiment.neutral)}</div>
            <div class="small muted" style="margin-bottom:8px">استان‌های شاخص: ${(t.top_provinces || []).map(p => `<span class="chip">${esc(p.name)} (${fa(p.count)})</span>`).join(' ') || '—'}</div>
            ${(d.clustersByTopic && d.clustersByTopic[t.id] || []).length ? `<div class="small" style="font-weight:700;color:var(--navy);margin-bottom:5px">نمونه رویدادهای این موضوع:</div>${(d.clustersByTopic[t.id] || []).map(c => `<div class="opp-item" style="border-inline-start-color:var(--blue);padding:8px 11px"><div class="t" style="font-size:13px">${esc(c.title)}</div><div class="s">${fa(c.source_count)} رسانه • ${fa(c.article_count)} انتشار • ${esc(c.origin_note || '')} ${A.sentimentBadge(c.dominant_sentiment, c.sentiment_label)} <button class="btn btn-ghost btn-xs" type="button" data-open="${c.origin_article ? c.origin_article.id : ''}">مشاهده خبر</button></div></div>`).join('')}` : '<div class="small muted">رویداد شاخصی در این موضوع برای نمایش نیست.</div>'}
          </div></div>`).join('')}
      `;
      C.hbar(view.querySelector('#topicChart'), list.map(t => ({ name: t.label, value: t.publications, sub: `${fa(t.stories)} رویداد • ${faDec(t.share, 1)}٪` })), { label: 'انتشار', labelWidth: 160 });
      view.querySelectorAll('[data-topic-news]').forEach(b => b.addEventListener('click', () => A.applyFiltersAndGo({ topic: b.dataset.topicNews }, '#/news')));
    }
  });

  /* ================================== شبکه انتشار ============================== */
  A.registerPage('network', {
    title: 'شبکه انتشار اخبار',
    crumb: 'مسیرهای برداشت و بازنشر میان رسانه‌ها در رویدادهای مشترک',
    async render(view) {
      const d = await A.api('/network?' + A.qs());
      const links = d.links || []; const nodes = d.nodes || [];
      const max = links.length ? links[0].weight : 1;
      view.innerHTML = `
        <div class="page-head">
          <div><h2>شبکه انتشار و برداشت میان رسانه‌ها</h2><div class="sub">${rangeSub(d)} • ${fa(d.multiSourceClusters || 0)} رویداد چندرسانه‌ای از ${fa(d.totalClusters || 0)} رویداد • ${fa(links.length)} پیوند میان ${fa(nodes.length)} رسانه</div></div>
        </div>
        <div class="card"><div class="card-head"><h3>🕸️ گراف شبکه انتشار</h3><span class="hint">جهت فلش: از نخستین رسانه ثبت‌شده به رسانه‌های بعدی • ضخامت خط = تعداد رویدادهای مشترک • قابل جابه‌جایی و بزرگ‌نمایی</span></div>
          <div class="card-body"><div class="chart xl" id="netChart"></div></div>
        </div>
        <div class="grid g-2 mt">
          <div class="card"><div class="card-head"><h3>🔗 پرتکرارترین مسیرهای انتشار</h3></div><div class="card-body flush"><div class="table-wrap"><table class="tbl">
            <thead><tr><th>#</th><th>رسانه مبدأ (اولین انتشار ثبت‌شده)</th><th>رسانه بازنشرکننده / پوشش‌دهنده</th><th style="min-width:130px">تعداد رویداد مشترک</th></tr></thead>
            <tbody>${links.slice(0, 20).map((l, i) => `<tr><td><span class="rank ${i < 3 ? 'r' + (i + 1) : ''}">${fa(i + 1)}</span></td><td><b>${esc(l.from)}</b></td><td>${esc(l.to)}</td><td><div class="bar-row"><div class="bar"><i style="width:${Math.round(l.weight / max * 100)}%"></i></div><span class="v">${fa(l.weight)}</span></div></td></tr>`).join('') || `<tr><td colspan="4">${empty('در بازه و فیلترهای فعلی پیوند انتشار مشترکی شناسایی نشد.', '🕸️')}</td></tr>`}</tbody>
          </table></div></div></div>
          <div class="card"><div class="card-head"><h3>🏛️ رسانه‌های اثرگذار در شبکه</h3><span class="hint">مجموع پیوندهای خروجی (مبدأ) و ورودی (بازنشرکننده)</span></div><div class="card-body flush"><div class="table-wrap"><table class="tbl">
            <thead><tr><th>رسانه</th><th>پیوند خروجی</th><th>پیوند ورودی</th><th>مجموع</th></tr></thead>
            <tbody>${nodes.slice(0, 20).map(n => `<tr><td><b>${esc(n.name)}</b></td><td>${fa(n.out_weight)}</td><td>${fa(n.in_weight)}</td><td><b>${fa(n.totalWeight || (n.out_weight + n.in_weight))}</b></td></tr>`).join('') || `<tr><td colspan="4">${empty('داده‌ای برای نمایش نیست.', '🕸️')}</td></tr>`}</tbody>
          </table></div></div></div>
        </div>
        <div class="note mt">${esc(d.note || '')} <b>توجه:</b> این شبکه رابطه «برداشت خبری» را بر اساس خوشه‌بندی خودکار نشان می‌دهد. در خوشه‌هایی که منبع اولیه به‌طور قطعی تأیید نشده، جهت پیوند تنها بر اساس ترتیب زمانی انتشار ثبت‌شده است و نباید به‌عنوان اثبات بازنشر قطعی تفسیر شود.</div>
      `;
      C.network(view.querySelector('#netChart'), nodes, links);
    }
  });

  /* ============================= فرصت‌ها و تهدیدها ============================= */
  A.registerPage('opportunities', {
    title: 'فرصت‌ها و تهدیدها',
    crumb: 'تحلیل SWOT رسانه‌ای بر پایه الگوهای قابل مشاهده در داده‌ها',
    async render(view) {
      const d = await A.api('/opportunities?' + A.qs());
      const opps = d.opportunities || []; const threats = d.threats || []; const alerts = d.alerts || [];
      const kindLabel = (k) => ({ success: 'روایت موفق با پوشش گسترده', undercovered: 'دستاورد کم‌پوشش', positive_outlet: 'رسانه مثبت‌نگر', rising_topic: 'موضوع در حال رشد' }[k] || 'فرصت');
      const threatLabel = (k) => ({ negative_story: 'روایت انتقادی/منفی', loan_criticism: 'انتقاد درباره تسهیلات', negative_outlet: 'تمرکز پوشش منفی', declining: 'افت توجه رسانه‌ای', review: 'ابهام داده‌ای' }[k] || 'تهدید');
      view.innerHTML = `
        <div class="page-head">
          <div><h2>تحلیل فرصت‌ها، تهدیدها و هشدارهای رسانه‌ای</h2><div class="sub">${rangeSub(d)} • ${fa(opps.length)} فرصت، ${fa(threats.length)} تهدید و ${fa(alerts.length)} هشدار شناسایی‌شده</div></div>
        </div>
        <div class="grid g-2">
          <div class="card"><div class="card-head"><h3 style="color:var(--green)">🌱 فرصت‌های رسانه‌ای</h3><span class="hint">${fa(opps.length)} مورد</span></div><div class="card-body">
            ${opps.length ? opps.map((o, i) => `<div class="opp-item"><div class="badges" style="margin-bottom:4px">${badge(`فرصت ${fa(i + 1)}`, 'b-green')}${badge(kindLabel(o.kind), 'b-gray')}${o.cluster_key && clusterIdFromKey(o.cluster_key) ? `<button class="btn btn-ghost btn-xs" type="button" data-cluster-news="${clusterIdFromKey(o.cluster_key)}">مشاهده رویداد ←</button>` : ''}</div><div class="t">${esc(o.title)}</div><div class="d">${esc(o.description || '')}</div>${o.suggestion ? `<div class="s"><b>پیشنهاد اقدام:</b> ${esc(o.suggestion)}</div>` : ''}</div>`).join('') : empty('فرصت رسانه‌ای برجسته‌ای در این بازه شناسایی نشد.', '🌱')}
          </div></div>
          <div class="card"><div class="card-head"><h3 style="color:var(--red)">⚠️ تهدیدها و محورهای انتقادی</h3><span class="hint">${fa(threats.length)} مورد</span></div><div class="card-body">
            ${threats.length ? threats.map((o, i) => `<div class="threat-item"><div class="badges" style="margin-bottom:4px">${badge(`تهدید ${fa(i + 1)}`, 'b-red')}${badge(threatLabel(o.kind), 'b-gray')}${o.cluster_key && clusterIdFromKey(o.cluster_key) ? `<button class="btn btn-ghost btn-xs" type="button" data-cluster-news="${clusterIdFromKey(o.cluster_key)}">مشاهده رویداد ←</button>` : ''}</div><div class="t">${esc(o.title)}</div><div class="d">${esc(o.description || '')}</div>${o.suggestion ? `<div class="s"><b>پیشنهاد اقدام:</b> ${esc(o.suggestion)}</div>` : ''}</div>`).join('') : empty('تهدید یا محور انتقادی برجسته‌ای در این بازه شناسایی نشد.', '🛡️')}
          </div></div>
        </div>
        <div class="card mt"><div class="card-head"><h3>🚨 هشدارهای رسانه‌ای</h3><span class="hint">اولویت‌بندی: فوری / مهم / اطلاعی</span></div><div class="card-body" style="padding-top:8px">
          ${alerts.length ? alerts.map(a => A.alertHtml(a)).join('') : empty('در حال حاضر هشدار فعالی وجود ندارد.', '✅')}
        </div></div>
        <div class="note mt"><b>روش‌شناسی:</b> این تحلیل بر پایه الگوهای آماری قابل مشاهده در داده‌های گردآوری‌شده تولید می‌شود (گستره پوشش، ترکیب رویکرد، تغییر سهم موضوعات، تمرکز پوشش منفی و کیفیت داده) و <b>جایگزین قضاوت کارشناسی</b> نیست؛ پیش از اقدام، صحت اخبار و زمینه آن‌ها باید توسط کارشناس رسانه‌ای بررسی شود. تمامی موارد به خبر/رویداد واقعی بانک اطلاعاتی ارجاع دارند و با کلیک روی «مشاهده رویداد» یا باز کردن جزئیات اخبار قابل راستی‌آزمایی هستند.</div>
      `;
    }
  });

  /* ================================= مقایسه دوره‌ها ============================== */
  A.registerPage('compare', {
    title: 'مقایسه دو دوره',
    crumb: 'مقایسه بازه فعلی با دوره هم‌طول بلافاصله قبل',
    async render(view) {
      const d = await A.api('/compare?' + A.qs());
      const k = d.kpis || {};
      const meta = [
        ['publications', 'انتشارهای مرتبط', '📰'], ['uniqueStories', 'رویدادهای منحصربه‌فرد', '🧩'], ['outlets', 'رسانه‌های فعال', '🏛️'],
        ['positive', 'رویکرد مثبت', '👍'], ['negative', 'رویکرد منفی', '👎'], ['neutral', 'رویکرد خنثی', '➖'], ['reposts', 'بازنشر', '♻️'], ['avgPickup', 'میانگین برداشت هر رویداد', '📊']
      ];
      const deltaHtml = (v) => `<span class="delta ${v > 0 ? 'up' : v < 0 ? 'down' : 'flat'}">${v > 0 ? '▲' : v < 0 ? '▼' : '■'} ${faDec(Math.abs(v), 1)}٪</span>`;
      const maxV = Math.max(1, ...meta.flatMap(([key]) => [k[key]?.current || 0, k[key]?.previous || 0]));
      view.innerHTML = `
        <div class="page-head">
          <div><h2>مقایسه دو دوره هم‌طول</h2><div class="sub">دوره فعلی: ${esc(d.currentRange?.fromLabel)} تا ${esc(d.currentRange?.toLabel)} | دوره قبل: ${esc(d.previousRange?.fromLabel)} تا ${esc(d.previousRange?.toLabel)}</div></div>
        </div>
        <div class="grid g-4 mb">
          <div class="card kpi accent"><span class="k-ico">📅</span><div class="k-label">دوره فعلی</div><div class="k-value" style="font-size:15px;line-height:1.8">${esc(d.currentRange?.fromLabel)}<br>تا ${esc(d.currentRange?.toLabel)}</div></div>
          <div class="card kpi"><span class="k-ico">🕓</span><div class="k-label">دوره قبل (هم‌طول)</div><div class="k-value" style="font-size:15px;line-height:1.8">${esc(d.previousRange?.fromLabel)}<br>تا ${esc(d.previousRange?.toLabel)}</div></div>
          ${['publications', 'uniqueStories'].map(key => `<div class="card kpi ${((k[key] || {}).deltaPct || 0) >= 0 ? 'accent-green' : 'accent-red'}"><div class="k-label">${key === 'publications' ? 'تغییر حجم انتشار مرتبط' : 'تغییر تعداد رویدادها'}</div><div class="k-value">${fa(k[key]?.current || 0)} <span class="small muted" style="font-weight:400">قبلی: ${fa(k[key]?.previous || 0)}</span></div><div class="k-sub">${deltaHtml(k[key]?.deltaPct || 0)} نسبت به دوره قبل</div></div>`).join('')}
        </div>
        <div class="grid g-3-2">
          <div class="card"><div class="card-head"><h3>📊 مقایسه شاخص‌ها (دوره فعلی در برابر دوره قبل)</h3></div><div class="card-body"><div class="chart" id="cmpChart"></div></div></div>
          <div class="card"><div class="card-head"><h3>📋 جدول تغییر شاخص‌ها</h3></div><div class="card-body flush"><div class="table-wrap"><table class="tbl">
            <thead><tr><th>شاخص</th><th>دوره فعلی</th><th>دوره قبل</th><th>تغییر</th></tr></thead>
            <tbody>${meta.map(([key, label, ico]) => { const x = k[key] || {}; const isDec = key === 'avgPickup'; return `<tr><td>${ico} ${label}</td><td><b>${isDec ? faDec(x.current, 2) : fa(x.current || 0)}</b></td><td>${isDec ? faDec(x.previous, 2) : fa(x.previous || 0)}</td><td>${deltaHtml(x.deltaPct || 0)}</td></tr>`; }).join('')}</tbody>
          </table></div></div></div>
        </div>
        <div class="grid g-2 mt">
          <div class="card"><div class="card-head"><h3>🧩 مقایسه موضوعات</h3><span class="hint">تعداد انتشار در هر دوره</span></div><div class="card-body flush"><div class="table-wrap"><table class="tbl data-table-compact">
            <thead><tr><th>موضوع</th><th>دوره فعلی</th><th>دوره قبل</th><th style="min-width:120px">تغییر</th><th></th></tr></thead>
            <tbody>${(d.topics || []).slice(0, 16).map(t => `<tr><td><b>${esc(t.label)}</b></td><td>${fa(t.current)}</td><td>${fa(t.prev)}</td><td>${deltaHtml(t.deltaPct)}</td><td><button class="btn btn-ghost btn-xs" type="button" data-cmp-topic="${esc(t.id)}">اخبار ←</button></td></tr>`).join('') || `<tr><td colspan="5">${empty('داده‌ای برای مقایسه نیست.', '🧩')}</td></tr>`}</tbody>
          </table></div></div></div>
          <div class="card"><div class="card-head"><h3>🏆 مقایسه فعالیت رسانه‌ها (خبر منحصربه‌فرد)</h3></div><div class="card-body flush"><div class="table-wrap"><table class="tbl data-table-compact">
            <thead><tr><th>رسانه</th><th>دوره فعلی</th><th>دوره قبل</th><th>تغییر</th><th></th></tr></thead>
            <tbody>${(d.mediaTop || []).map(m => `<tr><td><b>${esc(m.source_name)}</b></td><td>${fa(m.current)}</td><td>${fa(m.previous)}</td><td>${deltaHtml(m.deltaPct)}</td><td><a class="btn btn-ghost btn-xs" href="#/outlet/${m.source_id}">صفحه رسانه</a></td></tr>`).join('') || `<tr><td colspan="5">${empty('داده‌ای برای مقایسه نیست.', '🏆')}</td></tr>`}</tbody>
          </table></div></div></div>
        </div>
        <div class="note mt">${esc(d.note || '')}</div>
      `;
      C.groupedBar(view.querySelector('#cmpChart'), meta.map(m => m[1]), [
        { name: 'دوره فعلی', data: meta.map(m => Number((k[m[0]] || {}).current || 0)) },
        { name: 'دوره قبل', data: meta.map(m => Number((k[m[0]] || {}).previous || 0)) }
      ], { colors: ['#1b5fbd', '#c3cfdf'], rotate: 20 });
      view.querySelectorAll('[data-cmp-topic]').forEach(b => b.addEventListener('click', () => A.applyFiltersAndGo({ topic: b.dataset.cmpTopic }, '#/news')));
    }
  });
})();
