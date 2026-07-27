(() => {
  const $ = (id) => document.getElementById(id);
  const list = $('keywordList');
  const card = list?.closest('.card');
  if (!card || $('infoMotionEditor')) return;

  // 草稿按项目 ID 隔离：切换口播稿时，不会把上一条视频的文字带过来。
  const storageKey = () => {
    const projectId = ($('projectId')?.value || 'default').trim().replace(/[^\w-]+/g, '-');
    return `laodeng-info-motion-draft-v2:${projectId || 'default'}`;
  };
  let script = '';
  let segments = [];
  let draftTemplate = 'smart-mix';
  // 分段视频由自身字幕定位，不靠“最早动效归零”猜测起点。
  let timebaseMode = 'audio';
  let referenceCues = [];
  let referenceSrtPath = '';
  let alignmentOffsetSec = 0;
  let saveTimer;

  const esc = (value = '') => String(value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const palette = { red: '红', green: '绿', amber: '金' };
  const colors = ['red', 'green', 'amber'];
  const bSlotNames = ['顶部小字', '灰底文字', '白色大字', '红色核心词', '长句小字', '短句小字', '收束短句'];

  const root = document.createElement('section');
  root.id = 'infoMotionEditor';
  root.innerHTML = `
    <style>
      #infoMotionEditor{margin:0 0 18px;padding:16px;border:1px solid #24566b;border-radius:14px;background:#0b1720}
      #infoMotionEditor h3{margin:0 0 7px;font-size:18px;color:#eaf8ff}
      #infoMotionEditor .motion-hint{color:#98b8c9;font-size:13px;line-height:1.7;margin-bottom:12px}
      #infoMotionEditor textarea{width:100%;min-height:104px;resize:vertical}
      #infoMotionEditor .motion-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0 14px}
      #infoMotionEditor .motion-status{font-size:13px;color:#8eb3c7}
      #infoMotionEditor .motion-segment{padding:14px;margin-top:12px;border:1px solid #263a4c;border-radius:12px;background:#0d131d}
      #infoMotionEditor .motion-head{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:10px}
      #infoMotionEditor .motion-head strong{font-size:16px}
      #infoMotionEditor .motion-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
      #infoMotionEditor .motion-grid.two{grid-template-columns:repeat(2,minmax(0,1fr))}
      #infoMotionEditor .motion-grid label{font-size:12px;color:#aab9c8;margin:0}
      #infoMotionEditor .motion-grid input,#infoMotionEditor .motion-grid select{margin-top:5px;width:100%}
      #infoMotionEditor .motion-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-top:10px}
      #infoMotionEditor .motion-card{padding:9px;border:1px solid #30415a;border-radius:9px;background:#111c2e}
      #infoMotionEditor .motion-card label{font-size:12px;color:#aab9c8;display:block;margin:0 0 5px}
      #infoMotionEditor .motion-card input,#infoMotionEditor .motion-card select{width:100%;margin-bottom:6px}
      #infoMotionEditor .motion-card button{width:100%;font-size:12px;padding:6px 8px}
      @media(max-width:900px){#infoMotionEditor .motion-grid,#infoMotionEditor .motion-grid.two,#infoMotionEditor .motion-cards{grid-template-columns:1fr}}
    </style>
    <h3>信息动效（先确认，再渲染）</h3>
    <div class="motion-hint">把口播稿贴进来生成<strong>规则草稿</strong>。它只负责给出起点，不会替你做判断；请逐段改文字、重点、时长和卡片后再预览。</div>
      <label>口播稿</label>
      <textarea id="motionScript" placeholder="粘贴完整口播稿。"></textarea>
      <div class="motion-actions">
        <label>项目草稿<select id="motionPreset"><option value="">选择已确认草稿…</option></select></label>
        <button id="motionLoadPreset" type="button" class="btn secondary">载入草稿</button>
        <label>渲染时间轴<select id="motionTimebase"><option value="audio">分段视频：按当前字幕对齐</option><option value="absolute">完整视频：保持总稿时间</option></select></label>
        <button id="motionAlignCurrent" type="button" class="btn secondary">按当前视频字幕对齐</button>
        <label>草稿方式<select id="motionDraftTemplate"><option value="smart-mix">智能混排 · 自动选 A / B</option><option value="title-cards">只生成模板 A</option><option value="data-panel">只生成模板 B</option></select></label>
      <button id="motionGenerate" type="button" class="btn primary">生成动效草稿</button>
      <button id="motionAddA" type="button" class="btn secondary">+ 添加 A 段</button>
      <button id="motionAddB" type="button" class="btn secondary">+ 添加 B 段</button>
      <span class="motion-status" id="motionStatus">尚未生成信息动效</span>
    </div>
    <div id="motionSegments"></div>
  `;

  card.querySelector('h2').textContent = '第4步：信息动效与关键词';
  const oldLabel = document.createElement('div');
  oldLabel.className = 'hint';
  oldLabel.textContent = '旧版单句关键词高亮（可选）：信息动效不够时再补充。';
  card.insertBefore(root, list);
  card.insertBefore(oldLabel, list);

  const byId = (id) => root.querySelector(`#${id}`);
  const deletedPresetStorageKey = 'laodeng-deleted-motion-presets-v1';
  const deletedPresets = new Set(JSON.parse(localStorage.getItem(deletedPresetStorageKey) || '[]'));
  // 开源版草稿清单只从 presets 目录读取，不再内置任何作者项目。
  const addPresetOption = () => {};
  [
    ['0725-01', '0725 · 第1节｜控制台升级'],
    ['0725-02', '0725 · 第2节｜本地可跑'],
    ['0725-03', '0725 · 第3节｜粗剪与字幕'],
    ['0725-04', '0725 · 第4节｜画面素材'],
    ['0725-05', '0725 · 第5节｜动效与导出'],
    ['0725-06', '0725 · 第6节｜实测与边界'],
    ['0725-07', '0725 · 第7节｜结尾互动'],
  ].forEach(([value, label]) => addPresetOption(value, label));
  // 预设下拉框以磁盘上的 JSON 为准。删除文件后，刷新页面也不会被写死的旧选项重新加回来。
  const refreshPresetOptions = async () => {
    const select = byId('motionPreset');
    const previous = select.value;
    try {
      const response = await fetch('/api/presets', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.presets)) throw new Error('无法读取预设列表');
      select.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = '选择已确认草稿…';
      select.appendChild(placeholder);
      result.presets.forEach((preset) => {
        const option = document.createElement('option');
        option.value = preset.name;
        option.textContent = preset.title;
        select.appendChild(option);
      });
      select.value = result.presets.some((preset) => preset.name === previous) ? previous : '';
    } catch {
      // 本地服务尚未启动时保留静态选项，避免影响现有编辑。
    }
  };
  deletedPresets.forEach((value) => byId('motionPreset').querySelector(`option[value="${CSS.escape(value)}"]`)?.remove());
  const deletePresetButton = document.createElement('button');
  deletePresetButton.id = 'motionDeletePreset';
  deletePresetButton.type = 'button';
  deletePresetButton.className = 'btn danger';
  deletePresetButton.textContent = '删除所选草稿';
  byId('motionLoadPreset')?.insertAdjacentElement('afterend', deletePresetButton);
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => localStorage.setItem(storageKey(), JSON.stringify({ script, segments, draftTemplate, timebaseMode, referenceSrtPath, alignmentOffsetSec, smartMixVersion: 1 })), 180);
  };
  const defaultCards = (color = 'green') => ([
    { label: 'KEY POINT', text: '重点判断', color, icon: 'sparkle' },
    { label: 'WHO IT IS FOR', text: '适合谁', color: 'amber', icon: 'trend' },
    { label: 'REMINDER', text: '别冲动', color: 'red', icon: 'fire' },
  ]);
  const blankSegment = (startSec = 0) => ({
    template: 'title-cards', startSec, durationSec: 4.5,
    tagEn: 'KEY TAKEAWAY', tagZh: '本段结论',
    title: '把这里改成主标题', emphasis: '重点词', support: '一句补充说明',
    emphasisColor: 'green', cards: defaultCards('green'), stackItems: [],
  });
  const pickEmphasis = (line) => {
    const hit = line.match(/立刻赚钱|别冲动|提高干活效率|提高效率|49块|尝尝鲜|买到什么|买不到什么|值不值得买|AI\s*课/i);
    if (hit) return hit[0];
    const clean = line.replace(/[，。！？；：、]/g, '');
    return clean.slice(Math.max(0, clean.length - 5));
  };
  const compactTitle = (line, emphasis) => {
    const cleaned = line
      .replace(/^(我先说结论|今天咱不吹不踩|只讲清楚|卖爆了的[^，。！？；：]*[，：]?)/, '')
      .replace(/[。！？]/g, '')
      .trim();
    const clauses = cleaned.split(/[，；：]/).map((part) => part.trim()).filter(Boolean);
    const current = clauses.find((part) => part.includes(emphasis)) || clauses[0] || cleaned;
    const index = current.indexOf(emphasis);
    const before = index > 0 ? current.slice(0, index).trim() : '';
    const after = index >= 0 ? current.slice(index + emphasis.length).trim() : '';
    const nearby = clauses.find((part) => /别冲动|不适合|不值得|适合谁|可以|别买|尝鲜/.test(part) && part !== current) || '';
    const text = `${before} ${after || nearby}`.replace(/\s+/g, ' ').trim() || current.replace(emphasis, '').trim();
    return text.slice(0, 11);
  };
  const englishFor = (value = '') => {
    const key = normalize(value);
    if (key.includes('立刻赚钱') || key.includes('赚钱')) return 'INSTANT PROFIT';
    if (key.includes('别冲动') || key.includes('冲动')) return 'DON’T RUSH';
    if (key.includes('提高效率') || key.includes('效率')) return 'WORK SMARTER';
    if (key.includes('49')) return 'LOW-COST TRIAL';
    if (key.includes('买不到')) return 'NOT INCLUDED';
    if (key.includes('买到')) return 'WHAT YOU GET';
    return 'KEY MESSAGE';
  };
  const subtitleCues = () => {
    const raw = $('subtitleEditor')?.value || '';
    const lines = raw.replace(/\r/g, '').split('\n');
    const cues = [];
    for (let i = 0; i < lines.length; i += 1) {
      const match = lines[i].match(/(\d\d):(\d\d):(\d\d)[,.](\d\d\d)\s*-->\s*(\d\d):(\d\d):(\d\d)[,.](\d\d\d)/);
      if (!match) continue;
      const toSec = (h, m, s, ms) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
      const text = [];
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^\d+$/.test(lines[i + 1].trim())) text.push(lines[++i].trim());
      cues.push({ startSec: toSec(match[1], match[2], match[3], match[4]), endSec: toSec(match[5], match[6], match[7], match[8]), text: text.join(' ') });
    }
    return cues;
  };
  const parseSrt = (raw = '') => {
    const lines = String(raw).replace(/\r/g, '').split('\n');
    const cues = [];
    for (let i = 0; i < lines.length; i += 1) {
      const match = lines[i].match(/(\d\d):(\d\d):(\d\d)[,.](\d\d\d)\s*-->\s*(\d\d):(\d\d):(\d\d)[,.](\d\d\d)/);
      if (!match) continue;
      const toSec = (h, m, s, ms) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
      const text = [];
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^\d+$/.test(lines[i + 1].trim())) text.push(lines[++i].trim());
      cues.push({ startSec: toSec(match[1], match[2], match[3], match[4]), endSec: toSec(match[5], match[6], match[7], match[8]), text: text.join(' ') });
    }
    return cues;
  };
  const normalize = (value = '') => String(value).toLowerCase().replace(/[^\u4e00-\u9fff\da-z]/g, '');
  const legacyEpisode08Times = {
    'data-panel:下单心理': { startSec: 15.25, stack: [15.25, 18.25, 25.17, 28.21, 28.85, 32.01] },
    'title-cards:真正成本': { startSec: 31.25 },
  };
  // 动效段的 sourceStartSec 永远保留“总稿原始时间”。渲染用的 startSec 可以反复重算，
  // 因而用户重复点击对齐、刷新或换片段都不会发生二次减时。
  const ensureSourceTimes = () => {
    segments.forEach((item) => {
      const key = `${item.template}:${item.tagZh || ''}`;
      const legacy = legacyEpisode08Times[key];
      if (!Number.isFinite(Number(item.sourceStartSec))) {
        item.sourceStartSec = legacy?.startSec ?? (Number(item.startSec || 0) + Number(alignmentOffsetSec || 0));
      }
      (item.stackItems || []).forEach((stackItem, index) => {
        if (!Number.isFinite(Number(stackItem.sourceStartSec))) {
          stackItem.sourceStartSec = legacy?.stack?.[index] ?? (Number(stackItem.startSec || 0) + Number(alignmentOffsetSec || 0));
        }
      });
    });
  };
  // 兼容本次第 08 集在“参照 SRT 字段”上线前保存的局部草稿：
  // 它们只有删减后的动效段，没有 referenceSrtPath，不能要求用户重新载入整份草稿。
  const recoverLegacyReference = () => {
    // 不为任何历史项目回填本机路径；请导入当前项目的 SRT 后再对齐。
    return false;

    if (referenceSrtPath) return true;
    const evidence = normalize(`${script}\n${subtitleCues().slice(0, 8).map((cue) => cue.text).join(' ')}`);
    const episode08Hints = ['影视飓风', '割韭菜', '我猜看到这条视频', '49块', '下单心理'];
    if (episode08Hints.some((hint) => evidence.includes(normalize(hint)))) {
      referenceSrtPath = '';
      persist();
      return true;
    }
    return false;
  };
  const loadReferenceCues = async () => {
    if (referenceCues.length) return referenceCues;
    if (!referenceSrtPath) recoverLegacyReference();
    if (!referenceSrtPath) return [];
    const response = await fetch('/api/subtitles/load', {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({path: referenceSrtPath}),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '总稿时间轴读取失败');
    referenceCues = parseSrt(result.content);
    return referenceCues;
  };
  const findAlignmentOffset = (localCues, sourceCues) => {
    const votes = new Map();
    localCues.slice(0, 8).forEach((localCue) => sourceCues.forEach((sourceCue) => {
      const score = scoreCue(localCue.text, sourceCue.text);
      if (score < 0.62 && score < 4) return;
      const offset = sourceCue.startSec - localCue.startSec;
      const key = String(Math.round(offset * 2) / 2);
      const vote = votes.get(key) || { score: 0, count: 0, offsets: [] };
      vote.score += score; vote.count += 1; vote.offsets.push(offset); votes.set(key, vote);
    }));
    const best = [...votes.entries()].sort((a, b) => (b[1].score + b[1].count * 2) - (a[1].score + a[1].count * 2))[0];
    if (!best || best[1].count < 1) return null;
    return best[1].offsets.reduce((sum, value) => sum + value, 0) / best[1].offsets.length;
  };
  const alignCurrentVideo = async (silent = false) => {
    if (timebaseMode !== 'audio' || !segments.length) return false;
    const localCues = subtitleCues();
    if (!localCues.length) {
      if (!silent) alert('请先载入或识别当前视频的 SRT 字幕，再对齐。');
      return false;
    }
    const sourceCues = await loadReferenceCues();
    const offset = findAlignmentOffset(localCues, sourceCues);
    if (offset === null) {
      if (!silent) alert('没有在总稿中定位到这段视频，请检查当前字幕是否对应本项目口播。');
      return false;
    }
    ensureSourceTimes();
    segments.forEach((item) => {
      item.startSec = Math.max(0, Number(item.sourceStartSec || 0) - offset);
      (item.stackItems || []).forEach((stackItem) => { stackItem.startSec = Math.max(0, Number(stackItem.sourceStartSec || 0) - offset); });
    });
    alignmentOffsetSec = offset;
    render(); persist();
    byId('motionStatus').textContent = `已按当前视频字幕对齐：总稿 ${offset.toFixed(1)} 秒 → 当前视频 0 秒`;
    return true;
  };
  const scoreCue = (line, cue) => {
    const a = normalize(line); const b = normalize(cue);
    if (!a || !b) return 0;
    if (b.includes(a) || a.includes(b)) return Math.min(a.length, b.length) + 8;
    const chars = new Set(a); let shared = 0;
    chars.forEach((char) => { if (b.includes(char)) shared += 1; });
    return shared / Math.max(1, chars.size);
  };
  const alignToSubtitles = (lines) => {
    const cues = subtitleCues();
    if (!cues.length) return { timings: [], aligned: 0 };
    let from = 0; let aligned = 0;
    const positions = lines.map((line) => {
      let bestIndex = -1; let bestScore = 0;
      for (let i = from; i < cues.length; i += 1) {
        const nearbyText = cues.slice(i, i + 5).map((cue) => cue.text).join(' ');
        const score = scoreCue(line, nearbyText);
        if (score > bestScore) { bestScore = score; bestIndex = i; }
      }
      if (bestIndex >= 0 && (bestScore >= 0.38 || bestScore >= 4)) { from = bestIndex + 1; aligned += 1; return bestIndex; }
      return -1;
    });
    return { timings: positions.map((cueIndex, index) => {
      if (cueIndex < 0) return null;
      const startSec = cues[cueIndex].startSec;
      const nextIndex = positions.slice(index + 1).find((entry) => entry >= 0);
      const endSec = nextIndex >= 0 ? cues[nextIndex].startSec : cues[cues.length - 1].endSec;
      return { startSec, durationSec: Math.max(1.4, endSec - startSec) };
    }), aligned };
  };
  const bSourceUnits = (scriptLines) => {
    const cues = subtitleCues().filter((cue) => cue.text.trim());
    if (cues.length >= 2) return cues.map((cue) => ({line: cue.text, startSec: cue.startSec, durationSec: Math.max(.7, cue.endSec - cue.startSec)}));
    const finerLines = script.split(/[。！？；，\n]+/).map((line) => line.trim()).filter((line) => line.length >= 2);
    const units = finerLines.length ? finerLines : scriptLines;
    return units.map((line, index) => ({line, startSec: index * 1.8, durationSec: 1.6}));
  };
  const makeSegment = (line, index, startSec, timing) => {
    const emphasis = pickEmphasis(line);
    const title = compactTitle(line, emphasis);
    const color = index % 3 === 0 ? 'red' : index % 3 === 1 ? 'green' : 'amber';
    return {
      ...blankSegment(startSec),
      tagEn: index === 0 ? 'COURSE REVIEW' : index === 1 ? 'FIRST CONCLUSION' : 'WHAT YOU GET',
      tagZh: index === 0 ? '购买判断' : index === 1 ? '先说结论' : '49块能买什么',
      title, emphasis, keywordEn: englishFor(emphasis), support: '', emphasisColor: color,
      ...(timing || {}),
      cards: [
        { label: 'QUICK MONEY', text: index === 1 ? '别冲动' : '先看判断', color: 'red', icon: 'fire' },
        { label: 'VIDEO CREATOR', text: '提高效率', color: 'green', icon: 'sparkle' },
        { label: 'TRIAL PRICE', text: '49块尝鲜', color: 'amber', icon: 'trend' },
      ],
    };
  };
  const makeDataPanel = (units, groupIndex, startSec) => {
    const known = ['red', 'green', 'amber'];
    const first = units[0];
    const last = units.at(-1);
    const durationSec = first && last ? Math.max(2.5, (last.startSec + last.durationSec) - first.startSec) : 4;
    return {
      template: 'data-panel',
      startSec: first?.startSec ?? startSec,
      durationSec,
      tagEn: englishFor(pickEmphasis(first?.line || '')),
      tagZh: compactTitle(first?.line || '', pickEmphasis(first?.line || '')) || '本段重点',
      stackItems: units.map((unit, index) => {
        const text = pickEmphasis(unit.line);
        return { text: text.slice(0, 8), textEn: englishFor(text), color: known[index % known.length], startSec: unit.startSec, durationSec: unit.durationSec };
      }),
      title: '', emphasis: '', keywordEn: '', support: '', emphasisColor: 'green', cards: [],
    };
  };
  const isConclusion = (text = '') => /结论|值不值得|别冲动|适合|不适合|立刻赚钱|赚钱|49块|价格|买到|买不到|别买|不要|核心|重点|必须/.test(text);
  const smartMix = (scriptLines) => {
    const units = bSourceUnits(scriptLines);
    const result = [];
    let cursor = 0;
    let aCount = 0;
    let bCount = 0;
    while (cursor < units.length) {
      const opening = units.slice(cursor, cursor + 2);
      const openingText = opening.map((unit) => unit.line).join('');
      const canUseA = isConclusion(openingText) && (result.at(-1)?.template !== 'title-cards' || openingText.includes('结论'));
      if (canUseA) {
        const first = opening[0];
        const last = opening.at(-1);
        result.push(makeSegment(openingText, aCount, first.startSec, { startSec: first.startSec, durationSec: Math.max(1.8, last.startSec + last.durationSec - first.startSec) }));
        aCount += 1;
        cursor += opening.length;
      } else {
        const group = units.slice(cursor, cursor + 6);
        result.push(makeDataPanel(group, bCount, group[0].startSec));
        bCount += 1;
        cursor += group.length;
      }
    }
    return result;
  };
  const generate = () => {
    script = byId('motionScript').value.trim();
    const lines = script.split(/[。！？\n]+/).map((line) => line.trim()).filter(Boolean);
    if (!lines.length) { alert('先粘贴口播稿。'); return; }
    const alignment = alignToSubtitles(lines);
    const selectedTemplate = byId('motionDraftTemplate').value;
    let cursor = 0;
    if (selectedTemplate === 'smart-mix') {
      segments = smartMix(lines);
    } else if (selectedTemplate === 'data-panel') {
      segments = [];
      const units = bSourceUnits(lines);
      for (let index = 0; index < units.length; index += 6) {
        const group = units.slice(index, index + 6);
        const item = makeDataPanel(group, segments.length, cursor);
        cursor = Number(item.startSec) + Number(item.durationSec);
        segments.push(item);
      }
    } else {
      segments = lines.slice(0, 4).map((line, index) => {
        const item = makeSegment(line, index, cursor, alignment.timings[index]);
        cursor += item.durationSec;
        return item;
      });
    }
    render(); persist();
    const mixText = selectedTemplate === 'smart-mix' ? `智能混排：A ${segments.filter((item) => item.template === 'title-cards').length} 段 / B ${segments.filter((item) => item.template === 'data-panel').length} 段。` : '';
    byId('motionStatus').textContent = alignment.aligned ? `${mixText}已按已确认字幕对齐 ${alignment.aligned}/${segments.length} 段 · 仍可手动微调` : `${mixText}未找到已确认字幕时间轴，暂按规则时长生成 ${segments.length} 段`;
  };
  const loadPreset = async () => {
    const presetName = byId('motionPreset').value;
    if (!presetName) { alert('先选择一个项目草稿。'); return; }
    try {
      const response = await fetch(`/presets/${presetName}-info-motion.json`, { cache: 'no-store' });
      if (!response.ok) throw new Error('草稿文件不存在');
      const preset = await response.json();
      script = String(preset.script || '');
      segments = Array.isArray(preset.segments) ? preset.segments : [];
      draftTemplate = preset.draftTemplate || 'smart-mix';
      timebaseMode = preset.timebaseMode || 'audio';
      referenceCues = [];
      referenceSrtPath = String(preset.referenceSrtPath || '');
      alignmentOffsetSec = 0;
      // 独立音频预设可附带本节的已校准 SRT：载入时一并进入字幕校对框，
      // 既避免跨章节沿用旧字幕，也让分段动效在 0 秒直接对齐。
      const subtitlePath = String(preset.subtitlePath || '');
      const currentSubtitlePath = String($('subtitleFile')?.value || '');
      const subtitleAlreadyConfirmed = currentSubtitlePath.endsWith('.reviewed.srt')
        || $('subtitleFile')?.dataset.confirmed === 'true'
        || $('subtitleState')?.textContent.includes('已确认并锁定');
      // 已确认的字幕不能被动效草稿附带的 ASR 初稿覆盖。
      if (subtitlePath && $('subtitleEditor') && !subtitleAlreadyConfirmed) {
        const subtitleResponse = await fetch('/api/subtitles/load', {
          method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({path: subtitlePath}),
        });
        const subtitleResult = await subtitleResponse.json();
        if (!subtitleResponse.ok) throw new Error(subtitleResult.error || '本节字幕读取失败');
        $('subtitleFile').value = subtitlePath;
        $('subtitleEditor').value = subtitleResult.content;
        if ($('subtitleState')) $('subtitleState').textContent = '已载入本节字幕，待人工校对';
        window.dispatchEvent(new CustomEvent('laodeng:subtitle-ready'));
      } else if (subtitleAlreadyConfirmed && $('subtitleState')) {
        $('subtitleState').textContent = '已确认并锁定：保留当前字幕';
      }
      byId('motionDraftTemplate').value = draftTemplate;
      byId('motionTimebase').value = timebaseMode;
      render(); persist();
      const aligned = await alignCurrentVideo(true);
      if (!aligned) byId('motionStatus').textContent = `已载入「${preset.title || '项目草稿'}」· ${segments.length} 个动效段；载入当前视频字幕后会自动对齐`;
    } catch (error) {
      alert(`载入草稿失败：${error.message}`);
    }
  };
  const deletePreset = async () => {
    const select = byId('motionPreset');
    const presetName = select.value;
    if (!presetName) { alert('请先选择要删除的项目草稿。'); return; }
    const label = select.options[select.selectedIndex]?.textContent || presetName;
    if (!confirm(`确定删除“${label}”？\n\n只会删除这份已确认动效草稿，不会删除视频、音频、字幕或已导出成片。`)) return;
    try {
      const response = await fetch(`/api/presets/${encodeURIComponent(presetName)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '删除失败');
      select.querySelector(`option[value="${CSS.escape(presetName)}"]`)?.remove();
      deletedPresets.add(presetName);
      localStorage.setItem(deletedPresetStorageKey, JSON.stringify([...deletedPresets]));
      await refreshPresetOptions();
      byId('motionStatus').textContent = '已删除所选项目草稿；当前编辑内容未受影响。';
    } catch (error) {
      alert(`删除草稿失败：${error.message}`);
    }
  };
  const optionList = (selected) => colors.map((value) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${palette[value]}</option>`).join('');
  const render = () => {
    byId('motionScript').value = script;
    const container = byId('motionSegments');
    byId('motionStatus').textContent = segments.length ? `已生成 ${segments.length} 段草稿 · 请逐段确认` : '尚未生成信息动效';
    container.innerHTML = segments.map((item, index) => `
      <article class="motion-segment" data-index="${index}">
        <div class="motion-head"><strong>第 ${index + 1} 段</strong><button type="button" class="btn danger motion-delete">删除这一段</button></div>
        <div class="motion-grid">
          <label>当前段模板（可与其它段混用）<select data-field="template"><option value="title-cards" ${item.template === 'title-cards' ? 'selected' : ''}>模板 A · 大标题 + 三卡</option><option value="data-panel" ${item.template === 'data-panel' ? 'selected' : ''}>模板 B · 六层文字</option></select></label>
          <label>开始秒<input data-field="startSec" type="number" min="0" step="0.1" value="${item.startSec}"></label>
          <label>持续秒<input data-field="durationSec" type="number" min="1" step="0.1" value="${item.durationSec}"></label>
        </div>
        <div class="motion-grid two">
          <label>顶部英文标签<input data-field="tagEn" value="${esc(item.tagEn)}"></label>
          <label>顶部中文标签<input data-field="tagZh" value="${esc(item.tagZh)}"></label>
        </div>
        ${item.template === 'data-panel' ? `
          <div class="motion-hint">模板 B：可用 6–7 层文字排版。依次填入顶部小字、灰底文字、白色大字、红色核心词、长句小字、短句小字、收束短句；每层按自己的时间进入。</div>
          <div class="motion-cards">${(item.stackItems || []).map((stackItem, stackIndex) => `
            <div class="motion-card" data-stack-index="${stackIndex}">
              <label>${bSlotNames[stackIndex] || `第 ${stackIndex + 1} 层`}</label>
              <input data-stack-field="text" placeholder="中文短关键词" value="${esc(stackItem.text)}">
              <input data-stack-field="textEn" placeholder="对应英文关键词" value="${esc(stackItem.textEn || '')}">
              <input data-stack-field="startSec" type="number" min="0" step="0.1" placeholder="开始秒" value="${Number(stackItem.startSec || 0)}">
              <input data-stack-field="durationSec" type="number" min="0.5" step="0.1" placeholder="持续秒" value="${Number(stackItem.durationSec || 1.4)}">
              <select data-stack-field="color">${optionList(stackItem.color || 'green')}</select>
              <button type="button" class="btn secondary motion-delete-stack">删除这一词</button>
            </div>`).join('')}</div>
          <button type="button" class="btn secondary motion-add-stack" ${(item.stackItems || []).length >= 7 ? 'disabled' : ''}>+ 添加文字层（最多 7 层）</button>
        ` : `
          <div class="motion-grid">
            <label>主标题<input data-field="title" value="${esc(item.title)}"></label>
            <label>放大重点词<input data-field="emphasis" value="${esc(item.emphasis)}"></label>
            <label>重点色<select data-field="emphasisColor">${optionList(item.emphasisColor)}</select></label>
          </div>
          <div class="motion-grid two"><label>对应英文关键词<input data-field="keywordEn" value="${esc(item.keywordEn || '')}"></label><label>补充说明（可留空）<input data-field="support" value="${esc(item.support)}"></label></div>
          <div class="motion-hint">规则：中文大字只留短判断，放大重点词单独呈现；英文关键词显示在中文结论下方。</div>
          <div class="motion-cards">${(item.cards || []).map((cardItem, cardIndex) => `
          <div class="motion-card" data-card-index="${cardIndex}">
            <label>卡片 ${cardIndex + 1}</label>
            <input data-card-field="label" placeholder="英文小标签" value="${esc(cardItem.label)}">
            <input data-card-field="text" placeholder="中文内容" value="${esc(cardItem.text)}">
            <select data-card-field="color">${optionList(cardItem.color || 'green')}</select>
            <button type="button" class="btn secondary motion-delete-card">删除这张卡</button>
          </div>`).join('')}</div>
        `}
      </article>`).join('');
  };
  const getSegment = (target) => segments[Number(target.closest('.motion-segment')?.dataset.index)];
  const updateSegmentField = (target) => {
    const item = getSegment(target); if (!item) return false;
    const stackBox = target.closest('.motion-card[data-stack-index]');
    const cardBox = target.closest('.motion-card[data-card-index]');
    if (stackBox && target.dataset.stackField) {
      const stackItem = item.stackItems?.[Number(stackBox.dataset.stackIndex)];
      if (!stackItem) return false;
      stackItem[target.dataset.stackField] = ['startSec', 'durationSec'].includes(target.dataset.stackField) ? Number(target.value || 0) : target.value;
      return true;
    }
    if (cardBox && target.dataset.cardField) {
      const cardItem = item.cards?.[Number(cardBox.dataset.cardIndex)];
      if (!cardItem) return false;
      cardItem[target.dataset.cardField] = target.value;
      return true;
    }
    if (target.dataset.field) {
      item[target.dataset.field] = ['startSec', 'durationSec'].includes(target.dataset.field) ? Number(target.value || 0) : target.value;
      if (target.dataset.field === 'template' && target.value === 'data-panel' && !item.stackItems?.length) item.stackItems = Array.from({length: 6}, (_, index) => ({text: `第 ${index + 1} 层文字`, textEn: 'NEW LINE', color: index === 3 ? 'red' : 'green', startSec: Number(item.startSec) + index * 1.2, durationSec: 1.1}));
      if (target.dataset.field === 'template' && target.value === 'title-cards' && !item.cards?.length) item.cards = defaultCards('green');
      return true;
    }
    return false;
  };
  root.addEventListener('input', (event) => {
    const target = event.target;
    if (target.id === 'motionScript') { script = target.value; persist(); return; }
    if (updateSegmentField(target)) persist();
  });
  root.addEventListener('change', (event) => {
    if (updateSegmentField(event.target)) { render(); persist(); }
  });
  root.addEventListener('click', (event) => {
    if (event.target.id === 'motionGenerate') generate();
    if (event.target.id === 'motionAddA') { const last = segments.at(-1); segments.push(blankSegment(last ? Number(last.startSec) + Number(last.durationSec) : 0)); render(); persist(); }
    if (event.target.id === 'motionAddB') { const last = segments.at(-1); const nextStart = last ? Number(last.startSec) + Number(last.durationSec) : 0; const units = Array.from({length: 6}, (_, index) => ({line: `第 ${index + 1} 层文字`, startSec: nextStart + index * 1.2, durationSec: 1.1})); segments.push(makeDataPanel(units, segments.filter((item) => item.template === 'data-panel').length, nextStart)); render(); persist(); }
    if (event.target.classList.contains('motion-delete')) { segments.splice(Number(event.target.closest('.motion-segment').dataset.index), 1); render(); persist(); }
    if (event.target.classList.contains('motion-delete-card')) { const item = getSegment(event.target); const cardIndex = Number(event.target.closest('.motion-card').dataset.cardIndex); item.cards.splice(cardIndex, 1); render(); persist(); }
    if (event.target.classList.contains('motion-delete-stack')) { const item = getSegment(event.target); const stackIndex = Number(event.target.closest('.motion-card').dataset.stackIndex); item.stackItems.splice(stackIndex, 1); render(); persist(); }
    if (event.target.classList.contains('motion-add-stack')) { const item = getSegment(event.target); item.stackItems = item.stackItems || []; const last = item.stackItems.at(-1); if (item.stackItems.length < 7) item.stackItems.push({text: '新的文字', textEn: 'NEW LINE', color: 'green', startSec: last ? Number(last.startSec) + Number(last.durationSec) : Number(item.startSec), durationSec: 1.4}); render(); persist(); }
  });

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()));
    script = saved?.script || '';
    segments = Array.isArray(saved?.segments) ? saved.segments : [];
    draftTemplate = saved?.smartMixVersion ? (saved?.draftTemplate || 'smart-mix') : 'smart-mix';
    timebaseMode = saved?.timebaseMode || 'audio';
    referenceSrtPath = saved?.referenceSrtPath || '';
    alignmentOffsetSec = Number(saved?.alignmentOffsetSec || 0);
  } catch { /* Ignore invalid local drafts. */ }
  byId('motionDraftTemplate').value = draftTemplate;
  byId('motionTimebase').value = timebaseMode;
  byId('motionDraftTemplate').addEventListener('change', (event) => { draftTemplate = event.target.value; persist(); });
  byId('motionTimebase').addEventListener('change', (event) => { timebaseMode = event.target.value; persist(); });
  byId('motionLoadPreset').addEventListener('click', loadPreset);
  byId('motionDeletePreset').addEventListener('click', deletePreset);
  byId('motionAlignCurrent').addEventListener('click', () => alignCurrentVideo());
  window.addEventListener('laodeng:subtitle-ready', () => { alignCurrentVideo(true); });
  refreshPresetOptions();
  render();

  // F5 后向导会恢复字幕编辑框和草稿，但不会再次触发“载入字幕”按钮。
  // 因此先自动尝试一次；更关键的是，在每次渲染提交前强制再对齐一次。
  setTimeout(() => { alignCurrentVideo(true); }, 350);
  const startButton = $('start');
  const originalStart = startButton?.onclick;
  if (startButton && originalStart) {
    startButton.onclick = async (event) => {
      if (timebaseMode === 'audio' && segments.length) {
        const aligned = await alignCurrentVideo(true);
        if (!aligned) {
          alert('当前片段的字幕尚未匹配到总稿，已停止生成，避免文字动效错位。请在第 2 步载入/识别这段视频自己的 SRT 后再预览。');
          return;
        }
      }
      return originalStart.call(startButton, event);
    };
  }

  const previousConfig = window.config;
  window.config = () => {
    const result = previousConfig();
    result.inputs.infoMotion = segments.map((item) => ({
      ...item,
      startSec: Math.max(0, Number(item.startSec) || 0),
      durationSec: Math.max(1, Number(item.durationSec) || 1),
      cards: (item.cards || []).slice(0, 3),
      stackItems: (item.stackItems || []).slice(0, 7).map((stackItem) => ({
        ...stackItem,
        startSec: Math.max(0, Number(stackItem.startSec) || 0),
      })),
    }));
    result.inputs.infoMotionTimebase = timebaseMode;
    result.inputs.infoMotionOriginalStartSec = alignmentOffsetSec;
    return result;
  };
})();
