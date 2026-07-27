(() => {
  const $ = (id) => document.getElementById(id);
  const left = document.querySelector('main > section');
  const projectCard = $('title').closest('.card');
  const roughCard = $('roughMediaList').closest('.card');
  const mainCard = $('mainVideo').closest('.card');
  const brollCard = $('brollList').closest('.card');
  const keywordCard = $('keywordList').closest('.card');
  const previewCard = $('startSec').closest('.card');
  const renderActions = $('validate').closest('.actions');
  const draftKey = 'laodeng-video-console-v2-draft';

  const root = document.createElement('div');
  root.id = 'wizardRoot';
  const nav = document.createElement('div');
  nav.className = 'wizard-nav';
  const steps = [
    ['项目与粗剪', '导入口播，完成文字粗剪与合并'],
    ['字幕校对', '识别或导入字幕，人工确认'],
    ['画面素材', '添加图片、视频和 B-roll'],
    ['关键词样式', '设置需要强调的关键词'],
    ['预览导出', '快速预览并检查最终画面'],
  ];
  const panels = steps.map((step, index) => {
    const tab = document.createElement('button');
    tab.type = 'button'; tab.className = 'wizard-tab'; tab.textContent = `${index + 1}. ${step[0]}`;
    tab.onclick = () => goTo(index);
    nav.appendChild(tab);
    const panel = document.createElement('div');
    panel.className = 'wizard-panel';
    panel.innerHTML = `<div class="wizard-note"><strong>${index + 1}. ${step[0]}</strong><br>${step[1]}</div>`;
    root.appendChild(panel);
    return panel;
  });
  root.insertBefore(nav, root.firstChild);
  left.insertBefore(root, left.firstChild);

  panels[0].append(projectCard, roughCard);
  panels[1].append(mainCard);
  panels[2].append(brollCard);
  panels[3].append(keywordCard);
  panels[4].append(previewCard, renderActions);
  panels.forEach((panel) => {
    const message = document.createElement('div');
    message.className = 'wizard-message';
    message.style.display = 'none';
    panel.insertBefore(message, panel.children[1]);
  });

  const master = $('master');
  const masterWrap = master.parentElement;
  masterWrap.querySelector('label').textContent = '正式导出画质';
  previewCard.querySelector('.grid').appendChild(masterWrap);
  const projectIdWrap = $('projectId').parentElement;
  projectIdWrap.style.display = 'none';
  projectCard.querySelector('h2').textContent = '项目名称';

  const mainVideo = $('mainVideo');
  const advanced = document.createElement('details');
  advanced.className = 'advanced-wrap';
  advanced.innerHTML = '<summary>高级选项：查看或手动更换主视频、旁白音频</summary><div class="advanced-content" style="margin-top:10px"></div>';
  const advancedContent = advanced.querySelector('.advanced-content');
  const mainLabel = mainVideo.previousElementSibling;
  advancedContent.append(mainLabel, mainVideo);
  const audio = $('audioFile');
  advancedContent.append(audio.previousElementSibling, audio, $('showAvatar').parentElement);
  mainCard.insertBefore(advanced, $('subtitleFile').previousElementSibling);
  mainCard.querySelector('h2').textContent = '第2步：字幕校对';

  const subtitleLabel = $('subtitleFile').previousElementSibling;
  subtitleLabel.textContent = '已有SRT字幕（可选；没有就点语音识别）';
  $('subtitleEditor').placeholder = '字幕生成后在这里校对文字，确认后才能进入预览。';
  brollCard.querySelector('h2').textContent = '画面素材时间与布局';
  keywordCard.querySelector('h2').textContent = '关键词高亮（可选）';
  previewCard.querySelector('h2').textContent = '快速预览';
  $('start').textContent = '生成720P快速预览';
  const exportHint = document.createElement('div');
  exportHint.className = 'hint';
  exportHint.style.gridColumn = '1 / -1';
  exportHint.textContent = '注意：预览时长只控制快速预览；正式导出会渲染整段视频。';
  previewCard.querySelector('.grid').appendChild(exportHint);

  const syncBrollSide = (row) => {
    const layout = row?.querySelector('.br-layout');
    const side = row?.querySelector('.br-side');
    if (!layout || !side) return;
    const fullscreen = layout.value === 'fullscreen';
    if (fullscreen) side.value = 'left';
    side.style.visibility = fullscreen ? 'hidden' : 'visible';
  };
  document.querySelectorAll('#brollList .row').forEach(syncBrollSide);
  $('brollList').addEventListener('change', (event) => { if (event.target.classList.contains('br-layout')) syncBrollSide(event.target.closest('.row')); });
  new MutationObserver(() => document.querySelectorAll('#brollList .row').forEach(syncBrollSide)).observe($('brollList'), { childList: true });

  const addFooter = (panel, index) => {
    const footer = document.createElement('div'); footer.className = 'wizard-footer';
    footer.innerHTML = `${index ? '<button type="button" class="btn secondary wizard-prev">上一步</button>' : '<span></span>'}${index < panels.length - 1 ? '<button type="button" class="btn primary wizard-next">下一步</button>' : '<span></span>'}`;
    footer.querySelector('.wizard-prev')?.addEventListener('click', () => showStep(index - 1));
    footer.querySelector('.wizard-next')?.addEventListener('click', () => goTo(index + 1));
    panel.appendChild(footer);
  };
  panels.forEach(addFooter);

  const logCard = $('log').closest('.card');
  const log = $('log');
  const details = document.createElement('details');
  details.innerHTML = '<summary>查看技术日志（排错时再打开）</summary>';
  details.appendChild(log);
  logCard.querySelector('h2').textContent = '运行信息';
  logCard.appendChild(details);

  document.querySelectorAll('#keywordList .row').forEach((row) => row.remove());
  if (!$('title').value) $('title').value = '我的视频项目';
  if (!$('projectId').value) $('projectId').value = `video-${Date.now()}`;
  $('startSec').value = '0'; $('durationSec').value = '6'; $('previewSize').value = '720';

  const snapshot = () => ({
    step: Number(root.dataset.step || 0),
    fields: Object.fromEntries(['title','projectId','master','mainVideo','mainVideoProxy','audioFile','showAvatar','subtitleFile','subtitleEditor','startSec','durationSec','previewSize','roughMediaList'].map((id) => [id, $(id)?.type === 'checkbox' ? $(id).checked : ($(id)?.value || '')])),
    broll: [...document.querySelectorAll('#brollList .row')].map((row) => ({src:row.querySelector('.br-src').value,startSec:row.querySelector('.br-start').value,endSec:row.querySelector('.br-end').value,layout:row.querySelector('.br-layout').value,side:row.querySelector('.br-side').value})),
    keywords: [...document.querySelectorAll('#keywordList .row')].map((row) => ({text:row.querySelector('.kw-text').value,startSec:row.querySelector('.kw-start').value,durationSec:row.querySelector('.kw-duration').value,position:row.querySelector('.kw-position').value,color:row.querySelector('.kw-color').value})),
  });
  let saveTimer;
  const saveDraft = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => localStorage.setItem(draftKey, JSON.stringify(snapshot())), 250); };
  const restore = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey)); if (!saved) return 0;
      Object.entries(saved.fields || {}).forEach(([id, value]) => { const el=$(id); if(!el)return; if(el.type==='checkbox')el.checked=Boolean(value); else el.value=value; });
      $('brollList').innerHTML=''; (saved.broll || []).forEach(addBroll);
      $('keywordList').innerHTML=''; (saved.keywords || []).forEach(addKeyword);
      return Number(saved.step || 0);
    } catch { return 0; }
  };
  const initialStep = restore();
  root.addEventListener('input', saveDraft); root.addEventListener('change', saveDraft); root.addEventListener('click', () => setTimeout(saveDraft, 50));

  function showStep(index) {
    const safe = Math.max(0, Math.min(panels.length - 1, index));
    root.dataset.step = String(safe);
    panels.forEach((panel, i) => panel.classList.toggle('active', i === safe));
    [...nav.children].forEach((tab, i) => { tab.classList.toggle('active', i === safe); tab.classList.toggle('done', i < safe); });
    saveDraft(); window.scrollTo({ top: 60, behavior: 'smooth' });
  }

  function showMessage(index, text, kind = 'error') {
    const box = panels[index].querySelector('.wizard-message');
    box.textContent = text;
    box.style.display = text ? 'block' : 'none';
    box.style.margin = '0 0 12px'; box.style.padding = '11px 13px'; box.style.borderRadius = '10px';
    box.style.border = `1px solid ${kind === 'success' ? '#285c50' : '#7f3540'}`;
    box.style.background = kind === 'success' ? '#10251f' : '#2a151a';
    box.style.color = kind === 'success' ? '#65efb2' : '#ff9aa5';
  }

  function checkStep(index) {
    if (index === 0) {
      const paths = $('roughMediaList').value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
      if (!paths.length) return { ok: true };
      const cards = [...document.querySelectorAll('.rough-project')];
      if (cards.length !== paths.length) return { ok: false, message: '填写口播路径后，请先点击“载入口播列表”。' };
      const ready = cards.every((item) => /粗剪完成|原片加入/.test(item.querySelector('.rough-status').textContent));
      if (!ready) return { ok: false, message: '还有口播没有完成粗剪，也没有选择“原片加入”。' };
      if (paths.length > 1 && !/合并完成/.test($('roughBatchStatus').textContent)) return { ok: false, message: '多段口播还没有按顺序合并，请先点击合并按钮。' };
    }
    if (index === 1 && !/已确认/.test($('subtitleState').textContent)) return { ok: false, message: '字幕还没有人工确认。请识别或载入字幕，检查后点击“确认字幕”。' };
    if (index === 2) {
      const rows = [...document.querySelectorAll('#brollList .row')];
      for (let i = 0; i < rows.length; i += 1) {
        const src = rows[i].querySelector('.br-src').value.trim();
        const start = Number(rows[i].querySelector('.br-start').value);
        const end = Number(rows[i].querySelector('.br-end').value);
        if (!src) return { ok: false, message: `第 ${i + 1} 条画面素材还没有选择文件。` };
        if (!(end > start)) return { ok: false, message: `第 ${i + 1} 条画面素材需要填写正确的开始和结束时间。` };
      }
      if (!$('mainVideo').value.trim() && !$('audioFile').value.trim() && !rows.length) return { ok: false, message: '还没有主视频、旁白音频或画面素材，暂时无法生成视频。' };
    }
    return { ok: true };
  }

  function goTo(target) {
    const current = Number(root.dataset.step || 0);
    if (target > current) {
      for (let index = current; index < target; index += 1) {
        const result = checkStep(index);
        if (!result.ok) { showStep(index); showMessage(index, result.message); return; }
        showMessage(index, '');
      }
    }
    showStep(target);
  }

  const friendlyError = (message) => {
    if (/mainVideo|pptFile|slides|至少需要/.test(message)) return '还没有可用于生成视频的主画面。请完成粗剪合并，或添加旁白和PPT/B-roll。';
    if (/字幕.*确认|subtitlesReviewed/.test(message)) return '字幕还没有人工确认，请返回第2步完成校对。';
    return message.replace(/mode|hybrid|talking-head|ppt/gi, '视频流程');
  };
  const validateConfig = async () => {
    const response = await fetch('/api/project/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(window.config()) });
    const result = await response.json();
    if (!response.ok) throw new Error((result.errors || [result.error || '配置检查失败']).map(friendlyError).join('；'));
  };
  const originalStart = $('start').onclick;
  $('validate').onclick = async () => {
    try { await validateConfig(); showMessage(4, '检查通过，可以生成预览。', 'success'); }
    catch (error) { showMessage(4, error.message); }
  };
  $('start').onclick = async function () {
    try { await validateConfig(); showMessage(4, '配置正确，正在生成预览……', 'success'); originalStart?.call(this); }
    catch (error) { showMessage(4, error.message); }
  };
  const exportMaster = document.createElement('button');
  exportMaster.type = 'button'; exportMaster.id = 'exportMaster'; exportMaster.className = 'btn primary';
  renderActions.insertBefore(exportMaster, $('cancel'));
  const updateMasterLabel = () => { exportMaster.textContent = `正式导出${$('master').value === '4k' ? '4K' : '2K'}成片`; };
  $('master').addEventListener('change', updateMasterLabel); updateMasterLabel();
  exportMaster.onclick = async () => {
    try {
      await validateConfig();
      const label = $('master').value === '4k' ? '4K' : '2K';
      if (!confirm(`将按${label}渲染完整视频，耗时较长。确认开始吗？`)) return;
      showMessage(4, `正在正式导出${label}成片……`, 'success');
      $('jobState').textContent = '运行中';
      $('output').textContent = `${label}成片正在生成，完成后这里会显示文件路径`;
      exportMaster.disabled = true; $('cancel').disabled = false;
      const result = await post('/api/master', window.config());
      jobId = result.jobId;
      timer = setInterval(async () => {
        const job = await (await fetch('/api/jobs/' + jobId)).json();
        log((job.logs || []).join('\n')); $('jobState').textContent = job.status;
        if (job.output) $('output').textContent = job.output;
        if (job.status !== 'running') { clearInterval(timer); exportMaster.disabled = false; $('cancel').disabled = true; showMessage(4, job.status === 'success' ? `正式成片已导出：${job.output}` : (job.error || '正式导出失败'), job.status === 'success' ? 'success' : 'error'); }
      }, 1000);
    } catch (error) {
      $('jobState').textContent = '错误'; exportMaster.disabled = false; $('cancel').disabled = true;
      showMessage(4, error.message);
    }
  };
  const reconnectMasterJob = async () => {
    try {
      const response = await fetch(`/api/jobs/latest?projectId=${encodeURIComponent($('projectId').value.trim())}&type=master`);
      if (!response.ok) return;
      const job = await response.json();
      $('jobState').textContent = job.status;
      if (job.output) $('output').textContent = job.output;
      if (job.status === 'success') showMessage(4, `正式成片已导出：${job.output}`, 'success');
      if (job.status === 'error') showMessage(4, job.error || '正式导出失败');
    } catch {}
  };
  reconnectMasterJob();
  const previewLabels = { '720': '生成720P快速预览', '1080': '生成1080P预览', '2k': '生成2K预览', '4k': '生成4K预览（较慢）' };
  const updatePreviewLabel = () => { $('start').textContent = previewLabels[$('previewSize').value] || '生成预览'; };
  $('previewSize').addEventListener('change', updatePreviewLabel); updatePreviewLabel();
  const originalLog = window.log;
  window.log = (value) => {
    originalLog?.(value);
    if (String(value || '').startsWith('✕')) showMessage(4, friendlyError(String(value).replace(/^✕\s*/, '')));
  };
  showStep(initialStep);
})();
