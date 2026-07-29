(() => {
  const $ = (id) => document.getElementById(id);
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <h2>第1步：交互式文字粗剪</h2>
    <div class="hint">支持多段口播。每行填写一个视频路径，分别确认删除后，可按顺序合并成唯一主视频。</div>
    <textarea id="roughMediaList" style="margin-top:10px;min-height:90px" placeholder="每行一个视频路径，例如：\nD:/素材/口播01.mp4\nD:/素材/口播02.mp4"></textarea>
    <div class="actions" style="margin-top:10px">
      <button id="roughLoad" type="button" class="btn secondary mini">载入口播列表</button>
      <button id="roughAddCurrent" type="button" class="btn secondary mini">加入当前主视频</button>
      <button id="roughMerge" type="button" class="btn primary mini" disabled>按顺序合并并设为主视频</button>
    </div>
    <div id="roughBatchStatus" class="hint" style="margin-top:10px">尚未载入</div>
    <div id="roughProjects" style="margin-top:10px"></div>`;

  const mainCard = $('mainVideo').closest('.card');
  mainCard.parentElement.insertBefore(card, mainCard);
  const proxyInput = document.createElement('input');
  proxyInput.id = 'mainVideoProxy';
  proxyInput.type = 'hidden';
  mainCard.appendChild(proxyInput);

  let mediaItems = [];
  let outputs = [];
  const api = async (url, body) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '操作失败');
    return result;
  };
  const format = (seconds) => `${Math.floor(seconds / 60)}:${String((seconds % 60).toFixed(2)).padStart(5, '0')}`;
  const fileName = (file) => file.split(/[\\/]/).pop();
  const projectKey = (index) => `${$('projectId').value.trim() || 'project'}-part-${index + 1}`;
  const setMainVideo = (master, proxy = '') => {
    const changed = $('mainVideo').value.trim() !== master;
    $('mainVideo').value = master;
    proxyInput.value = proxy;
    proxyInput.dataset.source = master;
    // 让向导草稿与后续步骤立刻拿到同一份主视频状态。
    $('mainVideo').dispatchEvent(new Event('input', { bubbles: true }));
    $('mainVideo').dispatchEvent(new Event('change', { bubbles: true }));
    if (changed) window.dispatchEvent(new CustomEvent('laodeng:main-video-changed', { detail: { mainVideo: master } }));
  };
  // 用户手动换片段时，旧 720P 代理不能继续沿用，否则会出现“画面是上一段、字幕是这一段”。
  $('mainVideo').addEventListener('input', () => {
    if (proxyInput.dataset.source !== $('mainVideo').value.trim()) {
      proxyInput.value = '';
      proxyInput.dataset.source = '';
    }
  });

  const refreshMerge = () => {
    const ready = mediaItems.length >= 2 && outputs.length === mediaItems.length && outputs.every(Boolean);
    $('roughMerge').disabled = !ready;
    $('roughMerge').style.display = mediaItems.length >= 2 ? '' : 'none';
    if (mediaItems.length === 1) {
      $('roughBatchStatus').textContent = outputs[0]
        ? '单段口播已设为主视频，无需合并，可直接进入下一步。'
        : '单段口播：确认粗剪或选择“无需剪辑，原片加入”后可直接进入下一步。';
      return;
    }
    if (mediaItems.length) $('roughBatchStatus').textContent = `已准备 ${outputs.filter(Boolean).length}/${mediaItems.length} 段；全部准备后可按顺序合并。`;
  };

  const renderPanels = () => {
    outputs = new Array(mediaItems.length).fill('');
    $('roughProjects').innerHTML = mediaItems.map((media, index) => `
      <section class="rough-project" data-index="${index}" style="margin-top:12px;padding:12px;border:1px solid #263244;border-radius:12px">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
          <strong>${index + 1}. ${fileName(media)}</strong>
          <span class="hint">${media}</span>
        </div>
        <div class="actions" style="margin-top:8px">
          <button type="button" class="btn secondary mini rough-analyze">分析文字与停顿</button>
          <button type="button" class="btn primary mini rough-render" disabled>确认删除并粗剪</button>
          <button type="button" class="btn secondary mini rough-keep">无需剪辑，原片加入</button>
        </div>
        <div class="rough-status hint" style="margin-top:8px">等待分析</div>
        <div class="rough-segments" style="margin-top:8px;max-height:300px;overflow:auto"></div>
      </section>`).join('');
    document.querySelectorAll('.rough-project').forEach(bindPanel);
    refreshMerge();
  };

  const bindPanel = (panel) => {
    const index = Number(panel.dataset.index);
    const media = mediaItems[index];
    const status = panel.querySelector('.rough-status');
    const analyze = panel.querySelector('.rough-analyze');
    const render = panel.querySelector('.rough-render');
    analyze.onclick = async () => {
      analyze.disabled = true;
      status.textContent = '正在识别文字与停顿……';
      try {
        const result = await api('/api/roughcut/analyze', { media, projectId: projectKey(index) });
        panel.querySelector('.rough-segments').innerHTML = result.segments.map((item) => `
          <div style="display:grid;grid-template-columns:auto 105px 1fr;gap:9px;align-items:start;padding:8px;border-bottom:1px solid #263244;background:${item.suggested ? 'rgba(245,158,11,.09)' : 'transparent'}">
            <input class="rough-delete" type="checkbox" style="width:auto;margin-top:4px" data-start="${item.start}" data-end="${item.end}" ${item.suggested ? 'checked' : ''}>
            <span class="hint">${format(item.start)}–${format(item.end)}</span>
            <div>
              <div>${item.text}${item.suggested ? ` <small style="color:#fbbf24">建议删除：${item.reason}</small>` : ''}</div>
              ${item.words?.length ? `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:7px">${item.words.map((word) => `
                <label title="${word.filler ? '疑似语气词，由你决定是否删除；' : ''}${format(word.start)}–${format(word.end)}${word.estimated ? '（长视频估算时间）' : ''}" style="display:inline-flex;align-items:center;gap:3px;padding:4px 7px;border:1px solid ${word.filler ? '#d69e2e' : '#3b4a60'};border-radius:7px;cursor:pointer;background:${word.filler ? 'rgba(245,158,11,.18)' : '#172033'};color:${word.filler ? '#fbbf24' : 'inherit'}">
                  <input class="rough-delete rough-word" type="checkbox" style="width:auto" data-start="${word.start}" data-end="${word.end}">${word.text}
                </label>`).join('')}</div>` : ''}
            </div>
          </div>`).join('');
        status.textContent = `分析完成，共 ${result.segments.length} 个片段。请检查勾选。`;
        render.disabled = false;
      } catch (error) { status.textContent = `分析失败：${error.message.split('\n')[0]}`; }
      finally { analyze.disabled = false; }
    };
    render.onclick = async () => {
      const deletions = [...panel.querySelectorAll('.rough-delete:checked')].map((box) => ({ start: Number(box.dataset.start), end: Number(box.dataset.end) }));
      if (!deletions.length) return alert('没有勾选删除项；可以点击“原片加入”。');
      if (!confirm(`确认从第 ${index + 1} 段删除 ${deletions.length} 个片段？`)) return;
      render.disabled = true;
      status.textContent = '正在生成粗剪视频……';
      try {
        const result = await api('/api/roughcut/render', { media, deletions, projectId: projectKey(index), createProxy: mediaItems.length === 1 });
        outputs[index] = result.output;
        if (mediaItems.length === 1) setMainVideo(result.output, result.proxy);
        status.textContent = `粗剪完成：${result.output}`;
        refreshMerge();
      } catch (error) { status.textContent = `粗剪失败：${error.message.split('\n')[0]}`; }
      finally { render.disabled = false; }
    };
    panel.querySelector('.rough-keep').onclick = async () => {
      outputs[index] = media;
      if (mediaItems.length === 1) {
        // 单段不依赖代理生成成功；先写入主视频，避免下一步读到空状态。
        setMainVideo(media);
        refreshMerge();
        status.textContent = '正在生成720P预览代理……';
        try {
          const result = await api('/api/roughcut/proxy', { media, projectId: projectKey(index) });
          setMainVideo(media, result.proxy);
        } catch (error) {
          status.textContent = `已设为主视频；720P代理生成失败，可继续下一步：${error.message.split('\n')[0]}`;
          return;
        }
        status.textContent = '已设为当前主视频，可直接进入下一步。';
        refreshMerge();
        return;
      }
      status.textContent = '已将原片加入待合并列表。';
      refreshMerge();
    };
  };

  $('roughLoad').onclick = () => {
    mediaItems = $('roughMediaList').value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    if (!mediaItems.length) return alert('请至少填写一个视频路径。');
    renderPanels();
  };
  $('roughAddCurrent').onclick = () => {
    const current = $('mainVideo').value.trim();
    if (!current) return alert('当前主视频为空。');
    const list = $('roughMediaList').value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    if (!list.includes(current)) list.push(current);
    $('roughMediaList').value = list.join('\n');
  };
  $('roughMerge').onclick = async () => {
    if (!confirm(`确认按当前顺序合并 ${outputs.length} 段视频？`)) return;
    $('roughMerge').disabled = true;
    $('roughBatchStatus').textContent = '正在按顺序合并……';
    try {
      const result = await api('/api/roughcut/merge', { files: outputs, projectId: $('projectId').value.trim() });
      setMainVideo(result.output, result.proxy);
      $('roughBatchStatus').textContent = `合并完成，已自动设为主视频：${result.output}`;
    } catch (error) {
      $('roughBatchStatus').textContent = `合并失败：${error.message.split('\n')[0]}`;
      refreshMerge();
    }
  };
})();
