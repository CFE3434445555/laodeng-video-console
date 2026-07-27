(() => {
  const mode = document.getElementById('mode');
  mode.value = 'hybrid';
  if (mode.parentElement) mode.parentElement.style.display = 'none';

  const mainVideo = document.getElementById('mainVideo');
  const title = document.getElementById('title');
  if (title && title.value === '参考素材02') title.value = '未命名视频项目';
  const mainLabel = mainVideo.previousElementSibling;
  if (mainLabel) mainLabel.textContent = '主口播视频（可选，用于真人主画面或小头像）';
  mainVideo.value = '';
  document.querySelectorAll('#brollList .row').forEach((row) => {
    if (row.querySelector('.br-src')?.value.includes('B-ROLL1.mp4')) row.remove();
  });
  document.querySelectorAll('#keywordList .row').forEach((row) => row.remove());

  const audioLabel = document.createElement('label');
  audioLabel.style.marginTop = '10px';
  audioLabel.textContent = '旁白音频（可选，没有主口播视频时使用）';
  const audioInput = document.createElement('input');
  audioInput.id = 'audioFile';
  audioInput.placeholder = '例如 D:/素材/旁白.mp3';
  mainVideo.insertAdjacentElement('afterend', audioLabel);
  audioLabel.insertAdjacentElement('afterend', audioInput);

  const avatarLabel = document.createElement('label');
  avatarLabel.style.cssText = 'margin-top:10px;display:flex;align-items:center;gap:8px';
  avatarLabel.innerHTML = '<input id="showAvatar" type="checkbox" checked style="width:auto"> B-roll全屏时显示主口播小头像';
  audioInput.insertAdjacentElement('afterend', avatarLabel);

  const originalConfig = window.config;
  window.config = () => {
    const result = originalConfig();
    result.mode = 'hybrid';
    result.inputs.audio = audioInput.value.trim();
    const proxy = document.getElementById('mainVideoProxy');
    // 代理只有在它明确由当前主视频生成时才能使用。历史草稿没有这个标记时安全降级为主视频。
    result.inputs.previewVideoProxy = proxy?.dataset.source === mainVideo.value.trim() ? (proxy.value.trim() || '') : '';
    result.inputs.showAvatar = document.getElementById('showAvatar').checked;
    return result;
  };
})();
