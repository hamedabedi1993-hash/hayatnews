/* ==========================================================================
   صفحات مدیریتی: گزارش مدیریتی، بولتن‌ها، دستیار تحلیلی، مدیریت منابع و رصد
   ========================================================================== */
(function () {
  'use strict';
  const A = window.App; const C = window.Charts;
  const { esc, fa, faDec, faDate, badge, empty, errorBlock, loading } = A;

  /* ================================ گزارش مدیریتی =============================== */
  function reportHtml(report) {
    return `<div class="report-view" id="reportView">
      <h1>${esc(report.title || 'گزارش مدیریتی')}</h1>
      <div class="small muted" style="margin-bottom:6px">تاریخ تولید: ${esc(report.generated_at_label || '')} • بازه گزارش: ${esc(report.rangeLabel || '')} • موتور تحلیل: ${report.provider === 'deepseek' ? 'DeepSeek (خلاصه مدیریتی) + تحلیلگر محلی قواعد زبانی' : 'تحلیلگر محلی قواعد زبانی (بدون کلید هوش مصنوعی)'}${report.id ? ` • شماره گزارش ذخیره‌شده: ${fa(report.id)}` : ''}</div>
      <div class="report-sections-nav">${(report.sections || []).map((s, i) => `<button type="button" class="rep-jump" data-scroll="sec-${esc(s.id)}">${fa(i + 1)}. ${esc(s.title)}</button>`).join('')}</div>
      ${(report.sections || []).map((s, i) => `<section id="sec-${esc(s.id)}" style="scroll-margin-top:130px"><h2>${fa(i + 1)}. ${esc(s.title)}</h2>${s.html || ''}</section>`).join('')}
      <p class="muted" style="margin-top:18px;border-top:1px dashed var(--border);padding-top:8px">پایان گزارش — این گزارش به‌صورت خودکار از داده‌های واقعی بانک اطلاعاتی سامانه رصد تولید شده است. آمارها بازتاب پوشش رسانه‌های رصدشده در بازه انتخابی هستند و نباید به‌عنوان آمار رسمی عملکرد تفسیر شوند.</p>
    </div>`;
  }
  function bindReportJumps(host) {
    host.querySelectorAll('[data-scroll]').forEach(b => b.addEventListener('click', () => {
      const el = host.querySelector('#' + CSS.escape('sec-' + b.dataset.scroll.replace(/^sec-/, '')));
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  }

  A.registerPage('reports', {
    title: 'گزارش مدیریتی',
    crumb: 'تولید گزارش ۱۵ بخشی مدیریتی از داده‌های واقعی با خروجی PDF، Word و HTML',
    async render(view) {
      const list = await A.api('/reports');
      const report = await A.api('/reports/management?' + A.qs({ save: '0' }));
      const aiOn = Boolean(A.meta && A.meta.ai && A.meta.ai.configured);
      const reports = (list && list.reports) || [];
      view.innerHTML = `
        <div class="page-head">
          <div><h2>گزارش مدیریتی رصد رسانه‌ای</h2><div class="sub">گزارش از ${fa(report.rangeLabel || '')} • ${fa((report.sections || []).length)} بخش استاندارد • موتور فعلی: ${report.provider === 'deepseek' ? 'DeepSeek' : 'تحلیلگر محلی'}</div></div>
          <div class="page-actions">
            <label class="check" title="در صورت فعال بودن کلید DeepSeek در سرور، خلاصه مدیریتی و پیشنهادها با هوش مصنوعی تکمیل می‌شود"><input type="checkbox" id="repAI" ${aiOn ? '' : 'disabled'}> تکمیل با DeepSeek${aiOn ? '' : ' (کلید تنظیم نشده)'}</label>
            <button class="btn btn-primary btn-sm" id="btnGenReport">🔄 تولید و ذخیره گزارش</button>
            <a class="btn btn-outline btn-sm" id="repPdf" target="_blank" rel="noopener">⬇ PDF</a>
            <a class="btn btn-outline btn-sm" id="repDocx" target="_blank" rel="noopener">⬇ Word</a>
            <a class="btn btn-ghost btn-sm" id="repHtml" target="_blank" rel="noopener">پیش‌نمایش چاپی HTML</a>
          </div>
        </div>
        <div class="reports-layout">
          <div id="reportHost">${reportHtml(report)}</div>
          <div>
            <div class="card"><div class="card-head"><h3>💾 گزارش‌ها و بولتن‌های ذخیره‌شده</h3></div>
              <div class="card-body flush" style="max-height:520px;overflow-y:auto">
                ${reports.length ? reports.map(r => `<div style="padding:9px 14px;border-bottom:1px solid var(--border-soft)">
                  <div style="font-size:12.8px;font-weight:700;color:var(--navy);line-height:1.8">${esc(r.title)}</div>
                  <div class="small muted">${esc(r.created_label || '')} • ${esc(r.type_label || '')} • ${esc(r.ai_provider === 'deepseek' ? 'DeepSeek' : 'موتور محلی')}</div>
                  <div class="toolbar" style="margin-top:4px">
                    ${r.type === 'management' ? `<button class="btn btn-ghost btn-xs" type="button" data-view-report="${r.id}">مشاهده</button>` : `<a class="btn btn-ghost btn-xs" href="/api/reports/${r.id}/export?format=html" target="_blank" rel="noopener">مشاهده</a>`}
                    <a class="btn btn-ghost btn-xs" href="/api/reports/${r.id}/export?format=pdf" target="_blank" rel="noopener">PDF</a>
                    <a class="btn btn-ghost btn-xs" href="/api/reports/${r.id}/export?format=docx" target="_blank" rel="noopener">Word</a>
                    <button class="btn btn-ghost btn-xs" type="button" data-del-report="${r.id}" style="color:var(--red)">حذف</button>
                  </div>
                </div>`).join('') : `<div class="empty" style="padding:18px">هنوز گزارش ذخیره‌شده‌ای وجود ندارد. با دکمه «تولید و ذخیره گزارش» اولین گزارش را بسازید.</div>`}
              </div>
            </div>
            <div class="card mt"><div class="card-head"><h3>📑 بخش‌های استاندارد گزارش</h3></div><div class="card-body"><ol class="small" style="color:var(--text-2);line-height:2;padding-inline-start:1.2rem">${(report.sections || []).map(s => `<li>${esc(s.title)}</li>`).join('')}</ol></div></div>
            <div class="card mt"><div class="card-head"><h3>ℹ️ درباره خروجی‌ها</h3></div><div class="card-body small muted" style="line-height:2">
              <b>PDF:</b> از موتور چاپ Chrome/Edge روی سرور با صفحه‌آرایی راست‌به‌چپ فارسی تولید می‌شود.<br>
              <b>Word:</b> فایل قابل ویرایش <span class="ltr">.docx</span> با فونت وزیرمتن/قلم‌های فارسی.<br>
              <b>HTML:</b> پیش‌نمایش چاپی؛ با Ctrl+P نیز می‌توانید PDF بگیرید.<br>
              گزارش پیش‌نمایش بر اساس فیلترهای سراسری فعلی محاسبه شده است؛ برای گزارش ۷ روزه پیش‌فرض، بازه را روی «۷ روز» بگذارید.
            </div></div>
          </div>
        </div>
      `;
      const host = view.querySelector('#reportHost');
      bindReportJumps(host);
      const aiBox = view.querySelector('#repAI');
      const updateLinks = () => {
        const extra = { format: 'pdf', save: '0' }; if (aiBox && aiBox.checked) extra.ai = '1';
        view.querySelector('#repPdf').href = A.exportUrl('/reports/management/export', { ...extra, format: 'pdf' });
        view.querySelector('#repDocx').href = A.exportUrl('/reports/management/export', { ...extra, format: 'docx' });
        view.querySelector('#repHtml').href = A.exportUrl('/reports/management/export', { ...extra, format: 'html' });
      };
      updateLinks();
      if (aiBox) aiBox.addEventListener('change', updateLinks);
      const gen = view.querySelector('#btnGenReport');
      gen.addEventListener('click', async () => {
        gen.disabled = true; const old = gen.textContent; gen.textContent = 'در حال تولید گزارش…';
        try {
          const extra = { save: '1' }; if (aiBox && aiBox.checked) extra.ai = '1';
          const r = await A.api('/reports/management?' + A.qs(extra));
          A.toast(`گزارش مدیریتی تولید و ذخیره شد (شماره ${fa(r.id || '')}).`, 'ok');
          await A.refresh({ keepScroll: true, silent: true });
        } catch (e) { A.toast(e.message, 'err'); gen.disabled = false; gen.textContent = old; }
      });
      // مشاهده گزارش ذخیره‌شده
      view.querySelectorAll('[data-view-report]').forEach(b => b.addEventListener('click', async () => {
        try {
          const r = await A.api(`/reports/${b.dataset.viewReport}`);
          if (r.content && r.content.sections) {
            host.innerHTML = reportHtml({ ...r.content, id: r.id });
            bindReportJumps(host);
            host.scrollIntoView({ behavior: 'smooth', block: 'start' });
            A.toast('گزارش ذخیره‌شده بارگذاری شد.', 'ok', 2000);
          } else { A.toast('این مورد گزارش مدیریتی نیست.', 'warn'); }
        } catch (e) { A.toast(e.message, 'err'); }
      }));
      view.querySelectorAll('[data-del-report]').forEach(b => b.addEventListener('click', async () => {
        const ok = await A.confirm('این گزارش ذخیره‌شده برای همیشه حذف شود؟ (خبرها و تحلیل‌ها دست‌نخورده می‌مانند)', 'حذف گزارش');
        if (!ok) return;
        try { await A.api(`/reports/${b.dataset.delReport}`, { method: 'DELETE' }); A.toast('گزارش حذف شد.', 'ok'); A.refresh({ keepScroll: true, silent: true }); }
        catch (e) { A.toast(e.message, 'err'); }
      }));
    }
  });

  /* ================================== بولتن‌ها ================================= */
  const B_PERIOD = { daily: 'روزانه', weekly: 'هفتگی', monthly: 'ماهانه' };
  let bulletinState = { period: 'weekly', topic: '', province: '', data: null };

  function bulletinQuery(extra = {}) {
    return new URLSearchParams({ period: bulletinState.period, ...(bulletinState.topic ? { topic: bulletinState.topic } : {}), ...(bulletinState.province ? { province: bulletinState.province } : {}), ...extra }).toString();
  }
  function bulletinHtml(b) {
    const t = b.totals || {};
    const storyCard = (c, opts = {}) => A.clusterCard(c, { showSentiment: true });
    return `<div class="report-view">
      <h1>${esc(b.title || 'بولتن خبری')}</h1>
      <div class="small muted">تاریخ تولید: ${esc(b.generated_at_label || '')} • بازه: ${esc(b.rangeLabel || '')} • دوره: ${esc(b.period_label || '')}${b.query && b.query.topic ? ` • موضوع: ${esc(A.metaLabel('topics', b.query.topic) || b.query.topic)}` : ''}${b.query && b.query.province ? ` • استان: ${esc(b.query.province)}` : ''}</div>
      <h2>خلاصه وضعیت</h2>
      <p>${esc(b.overview || '')}</p>
      <div class="grid g-5" style="gap:8px;margin:8px 0 4px">
        <div class="pill-stat">انتشار مرتبط <b>${fa(t.publications || 0)}</b></div>
        <div class="pill-stat">رویداد <b>${fa(t.stories || 0)}</b></div>
        <div class="pill-stat">رسانه <b>${fa(t.outlets || 0)}</b></div>
        <div class="pill-stat">منفی <b>${fa(t.negative || 0)}</b></div>
        <div class="pill-stat">مثبت <b>${fa(t.positive || 0)}</b></div>
      </div>
      <h2>${(b.critical || []).length ? 'رویدادهای حساس و نیازمند توجه' : 'رویدادهای حساس'}</h2>
      ${(b.critical || []).length ? b.critical.map(c => storyCard(c)).join('') : '<p class="muted">در این بازه رویداد حساس (دارای رویکرد منفی، علامت مهم یا نیازمند بازبینی) شناسایی نشد.</p>'}
      <h2>رویدادهای با بیشترین گستره پوشش (برداشت بالا)</h2>
      ${(b.highPickup || []).length ? b.highPickup.map(c => storyCard(c)).join('') : '<p class="muted">رویداد چندرسانه‌ای در این بازه شناسایی نشد.</p>'}
      <h2>رویدادها به تفکیک موضوع</h2>
      ${(b.groups && b.groups.topics || []).length ? b.groups.topics.map(g => `<h3>${esc(g.label)} <span class="meta">(${fa(g.stories_count)} رویداد، ${fa(g.publications)} انتشار)</span></h3>${g.stories.map(c => storyCard(c)).join('')}`).join('') : '<p class="muted">داده‌ای موجود نیست.</p>'}
      <h2>رویدادها به تفکیک استان</h2>
      ${(b.groups && b.groups.provinces || []).length ? b.groups.provinces.map(g => `<h3>${esc(g.name)} <span class="meta">(${fa(g.stories_count)} رویداد، ${fa(g.publications)} انتشار${g.negative ? `، ${fa(g.negative)} انتشار منفی` : ''})</span></h3>${g.stories.map(c => storyCard(c)).join('')}`).join('') : '<p class="muted">در این بازه رویداد قابل انتساب به استان مشخصی شناسایی نشد.</p>'}
      <h2>آخرین رویدادها</h2>
      ${(b.latest || []).length ? b.latest.map(c => storyCard(c)).join('') : '<p class="muted">موردی وجود ندارد.</p>'}
      <p class="muted" style="margin-top:16px;border-top:1px dashed var(--border);padding-top:8px">بولتن به‌صورت خودکار از داده‌های واقعی بانک اطلاعاتی سامانه تولید شده است؛ پیوند مستقیم هر خبر در فهرست زیر عنوان هر رویداد در دسترس است (لینک‌ها در خروجی PDF/Word نیز فعال‌اند).</p>
    </div>`;
  }

  A.registerPage('bulletins', {
    title: 'بولتن‌های خبری',
    crumb: 'بولتن روزانه، هفتگی و ماهانه به تفکیک موضوع و استان با خروجی PDF، Word و HTML',
    async render(view) {
      if (!bulletinState.topic && A.state.filters.topic) bulletinState.topic = A.state.filters.topic;
      if (!bulletinState.province && A.state.filters.province) bulletinState.province = A.state.filters.province;
      const topics = (A.meta.topics || []).map(t => `<option value="${esc(t.id)}" ${bulletinState.topic === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('');
      const provs = (A.meta.allProvinces || []).map(p => `<option value="${esc(p)}" ${bulletinState.province === p ? 'selected' : ''}>${esc(p)}</option>`).join('');
      let data = null; let loadError = '';
      try { data = await A.api('/bulletins?' + bulletinQuery()); bulletinState.data = data; } catch (e) { loadError = e.message; }
      view.innerHTML = `
        <div class="page-head">
          <div><h2>بولتن‌های خبری اشتغال و توانمندسازی</h2><div class="sub">بولتن روزانه / هفتگی / ماهانه به تفکیک موضوع و استان — شامل رویدادهای حساس، برداشت بالا و پیوند مستقیم به اخبار</div></div>
          <div class="page-actions">
            <button class="btn btn-primary btn-sm" id="btnBulletinGen">🔄 تولید بولتن</button>
            <button class="btn btn-outline btn-sm" id="btnBulletinSave">💾 ذخیره بولتن</button>
            <a class="btn btn-outline btn-sm" id="bulPdf" target="_blank" rel="noopener">⬇ PDF</a>
            <a class="btn btn-outline btn-sm" id="bulDocx" target="_blank" rel="noopener">⬇ Word</a>
            <a class="btn btn-ghost btn-sm" id="bulHtml" target="_blank" rel="noopener">HTML</a>
          </div>
        </div>
        <div class="card mb"><div class="card-body">
          <div class="toolbar">
            <div class="fb-presets" role="group" aria-label="دوره بولتن">
              ${Object.entries(B_PERIOD).map(([k, v]) => `<button type="button" class="chip-btn ${bulletinState.period === k ? 'active' : ''}" data-bperiod="${k}">${v}</button>`).join('')}
            </div>
            <label class="fb-field" style="max-width:230px">موضوع بولتن<select id="bulTopic"><option value="">همه موضوعات</option>${topics}</select></label>
            <label class="fb-field" style="max-width:190px">استان بولتن<select id="bulProvince"><option value="">همه استان‌ها</option>${provs}</select></label>
            <span class="small muted">دوره‌های زمانی: روزانه = ۲۴ ساعت، هفتگی = ۷ روز، ماهانه = ۳۰ روز منتهی به اکنون</span>
          </div>
        </div></div>
        <div id="bulletinHost">${loadError ? errorBlock(loadError) : (data ? bulletinHtml(data) : empty('بولتنی تولید نشد.', '📬'))}</div>
      `;
      const host = view.querySelector('#bulletinHost');
      const refreshLinks = () => {
        view.querySelector('#bulPdf').href = `/api/bulletins/export?${bulletinQuery({ format: 'pdf' })}`;
        view.querySelector('#bulDocx').href = `/api/bulletins/export?${bulletinQuery({ format: 'docx' })}`;
        view.querySelector('#bulHtml').href = `/api/bulletins/export?${bulletinQuery({ format: 'html' })}`;
      };
      refreshLinks();
      view.querySelectorAll('[data-bperiod]').forEach(b => b.addEventListener('click', async () => {
        bulletinState.period = b.dataset.bperiod;
        view.querySelectorAll('[data-bperiod]').forEach(x => x.classList.toggle('active', x === b));
        await regen();
      }));
      view.querySelector('#bulTopic').addEventListener('change', (e) => { bulletinState.topic = e.target.value; });
      view.querySelector('#bulProvince').addEventListener('change', (e) => { bulletinState.province = e.target.value; });
      async function regen() {
        host.innerHTML = loading('در حال تولید بولتن…');
        refreshLinks();
        try { const b = await A.api('/bulletins?' + bulletinQuery()); bulletinState.data = b; host.innerHTML = bulletinHtml(b); A.toast('بولتن تولید شد.', 'ok', 1800); }
        catch (e) { host.innerHTML = errorBlock(e.message); }
      }
      view.querySelector('#btnBulletinGen').addEventListener('click', regen);
      view.querySelector('#btnBulletinSave').addEventListener('click', async () => {
        try { const r = await A.api('/bulletins/save', { method: 'POST', body: { period: bulletinState.period, topic: bulletinState.topic, province: bulletinState.province } }); A.toast(`بولتن ذخیره شد (شماره ${fa(r.id)})؛ در صفحه «گزارش مدیریتی» قابل مشاهده است.`, 'ok'); }
        catch (e) { A.toast(e.message, 'err'); }
      });
    }
  });

  /* ================================ دستیار تحلیلی =============================== */
  const chat = { messages: [], busy: false, useAI: true, loaded: false };
  function fmtAnswer(text) {
    let s = esc(text || '');
    s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    s = s.replace(/\[(\d+)\]/g, (m, n) => `<sup style="color:var(--blue-600);font-weight:700">[${fa(n)}]</sup>`);
    return s;
  }
  function chatHtml() {
    return chat.messages.map(m => {
      if (m.role === 'user') return `<div class="msg user">${esc(m.text)}</div>`;
      if (m.typing) return `<div class="msg bot typing"><span class="spinner" style="width:14px;height:14px;border-width:2px;display:inline-block;vertical-align:-2px;margin:0 0 0 6px"></span> در حال تحلیل داده‌های بانک اطلاعاتی…</div>`;
      const src = (m.sources || []).length ? `<div class="m-src"><b>منابع واقعی این پاسخ (از بانک اطلاعاتی):</b>${m.sources.map(s => `<div>[${fa(s.index)}] <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a> <span class="muted">— ${esc(s.source_name || '')} • ${esc(s.published_label || '')}</span>${s.id ? ` <button class="btn btn-ghost btn-xs" type="button" data-open="${s.id}">جزئیات خبر</button>` : ''}</div>`).join('')}</div>` : '';
      return `<div class="msg bot">
        <div class="m-head">${badge(m.mode === 'deepseek' ? 'پاسخ با DeepSeek' : 'تحلیلگر محلی', m.mode === 'deepseek' ? 'b-amber' : 'b-blue')}${m.window ? badge(m.window.label || '', 'b-gray') : ''}${m.intent ? badge('نوع پرسش: ' + ({ top_outlets: 'رسانه‌های برتر', negative: 'پوشش منفی', top_story: 'مهم‌ترین خبر', solar: 'نیروگاه خورشیدی', provinces: 'استان‌ها', loan_criticism: 'انتقاد از تسهیلات', keywords: 'کلیدواژه‌ها', undercovered: 'دستاوردهای کم‌پوشش', trend: 'روند هفته‌به‌هفته', ideas: 'ایده‌های روایت‌سازی', general: 'پرسش عمومی', empty: 'خالی' }[m.intent] || m.intent), 'b-gray') : ''}</div>
        <div>${fmtAnswer(m.answer)}</div>
        ${src}
      </div>`;
    }).join('');
  }
  A.registerPage('assistant', {
    title: 'دستیار تحلیلی هوشمند',
    crumb: 'پرسش و پاسخ فارسی مبتنی بر داده‌های واقعی بانک اطلاعاتی با ارجاع به منابع',
    async render(view) {
      const s = await A.api('/assistant/suggestions');
      const aiOn = Boolean(s.ai && s.ai.configured);
      if (!chat.loaded) {
        chat.loaded = true;
        chat.messages.push({
          role: 'bot', mode: 'local', intent: '',
          answer: `سلام! من دستیار تحلیلی سامانه رصد رسانه‌ای اشتغال کمیته امداد هستم. پاسخ‌های من تنها بر پایه داده‌های واقعی موجود در بانک اطلاعاتی سامانه (اخبار رصدشده، خوشه‌ها، رویکردها و رسانه‌ها) تولید می‌شود و برای هر ادعا، پیوند منبع واقعی ارائه می‌دهم.\n\nبرای شروع، یکی از پرسش‌های پیشنهادی زیر را بزنید یا پرسش خود را به فارسی بنویسید. می‌توانید بازه زمانی را در متن پرسش مشخص کنید (مثلاً «در ۳۰ روز گذشته…»).`
        });
      }
      view.innerHTML = `
        <div class="page-head">
          <div><h2>دستیار تحلیلی رسانه‌ای</h2><div class="sub">پرسش‌های مدیریتی درباره پوشش رسانه‌ای اشتغال و توانمندسازی — پاسخ‌ها فقط از داده‌های واقعی این سامانه</div></div>
          <div class="page-actions">
            <button class="btn btn-ghost btn-sm" id="chatClear" type="button">🧹 پاک‌کردن گفت‌وگو</button>
          </div>
        </div>
        <div class="card">
          <div class="suggest" id="suggestBox">${(s.suggestions || []).map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
          <div class="chat-wrap">
            <div class="chat-body" id="chatBody">${chatHtml()}</div>
            <div class="chat-input">
              <textarea id="chatInput" rows="1" placeholder="پرسش خود را بنویسید… مثلاً: کدام رسانه‌ها بیشترین پوشش منفی را داشته‌اند؟ (Enter برای ارسال، Shift+Enter برای خط جدید)"></textarea>
              <div style="display:flex;flex-direction:column;gap:5px;align-items:flex-end">
                <button class="btn btn-primary" id="chatSend" type="button">ارسال ➤</button>
                <label class="check small" title="${aiOn ? 'در صورت خطا یا نبود کلید، موتور محلی پاسخ می‌دهد' : 'کلید DeepSeek در سرور تنظیم نشده؛ پاسخ با موتور محلی تولید می‌شود'}"><input type="checkbox" id="chatAI" ${chat.useAI && aiOn ? 'checked' : ''} ${aiOn ? '' : 'disabled'}> پاسخ با DeepSeek${aiOn ? '' : ' (غیرفعال)'}</label>
              </div>
            </div>
          </div>
          <div class="card-foot">${aiOn ? 'کلید DeepSeek روی سرور تنظیم است؛ پاسخ‌ها با دستیار محلی تقویت می‌شوند و DeepSeek فقط بر پایه داده‌های بازیابی‌شده از بانک اطلاعاتی پاسخ می‌دهد. کلید هرگز به مرورگر ارسال نمی‌شود.' : 'کلید DeepSeek روی سرور تنظیم نشده است؛ پاسخ‌ها با موتور تحلیل محلی قواعد زبانی و داده‌های واقعی بانک اطلاعاتی تولید می‌شوند (بدون هیچ تماس خارجی).'} · بازه پیش‌فرض پاسخ‌ها از نوار فیلتر (${esc(A.state.filters.days === 'custom' ? 'بازه دلخواه' : (A.state.filters.days === '1' ? '۲۴ ساعت' : '۷ روز'))}) خوانده می‌شود مگر آنکه در متن پرسش بازه دیگری ذکر شود.</div>
        </div>
        <div class="note mt">این دستیار جایگزین تحلیل کارشناسی نیست؛ آمارها از بانک اطلاعاتی همین سامانه محاسبه می‌شوند و ممکن است به دلیل محدودیت دسترسی به برخی منابع، همه پوشش رسانه‌ای موجود را بازتاب ندهند. برای مشاهده متن کامل هر منبع، روی لینک منبع کلیک کنید.</div>
      `;

      const body = view.querySelector('#chatBody'); const input = view.querySelector('#chatInput');
      function scrollBottom() { body.scrollTop = body.scrollHeight; }
      function repaint() { body.innerHTML = chatHtml(); scrollBottom(); }
      repaint();
      async function send(text) {
        const q = String(text || '').trim(); if (!q || chat.busy) return;
        chat.busy = true; chat.messages.push({ role: 'user', text: q }); chat.messages.push({ role: 'bot', typing: true });
        input.value = ''; repaint();
        const aiBox = view.querySelector('#chatAI');
        chat.useAI = aiBox ? aiBox.checked : false;
        const daysMap = { '1': 1, '7': 7, '15': 15, '30': 30 };
        const days = daysMap[String(A.state.filters.days)] || 7;
        try {
          const r = await A.api('/assistant/ask', { method: 'POST', body: { question: q, days, useAI: chat.useAI && aiOn } });
          chat.messages.pop();
          chat.messages.push({ role: 'bot', answer: r.answer, sources: r.sources || [], mode: r.mode, intent: r.intent, window: r.window });
        } catch (e) {
          chat.messages.pop();
          chat.messages.push({ role: 'bot', answer: `متأسفانه در پردازش پرسش خطایی رخ داد: ${e.message}`, sources: [], mode: 'local', intent: 'error' });
        }
        chat.busy = false; repaint();
      }
      view.querySelector('#chatSend').addEventListener('click', () => send(input.value));
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); } });
      view.querySelectorAll('#suggestBox [data-q]').forEach(b => b.addEventListener('click', () => send(b.dataset.q)));
      view.querySelector('#chatClear').addEventListener('click', () => { chat.messages = [chat.messages[0]].filter(Boolean); repaint(); A.toast('گفت‌وگو پاک شد.', 'ok', 1500); });
      scrollBottom();
    }
  });

  /* ============================== مدیریت منابع و رصد ============================ */
  const STATUS_META = {
    ok: ['فعال / در دسترس', 'b-green'], limited: ['دسترسی محدود', 'b-amber'], error: ['خطا در دسترسی', 'b-red'], blocked: ['مسدود', 'b-red'],
    pending: ['بررسی‌نشده', 'b-gray'], discovered: ['خودکشف از جست‌وجو', 'b-blue']
  };
  function srcStatusBadge(status) { const [t, c] = STATUS_META[status] || [status || 'نامشخص', 'b-gray']; return `<span class="badge ${c}">${esc(t)}</span>`; }

  function sourceFormModal(src, onSaved) {
    const isEdit = Boolean(src && src.id);
    const s = src || {};
    const kind = s.kind || 'news_site'; const scope = s.scope || 'national';
    const provOpts = `<option value="">— بدون استان (سراسری) —</option>` + (A.meta.allProvinces || []).map(p => `<option value="${esc(p)}" ${s.province === p ? 'selected' : ''}>${esc(p)}</option>`).join('');
    const kinds = [['news_agency', 'خبرگزاری'], ['newspaper', 'روزنامه'], ['news_site', 'پایگاه خبری'], ['local', 'رسانه استانی/محلی'], ['other', 'سایر']];
    A.modal({
      title: isEdit ? `ویرایش منبع: ${s.name || ''}` : 'افزودن منبع خبری جدید',
      wide: true,
      body: `<div class="form-grid">
        <label class="field"><span>نام منبع *</span><input type="text" id="srcName" value="${esc(s.name || '')}" placeholder="مثلاً: پایگاه خبری مثال"></label>
        <label class="field"><span>نوع رسانه</span><select id="srcKind">${kinds.map(([k, v]) => `<option value="${k}" ${kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="field"><span>گستره</span><select id="srcScope"><option value="national" ${scope === 'national' ? 'selected' : ''}>سراسری</option><option value="local" ${scope === 'local' ? 'selected' : ''}>استانی/محلی</option></select></label>
        <label class="field"><span>استان (برای رسانه استانی)</span><select id="srcProvince">${provOpts}</select></label>
        <label class="field"><span>آدرس پایگاه خبری (Base URL)</span><input type="url" id="srcBase" value="${esc(s.base_url || '')}" placeholder="https://example.ir" dir="ltr"></label>
        <label class="field"><span>آدرس فید RSS (اختیاری)</span><input type="url" id="srcFeed" value="${esc(s.feed_url || '')}" placeholder="https://example.ir/rss" dir="ltr"></label>
        <label class="field full"><span>دامنه‌ها (با کاما جدا کنید)</span><input type="text" id="srcDomains" value="${esc((s.domains || []).join(', '))}" placeholder="example.ir, news.example.ir" dir="ltr"><span class="fh">اخبار این دامنه‌ها از جست‌وجوی خبری و فید دریافت و به این منبع نسبت داده می‌شود. اگر خالی باشد از دامنه آدرس پایگاه استفاده می‌شود.</span></label>
        <label class="field full"><span>یادداشت</span><textarea id="srcNotes" rows="2">${esc(s.notes || '')}</textarea></label>
      </div>
      <div class="toolbar" style="margin-top:12px;justify-content:flex-end">
        <button class="btn btn-ghost" id="srcCancel" type="button">انصراف</button>
        <button class="btn btn-primary" id="srcSave" type="button">${isEdit ? 'ذخیره تغییرات' : 'افزودن منبع'}</button>
      </div>`,
      onMount(el) {
        el.querySelector('#srcCancel').onclick = A.closeModal;
        el.querySelector('#srcSave').onclick = async () => {
          const payload = {
            name: el.querySelector('#srcName').value.trim(), kind: el.querySelector('#srcKind').value, scope: el.querySelector('#srcScope').value,
            province: el.querySelector('#srcProvince').value, base_url: el.querySelector('#srcBase').value.trim(), feed_url: el.querySelector('#srcFeed').value.trim(),
            domains: el.querySelector('#srcDomains').value, notes: el.querySelector('#srcNotes').value.trim()
          };
          if (!payload.name) { A.toast('نام منبع الزامی است.', 'warn'); return; }
          if (!payload.base_url && !payload.feed_url) { A.toast('حداقل یکی از آدرس پایگاه یا فید RSS لازم است.', 'warn'); return; }
          const btn = el.querySelector('#srcSave'); btn.disabled = true; btn.textContent = 'در حال ذخیره…';
          try {
            const r = isEdit ? await A.api(`/sources/${s.id}`, { method: 'PUT', body: payload }) : await A.api('/sources', { method: 'POST', body: payload });
            A.toast(r.message || 'منبع ذخیره شد.', 'ok'); A.closeModal();
            await A.loadMeta().catch(() => {}); if (onSaved) await onSaved();
          } catch (e) { A.toast(e.message, 'err'); btn.disabled = false; btn.textContent = isEdit ? 'ذخیره تغییرات' : 'افزودن منبع'; }
        };
      }
    });
  }

  A.registerPage('sources', {
    title: 'مدیریت منابع و رصد',
    crumb: 'افزودن/ویرایش منابع، سلامت دسترسی، اجرای رصد خبری، بازتحلیل و خوشه‌بندی',
    async render(view) {
      const data = await A.api('/sources');
      const health = data.health || {};
      const status = await A.api('/ingest/status').catch(() => ({}));
      const runs = await A.api('/ingest/runs').catch(() => ({ runs: [] }));
      const sources = data.sources || [];
      const last = status.lastRun || null;
      const st = status.state || {};
      const counts = { ok: 0, limited: 0, error: 0, pending: 0, discovered: 0, disabled: 0, other: 0 };
      for (const s of sources) { if (!s.enabled) counts.disabled++; else if (counts[s.status] !== undefined) counts[s.status]++; else counts.other++; }
      const healthPct = health.total ? Math.round((health.done / health.total) * 100) : 0;
      const lastResult = st.lastResult || null;

      view.innerHTML = `
        <div class="page-head">
          <div><h2>مدیریت منابع خبری و عملیات رصد</h2><div class="sub">${fa(sources.length)} منبع ثبت‌شده (${fa(counts.ok)} فعال/در دسترس، ${fa(counts.limited)} محدود، ${fa(counts.error)} خطا، ${fa(counts.pending)} بررسی‌نشده، ${fa(counts.discovered)} خودکشف) ${status.lastIngestAt ? `• آخرین رصد: ${esc(faDate(status.lastIngestAt))}` : '• هنوز رصدی اجرا نشده'}</div></div>
          <div class="page-actions">
            <button class="btn btn-primary btn-sm" id="srcIngest">📡 رصد خبری جدید</button>
            <button class="btn btn-outline btn-sm" id="srcHealth">🩺 بررسی سلامت همه منابع</button>
            <button class="btn btn-outline btn-sm" id="btnAddSource">➕ افزودن منبع</button>
            <button class="btn btn-ghost btn-sm" id="srcReanalyze" title="بازتحلیل همه اخبار با موتور محلی قواعد زبانی (فیلدهای اصلاح‌شده دستی حفظ می‌شوند)">♻ بازتحلیل همه</button>
            <button class="btn btn-ghost btn-sm" id="srcRecluster" title="بازسازی خوشه‌ها و وضعیت خبری">🔗 بازخوشه‌بندی</button>
          </div>
        </div>

        <div class="grid g-4 mb">
          <div class="card kpi accent"><div class="k-label">وضعیت آخرین رصد</div><div class="k-value" style="font-size:16px">${st.running ? 'در حال اجرا…' : (last ? ({ completed: 'با موفقیت پایان یافت', done: 'پایان یافت', failed: 'با خطا مواجه شد', running: 'ناتمام' }[last.status] || last.status) : 'بدون سابقه')}</div><div class="k-sub">${last ? `شروع: ${esc(faDate(last.started_at))} • پایان: ${esc(faDate(last.finished_at))}` : 'برای دریافت اخبار، «رصد خبری جدید» را بزنید'}</div></div>
          <div class="card kpi"><div class="k-label">خبر جدید / به‌روزرسانی در آخرین رصد</div><div class="k-value">${fa(last ? last.new_count : 0)} <span class="small muted" style="font-weight:400">/ ${fa(last ? last.updated_count : 0)}</span></div><div class="k-sub">کشف‌شده: ${fa(last ? last.discovered_count : 0)} • بررسی‌شده: ${fa(last ? last.fetched_count : 0)} • مرتبط: ${fa(last ? last.relevant_count : 0)}</div></div>
          <div class="card kpi"><div class="k-label">سلامت منابع (آخرین بررسی)</div><div class="k-value">${health.running ? `${fa(health.done)} / ${fa(health.total)}` : fa(counts.ok + counts.discovered)} <span class="small muted" style="font-weight:400">از ${fa(sources.filter(s => s.enabled).length)} فعال</span></div><div class="k-sub">${health.running ? `در حال بررسی… ${fa(healthPct)}٪` : (health.finishedAt ? `پایان: ${esc(faDate(health.finishedAt))}` : 'بررسی سلامت هنوز اجرا نشده است')}</div>${health.running ? `<div class="bar" style="margin-top:6px"><i style="width:${healthPct}%"></i></div>` : ''}</div>
          <div class="card kpi"><div class="k-label">آخرین نتیجه رصد</div><div class="k-value" style="font-size:15px">${lastResult ? `خوشه‌ها: ${fa(lastResult.clustered_count || 0)}` : (last ? `خوشه‌ها: ${fa(last.clustered_count || 0)}` : '—')}</div><div class="k-sub">${st.running ? `مرحله: ${esc({ discover: 'کشف اخبار', fetch: 'دریافت و تحلیل', cluster: 'خوشه‌بندی', finalize: 'جمع‌بندی' }[st.phase] || st.phase || '')}` : 'وضعیت هوش مصنوعی: ' + (status.ai && status.ai.configured ? 'DeepSeek فعال' : 'تحلیلگر محلی')}</div></div>
        </div>
        ${last && last.errors && last.errors.length ? `<div class="error-block mb"><b>خطاهای ثبت‌شده در آخرین رصد (${fa(last.errors.length)} مورد):</b><ul style="margin:6px 0 0">${last.errors.slice(0, 6).map(e => `<li>${esc(typeof e === 'string' ? e : (e.message || JSON.stringify(e)))}</li>`).join('')}</ul></div>` : ''}

        <div class="card mb"><div class="card-head"><h3>📚 منابع خبری (${fa(sources.length)})</h3><span class="hint">منابع دارای فید RSS از فید و جست‌وجوی خبری دریافت می‌شوند؛ منابع بدون فید از طریق جست‌وجوی خبری (Bing News) و دریافت صفحه اصل خبر کشف می‌شوند.</span></div>
          <div class="card-body">
            <div class="grid g-2">
              ${sources.map(s => `<div class="src-card ${s.enabled ? '' : 'disabled'}">
                <div class="src-top">
                  <div style="min-width:0"><div class="src-name">${esc(s.name)} ${s.enabled ? '' : badge('غیرفعال', 'b-gray')}</div>
                    <div class="src-meta">${badge(s.kind_label || s.kind || '', 'b-navy')} ${badge(s.scope_label || '', 'b-gray')} ${s.province ? `<span>📍 ${esc(s.province)}</span>` : ''}</div></div>
                  ${srcStatusBadge(s.status)}
                </div>
                <div class="badges">${(s.domains || []).map(d => `<span class="chip ltr">${esc(d)}</span>`).join('') || '<span class="muted small">بدون دامنه ثبت‌شده</span>'}</div>
                <div class="src-note">${esc(s.status_note || 'وضعیت این منبع هنوز بررسی نشده است.')}</div>
                ${s.last_error ? `<div class="small" style="color:var(--red)">آخرین خطا: <span class="ltr">${esc(s.last_error)}</span></div>` : ''}
                <div class="src-meta">
                  <span>📰 ${fa(s.articles_count || 0)} خبر (${fa(s.relevant_count || 0)} مرتبط)</span>
                  ${s.last_article_at ? `<span>🕒 آخرین خبر: ${esc(faDate(s.last_article_at, false))}</span>` : ''}
                  ${s.last_checked_at ? `<span>🩺 آخرین بررسی: ${esc(faDate(s.last_checked_at, false))}</span>` : ''}
                </div>
                ${(s.base_url || s.feed_url) ? `<div class="small ltr" style="text-align:left;word-break:break-all">${s.feed_url ? `<a href="${esc(s.feed_url)}" target="_blank" rel="noopener noreferrer">RSS: ${esc(s.feed_url)}</a>` : ''}${s.feed_url && s.base_url ? ' • ' : ''}${s.base_url ? `<a href="${esc(s.base_url)}" target="_blank" rel="noopener noreferrer">${esc(s.base_url)}</a>` : ''}</div>` : ''}
                <div class="src-actions">
                  ${Number(s.articles_count) > 0 ? `<a class="btn btn-ghost btn-xs" href="#/outlet/${s.id}">اخبار رسانه ←</a>` : ''}
                  <button class="btn btn-outline btn-xs" type="button" data-check-src="${s.id}">🩺 بررسی سلامت</button>
                  <button class="btn btn-ghost btn-xs" type="button" data-edit-src="${s.id}">✎ ویرایش</button>
                  <button class="btn btn-ghost btn-xs" type="button" data-toggle-src="${s.id}">${s.enabled ? '⏸ غیرفعال‌کردن' : '▶ فعال‌کردن'}</button>
                  ${Number(s.articles_count) === 0 ? `<button class="btn btn-ghost btn-xs" type="button" data-del-src="${s.id}" style="color:var(--red)">🗑 حذف</button>` : `<span class="small muted" title="منابع دارای خبر برای حفظ سابقه قابل حذف نیستند؛ می‌توانید آن‌ها را غیرفعال کنید.">🔒 حفظ سابقه</span>`}
                </div>
              </div>`).join('') || empty('هنوز منبعی ثبت نشده است.', '⚙️')}
            </div>
          </div>
        </div>

        <div class="grid g-2">
          <div class="card"><div class="card-head"><h3>🗂️ تاریخچه رصدهای اخیر</h3></div><div class="card-body flush"><div class="table-wrap"><table class="tbl data-table-compact">
            <thead><tr><th>#</th><th>زمان شروع</th><th>وضعیت</th><th>منبع اجرا</th><th>کشف‌شده</th><th>جدید</th><th>به‌روزرسانی</th><th>مرتبط</th><th>خوشه</th><th>خطا</th></tr></thead>
            <tbody>${(runs.runs || []).map(r => `<tr><td>${fa(r.id)}</td><td class="small">${esc(faDate(r.started_at))}</td><td>${badge({ completed: 'موفق', done: 'پایان‌یافته', failed: 'خطا', running: 'در حال اجرا' }[r.status] || r.status, r.status === 'failed' ? 'b-red' : r.status === 'running' ? 'b-blue' : 'b-green')}</td><td class="small">${esc({ manual: 'دستی', schedule: 'زمان‌بند', cli: 'خط فرمان', startup: 'راه‌اندازی سرور' }[r.triggered_by] || r.triggered_by || '—')}</td><td>${fa(r.discovered_count || 0)}</td><td>${fa(r.new_count || 0)}</td><td>${fa(r.updated_count || 0)}</td><td>${fa(r.relevant_count || 0)}</td><td>${fa(r.clustered_count || 0)}</td><td>${fa((r.errors || []).length)}</td></tr>`).join('') || `<tr><td colspan="10">${empty('هنوز رصدی اجرا نشده است. با دکمه «رصد خبری جدید» شروع کنید.', '📡')}</td></tr>`}</tbody>
          </table></div></div></div>
          <div class="card"><div class="card-head"><h3>🩺 وضعیت سلامت منابع (آخرین بررسی)</h3><span class="hint">${health.running ? 'در حال بررسی…' : (health.results ? `${fa(health.results.length)} نتیجه` : 'بدون نتیجه')}</span></div>
            <div class="card-body flush"><div class="table-wrap"><table class="tbl data-table-compact">
              <thead><tr><th>منبع</th><th>وضعیت</th><th>توضیح</th></tr></thead>
              <tbody>${(health.results || []).length ? health.results.map(r => `<tr><td><b>${esc(r.name)}</b></td><td>${srcStatusBadge(r.status)}</td><td class="small">${esc(r.note || '')}</td></tr>`).join('') : `<tr><td colspan="3">${empty('هنوز بررسی سلامتی اجرا نشده است. دکمه «بررسی سلامت همه منابع» را بزنید.', '🩺')}</td></tr>`}</tbody>
            </table></div></div></div>
        </div>

        <div class="note mt"><b>یادداشت روش‌شناسی منابع:</b> این سامانه اخبار را از دو مسیر واقعی کشف می‌کند: (۱) فیدهای RSS/Atom منابع دارای فید، و (۲) جست‌وجوی خبری Bing News با ۵۷ پرس‌وجوی موضوعی (اشتغال، کارآفرینی، توانمندسازی، وام، نیروگاه خورشیدی، مهارت‌آموزی و…). سپس صفحه اصل خبر برای استخراج متن کامل، نویسنده و تاریخ انتشار دریافت می‌شود. برخی رسانه‌ها ممکن است فید فعال نداشته باشند یا دریافت صفحه آن‌ها با محدودیت ربات/چالش امنیتی مواجه شود؛ چنین مواردی به‌صورت صریح با وضعیت و توضیح نمایش داده می‌شوند و اخبارشان در صورت کشف از مسیر جست‌وجو، صرفاً با عنوان/خلاصه واقعی و برچسب «فقط عنوان/خلاصه» تحلیل می‌شود. سامانه هیچ خبر، آمار یا پیوند ساختگی تولید نمی‌کند و زمان انتشار (نوشته رسانه) از زمان گردآوری در سامانه جدا نگهداری می‌شود.</div>
      `;

      // ---------- actions ----------
      const byId = (id) => sources.find(s => s.id === Number(id));
      view.querySelectorAll('[data-edit-src]').forEach(b => b.addEventListener('click', () => sourceFormModal(byId(b.dataset.editSrc), () => A.refresh({ keepScroll: true, silent: true }))));
      view.querySelectorAll('[data-toggle-src]').forEach(b => b.addEventListener('click', async () => {
        const s = byId(b.dataset.toggleSrc); if (!s) return;
        try { const r = await A.api(`/sources/${s.id}`, { method: 'PUT', body: { name: s.name, enabled: !s.enabled ? 1 : 0 } }); A.toast(r.message || 'وضعیت منبع تغییر کرد.', 'ok'); await A.loadMeta().catch(() => {}); A.refresh({ keepScroll: true, silent: true }); }
        catch (e) { A.toast(e.message, 'err'); }
      }));
      view.querySelectorAll('[data-del-src]').forEach(b => b.addEventListener('click', async () => {
        const s = byId(b.dataset.delSrc); if (!s) return;
        const ok = await A.confirm(`منبع «${s.name}» حذف شود؟ این عملیات فقط برای منابع بدون خبر امکان‌پذیر است.`, 'حذف منبع');
        if (!ok) return;
        try { const r = await A.api(`/sources/${s.id}`, { method: 'DELETE' }); A.toast(r.message || 'منبع حذف شد.', 'ok'); await A.loadMeta().catch(() => {}); A.refresh({ keepScroll: true, silent: true }); }
        catch (e) { A.toast(e.message, 'err'); }
      }));
      view.querySelectorAll('[data-check-src]').forEach(b => b.addEventListener('click', async () => {
        try { const r = await A.api('/sources/health', { method: 'POST', body: { ids: [Number(b.dataset.checkSrc)] } }); A.toast(r.message || 'بررسی سلامت این منبع آغاز شد…', 'ok'); pollHealth(view); }
        catch (e) { A.toast(e.message, 'err'); }
      }));
      view.querySelector('#srcHealth').addEventListener('click', async () => {
        try { const r = await A.api('/sources/health', { method: 'POST', body: {} }); if (!r.started) { A.toast(r.message || 'بررسی سلامت هم‌اکنون در حال اجراست.', 'warn'); } else A.toast('بررسی سلامت همه منابع آغاز شد…', 'ok'); pollHealth(view); }
        catch (e) { A.toast(e.message, 'err'); }
      });
      view.querySelector('#srcIngest').addEventListener('click', async () => { await A.startIngest(); });
      view.querySelector('#btnAddSource').addEventListener('click', () => sourceFormModal(null, () => A.refresh({ keepScroll: true, silent: true })));
      view.querySelector('#srcReanalyze').addEventListener('click', async (e) => {
        const btn = e.currentTarget; btn.disabled = true; const old = btn.textContent; btn.textContent = 'در حال بازتحلیل…';
        try { const r = await A.api('/ingest/reanalyze', { method: 'POST', body: {} }); A.toast(`بازتحلیل ${fa(r.total || 0)} خبر با موتور محلی انجام شد.`, 'ok'); A.refresh({ keepScroll: true, silent: true }); }
        catch (err) { A.toast(err.message, 'err'); btn.disabled = false; btn.textContent = old; }
      });
      view.querySelector('#srcRecluster').addEventListener('click', async (e) => {
        const btn = e.currentTarget; btn.disabled = true; const old = btn.textContent; btn.textContent = 'در حال بازخوشه‌بندی…';
        try { const r = await A.api('/ingest/recluster', { method: 'POST', body: {} }); A.toast(`خوشه‌بندی بازسازی شد: ${fa(r.clusters || 0)} خوشه برای ${fa(r.articles || 0)} خبر.`, 'ok'); A.refresh({ keepScroll: true, silent: true }); }
        catch (err) { A.toast(err.message, 'err'); btn.disabled = false; btn.textContent = old; }
      });
    }
  });

  let healthPolling = false;
  async function pollHealth(view) {
    if (healthPolling) return; healthPolling = true;
    const tick = async () => {
      try {
        const h = await A.api('/sources/health/status');
        const box = document.querySelector('#ingestBanner');
        if (h.running) {
          if (box) { box.hidden = false; box.className = 'ingest-banner'; box.dataset.keep = '1'; const pct = h.total ? Math.round(h.done / h.total * 100) : 0; box.innerHTML = `<div class="spinner" style="width:18px;height:18px;border-width:2px;margin:0"></div><div><b>بررسی سلامت منابع در حال اجراست…</b> <span class="small">${fa(h.done)} از ${fa(h.total)} منبع بررسی شد</span></div><div class="progress"><i style="width:${Math.max(5, pct)}%"></i></div>`; }
          setTimeout(tick, 2500);
        } else {
          healthPolling = false;
          if (box && box.dataset.health === '1') { box.hidden = true; box.dataset.keep = '0'; box.dataset.health = ''; }
          A.toast('بررسی سلامت منابع پایان یافت.', 'ok', 2500);
          if (A.currentRoute === 'sources') A.refresh({ keepScroll: true, silent: true });
        }
      } catch { healthPolling = false; }
    };
    tick();
  }
})();
