/* 攻略区（Supabase 共享）：期切换 / 上传表单 / 图片 / 条目列表
   依赖：public.periods、public.guides、storage 桶 guide-images（见 攻略区-建表.sql） */
const SB = {
  url: 'https://yggxpbdhtkbtplotwwyb.supabase.co',
  key: 'sb_publishable_QZl91p6Ya1jNyNvH1PY7LA_gsPevfVe'
};
const sbState = { periods: [], guides: [], 期: '', loading: false, error: '', 上传中: false, 提示: '', adminPass: (typeof localStorage !== 'undefined' && localStorage.getItem('aola_admin_pass')) || '' };

async function sbReq(path, opt = {}) {
  const r = await fetch(SB.url + path, {
    ...opt,
    headers: {
      apikey: SB.key,
      Authorization: 'Bearer ' + SB.key,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(opt.headers || {})
    }
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(txt || ('HTTP ' + r.status));
  return txt ? JSON.parse(txt) : null;
}

async function sbLoad() {
  if (typeof fetch !== 'function') return;
  sbState.loading = true; sbState.error = '';
  try {
    const [periods, guides] = await Promise.all([
      sbReq('/rest/v1/periods?select=*&order=created_at.asc'),
      sbReq('/rest/v1/guides?select=*&order=created_at.desc&limit=500')
    ]);
    sbState.periods = periods || [];
    sbState.guides = guides || [];
    const cur = sbState.periods.find(p => p.is_current);
    if (!sbState.期) sbState.期 = cur ? cur.name : (sbState.periods[0] || {}).name || '';
  } catch (e) {
    sbState.error = String(e.message || e);
  }
  sbState.loading = false;
  try { renderGuideArea(); } catch (e) { }
}

async function sbUploadImage(file) {
  const name = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + (file.name.split('.').pop() || 'png');
  const r = await fetch(SB.url + '/storage/v1/object/guide-images/' + encodeURIComponent(name), {
    method: 'POST',
    headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key, 'Content-Type': file.type || 'image/png', 'x-upsert': 'true' },
    body: file
  });
  if (!r.ok) throw new Error(await r.text());
  return SB.url + '/storage/v1/object/public/guide-images/' + encodeURIComponent(name);
}

function renderGuideArea() {
  const panel = $('guidePanel'), box = $('guide'), sum = $('guideSum');
  if (!panel || !box) return;
  panel.hidden = false;
  const st = sbState;
  if (sum) sum.textContent = st.error ? '　（需要先建表）' : `　${st.periods.length} 期 · ${st.guides.length} 条`;

  if (st.error) {
    box.innerHTML = `<div class="gempty">
      <b>攻略区还没初始化</b><br>
      到 Supabase 后台 → SQL Editor，粘贴运行 <b>攻略区-建表.sql</b> 里的内容，然后刷新本页。<br>
      <span style="color:var(--dimmer)">错误：${esc(st.error.slice(0, 160))}</span>
    </div>`;
    return;
  }

  const periods = st.periods;
  const cur = st.期 || (periods[0] && periods[0].name) || '';
  const curPeriod = periods.find(p => p.name === cur);
  const list = st.guides.filter(g => g.period === cur);

  const tabs = periods.map(p => `<button class="gptab${p.name === cur ? ' on' : ''}" data-gp="${esc(p.name)}">${esc(p.name)}${p.is_current ? '　·当前' : ''}</button>`).join('');

  const cards = list.length ? list.map(g => `<div class="gcard">
      ${g.image_url ? `<a class="gimg" href="${esc(g.image_url)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(g.image_url)}" alt="${esc(g.boss || '攻略图')}"></a>` : ''}
      <div class="gbody">
        <div class="gboss">${st.adminPass ? `<button class="gdel" data-del="${g.id}" title="删除这条">✕</button>` : ''}${esc(g.boss || '（未填 BOSS）')}</div>
        <div class="gmeta">${esc(g.author || '匿名')} · ${new Date(g.created_at).toLocaleString('zh-CN')}</div>
      </div>
    </div>`).join('') : '<div class="gempty">这一期还没有攻略，点上面的「上传攻略」当第一个。</div>';

  box.innerHTML = `
    <div class="gptabs">
      ${tabs || '<span class="multi">还没有期，先新建一期：</span>'}
      <span style="flex:1"></span>
      <input id="gNewPeriod" placeholder="期名，如 11.20" style="width:120px">
      <button class="gbtn2" id="gNewPeriodBtn">新建一期</button>
      ${cur ? `<button class="gbtn2" id="gSetCurrent">把「${esc(cur)}」设为当前</button>` : ''}
      ${cur && st.adminPass ? `<button class="gbtn2 danger" id="gDelPeriod">删除本期</button>` : ''}
      <button class="gbtn2" id="gAdminBtn">${st.adminPass ? '管理员：已登录' : '管理员登录'}</button>
    </div>
    ${st.提示 ? `<div class="gmsg">${esc(st.提示)}</div>` : ''}
    ${curPeriod && curPeriod.note ? `<p class="multi" style="margin:4px 0 8px">本期说明：${esc(curPeriod.note)}</p>` : ''}

    <details class="gform" ${list.length ? '' : 'open'}>
      <summary>上传攻略（任何人都能传，可带截图）</summary>
      <div class="gformgrid">
        <label>期<input id="gPeriod" value="${esc(cur)}" placeholder="11.13"></label>
        <label>BOSS 名称<input id="gBoss" placeholder="如：雄·暗龙 / 雌·龙永恒"></label>
        <label>截图（可选）<input id="gImage" type="file" accept="image/*"></label>
        <label>昵称（可选）<input id="gAuthor" placeholder="可留空"></label>
      </div>
      <div style="display:flex;gap:8px;align-items:center;margin-top:8px">
        <button class="gbtn2 primary" id="gSubmit">${st.上传中 ? '上传中…' : '提交到攻略区'}</button>
        <span id="gMsg" class="multi">${esc(st.提示 || '')}</span>
      </div>
    </details>

    <div class="glist">${cards}</div>`;

  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  box.querySelectorAll('.gptab').forEach(b => b.addEventListener('click', () => { sbState.期 = b.dataset.gp; renderGuideArea(); }));
  on('gNewPeriodBtn', 'click', async () => {
    const el = $('gNewPeriod');
    const name = ((el && el.value) || '').trim();
    if (!name) { sbState.提示 = '✘ 先填期名（如 11.20）'; renderGuideArea(); return; }
    try {
      await sbReq('/rest/v1/periods', { method: 'POST', body: JSON.stringify([{ name, is_current: false }]) });
      sbState.期 = name;
      sbState.提示 = '✔ 已新建「' + name + '」';
      await sbLoad();
    } catch (e) {
      const msg = String(e.message || e);
      sbState.提示 = /duplicate|unique/i.test(msg) ? '✘ 这个期已经存在' : '✘ 新建失败：' + msg.slice(0, 100);
      renderGuideArea();
    }
  });
  on('gSetCurrent', 'click', async () => {
    try {
      await sbReq('/rest/v1/periods?id=gte.0', { method: 'PATCH', body: JSON.stringify({ is_current: false }) });
      await sbReq('/rest/v1/periods?name=eq.' + encodeURIComponent(cur), { method: 'PATCH', body: JSON.stringify({ is_current: true }) });
      sbState.提示 = '✔ 已把「' + cur + '」设为当前';
      await sbLoad();
    } catch (e) {
      sbState.提示 = '✘ 设置失败：' + String(e.message || e).slice(0, 100);
      renderGuideArea();
    }
  });
  on('gAdminBtn', 'click', () => {
    if (sbState.adminPass) {
      if (confirm('退出管理员模式？')) {
        sbState.adminPass = '';
        try { localStorage.removeItem('aola_admin_pass'); } catch (e) { }
        renderGuideArea();
      }
      return;
    }
    const p = prompt('输入管理员密码：');
    if (!p) return;
    sbState.adminPass = p;
    try { localStorage.setItem('aola_admin_pass', p); } catch (e) { }
    renderGuideArea();
  });
  if (box.querySelectorAll) box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async ev => {
    ev.stopPropagation();
    if (!confirm('删除这条攻略？')) return;
    try {
      await sbReq('/rest/v1/rpc/guide_delete', { method: 'POST', body: JSON.stringify({ p_id: +b.dataset.del, p_pass: sbState.adminPass }) });
      await sbLoad();
    } catch (e) {
      alert('删除失败：' + String(e.message || e).slice(0, 140));
      if (/密码/.test(String(e.message))) { sbState.adminPass = ''; try { localStorage.removeItem('aola_admin_pass'); } catch (err) { } }
      renderGuideArea();
    }
  }));
  on('gDelPeriod', 'click', async () => {
    if (!confirm('删除「' + cur + '」这一期及其中所有攻略？')) return;
    try {
      await sbReq('/rest/v1/rpc/period_delete', { method: 'POST', body: JSON.stringify({ p_name: cur, p_pass: sbState.adminPass }) });
      sbState.期 = '';
      await sbLoad();
    } catch (e) {
      alert('删除失败：' + String(e.message || e).slice(0, 140));
      if (/密码/.test(String(e.message))) { sbState.adminPass = ''; try { localStorage.removeItem('aola_admin_pass'); } catch (err) { } }
      renderGuideArea();
    }
  });
  on('gSubmit', 'click', async () => {
    if (sbState.上传中) return;
    const val = id => (($(id) || {}).value || '').trim();
    /* 先读完所有输入，再重渲染（否则表单被重建、内容丢失） */
    const period = val('gPeriod') || cur;
    const boss = val('gBoss');
    const author = val('gAuthor');
    const f = ($('gImage') || {}).files && $('gImage').files[0];
    if (!period) { sbState.提示 = '✘ 先填期'; renderGuideArea(); return; }
    if (!boss) { sbState.提示 = '✘ 请填 BOSS 名称'; renderGuideArea(); return; }
    sbState.上传中 = true; sbState.提示 = ''; renderGuideArea();
    try {
      await sbReq('/rest/v1/periods', { method: 'POST', body: JSON.stringify([{ name: period }]) }).catch(() => null); // 期不存在时自动建
      let image_url = '';
      if (f) image_url = await sbUploadImage(f);
      await sbReq('/rest/v1/guides', {
        method: 'POST',
        body: JSON.stringify([{ period, boss, image_url, author }])
      });
      sbState.提示 = '✔ 提交成功';
      sbState.期 = period;
      await sbLoad();
    } catch (e) {
      sbState.提示 = '✘ ' + String(e.message || e).slice(0, 120);
      renderGuideArea();
    } finally {
      sbState.上传中 = false;
      renderGuideArea();
    }
  });
}

/* 自启动：等页面就绪后加载共享攻略区 */
(function () {
  if (typeof document === 'undefined' || typeof setTimeout === 'undefined') return;
  const start = () => { try { sbLoad(); } catch (e) { } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 0));
  else setTimeout(start, 0);
})();
