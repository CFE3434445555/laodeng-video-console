(() => {
  const $ = (id) => document.getElementById(id);
  const setState = (text) => { $('subtitleState').textContent = text; };
  let confirmedSubtitlePath = '';
  let confirmedProjectId = '';
  const clearConfirmation = () => {
    confirmedSubtitlePath = '';
    confirmedProjectId = '';
    if (typeof subtitlesReviewed !== 'undefined') subtitlesReviewed = false;
    $('subtitleFile').dataset.confirmed = 'false';
  };
  const hasConfirmedSubtitle = () => (
    Boolean(confirmedSubtitlePath)
    && confirmedProjectId === $('projectId').value.trim()
  );
  // 主视频换成粗剪/合并后的新文件时，旧 SRT 的时间轴一定不能继续沿用。
  // 在第 2 步提前提醒用户重新识别，避免到导出阶段才发现文字动效错位。
  window.addEventListener('laodeng:main-video-changed', () => {
    clearConfirmation();
    $('subtitleFile').value = '';
    $('subtitleEditor').value = '';
    setState('主视频已更新：请重新识别或载入此视频对应的 SRT，再人工确认。');
  });
  const originalConfig = window.config;
  window.config = () => {
    const result = originalConfig();
    // 只有人工确认后保存的 reviewed.srt 才允许进入渲染配置。
    result.checkpoints.subtitlesReviewed = hasConfirmedSubtitle();
    if (hasConfirmedSubtitle()) {
      result.inputs.subtitleFile = confirmedSubtitlePath;
    }
    return result;
  };
  const request = async (url, body) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '操作失败');
    return result;
  };

  $('recognize').onclick = async () => {
    const media = $('mainVideo').value.trim() || $('audioFile')?.value.trim();
    if (!media) return alert('请先填写主口播视频或旁白音频路径。');
    $('recognize').disabled = true;
    setState('识别中，请等待');
    try {
      const result = await request('/api/subtitles/recognize', {
        media,
        projectId: $('projectId').value.trim(),
      });
      $('subtitleFile').value = result.path;
      $('subtitleEditor').value = result.content;
      clearConfirmation();
      setState('待人工校对');
      window.dispatchEvent(new CustomEvent('laodeng:subtitle-ready'));
    } catch (error) {
      setState('识别失败');
      alert(error.message);
    } finally {
      $('recognize').disabled = false;
    }
  };

  $('loadSubtitle').onclick = async () => {
    try {
      const result = await request('/api/subtitles/load', { path: $('subtitleFile').value.trim() });
      $('subtitleEditor').value = result.content;
      clearConfirmation();
      setState('待人工校对');
      window.dispatchEvent(new CustomEvent('laodeng:subtitle-ready'));
    } catch (error) { alert(error.message); }
  };

  $('confirmSubtitle').onclick = async () => {
    try {
      const result = await request('/api/subtitles/save', {
        projectId: $('projectId').value.trim(),
        content: $('subtitleEditor').value,
      });
      $('subtitleFile').value = result.path;
      confirmedSubtitlePath = result.path;
      confirmedProjectId = $('projectId').value.trim();
      if (typeof subtitlesReviewed !== 'undefined') subtitlesReviewed = true;
      $('subtitleFile').dataset.confirmed = 'true';
      setState('已确认并锁定：渲染将使用此版本');
      window.dispatchEvent(new CustomEvent('laodeng:subtitle-ready'));
    } catch (error) { alert(error.message); }
  };
})();
