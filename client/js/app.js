import { api } from './api.js';
import { escapeHtml, highlightJd, highlightResume } from './highlight.js?v=20261122p';
import { categoryForRole, OTHER_ROLE, roleCategories } from './job-options.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const state = {
  profile: null, health: null, jds: [], currentJd: null, diagnosis: null, consultation: null,
  interview: null, activeKeyword: '', drawerTab: 'diagnosis', diagnosisView: 'overview', versions: [], pending: 0, formatting: false,
  radar: null, radarFilter: null, radarBaseJobs: null, appliedSuggestions: new Set(), lastRewrites: [],
  jobItems: [], jobChannels: {}, jobChannel: 'all', jobLimit: 12, jobMode: 'library', jobExhausted: false, jobTotal: 0,
  versionItems: [], history: null, audit: null
};
let toastTimer;

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 3200);
}

function setLoading(active) {
  state.pending += active ? 1 : -1;
  state.pending = Math.max(0, state.pending);
  $('#loading-bar').classList.toggle('hidden', state.pending === 0);
  $('#diagnose-button').disabled = state.pending > 0;
  $('#consult-button').disabled = state.pending > 0;
}

async function run(task) {
  setLoading(true);
  try { return await task(); }
  catch (error) { toast(error.message); return null; }
  finally { setLoading(false); }
}

function openDialog(id) {
  const dialog = $(`#${id}`);
  if (!dialog.open) dialog.showModal();
}

function closeDialog(id) {
  $(`#${id}`).close();
}

function setActiveNav(action) {
  $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.action === action));
}

function getResumeText() { return $('#resume-editor').value.trim(); }
function getJdText() { return $('#jd-editor').value.trim(); }

function persistDraft() {
  localStorage.setItem('zhiyin_resume_draft', $('#resume-editor').value);
  $('#save-state').textContent = '草稿已保存在本机';
  updateStats();
}

function updateStats() {
  $('#resume-stats').textContent = `${getResumeText().length} 字`;
}

function showResumePreview() {
  $('#resume-editor').classList.add('hidden');
  $('#resume-preview').classList.remove('hidden');
  $('#resume-edit-mode').classList.remove('active');
  $('#resume-preview-mode').classList.add('active');
  $('#resume-preview').innerHTML = highlightResume(getResumeText(), state.diagnosis?.matches?.map(item => item.skill) || [], state.activeKeyword, state.lastRewrites);
}

function showResumeEditor() {
  $('#resume-preview').classList.add('hidden');
  $('#resume-editor').classList.remove('hidden');
  $('#resume-edit-mode').classList.add('active');
  $('#resume-preview-mode').classList.remove('active');
}

function showJdPreview() {
  if (!getJdText()) return;
  $('#jd-editor').classList.add('hidden');
  $('#jd-preview').classList.remove('hidden');
  $('#jd-preview').innerHTML = highlightJd(getJdText(), state.diagnosis);
}

function setJdSource(source) {
  $$('[data-jd-source]').forEach(item => item.classList.toggle('active', item.dataset.jdSource === source));
  $('#ocr-drop').classList.toggle('hidden', source !== 'ocr');
  if (source === 'paste' || source === 'ocr') {
    $('#jd-preview').classList.add('hidden');
    $('#jd-editor').classList.remove('hidden');
    if (source === 'paste') {
      state.currentJd = null;
      $('#add-application').disabled = true;
      $('#job-meta').innerHTML = '<div><strong>手动粘贴的岗位</strong><span>请核对原始招聘信息，手动内容不代表已验证来源</span></div>';
      $('#jd-source').textContent = '用户手动输入';
      $('#jd-editor').focus();
    }
  } else {
    showJdPreview();
  }
}

async function loadHealth() {
  const health = await run(() => api.get('/api/health'));
  if (!health) return;
  state.health = health;
  $('#service-dot').classList.add('online');
  $('#service-label').textContent = `${health.aiProvider === 'mock' ? '本地规则诊断' : 'MaaS 已配置'} · ${health.verifiedJdCount} 个来源岗位`;
}

function formatJobDate(value) {
  if (!value) return '采集时间未知';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return `采集 ${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function jobChannelOf(sourceName = '') {
  const name = String(sourceName);
  if (name.includes('腾讯')) return '腾讯';
  if (name.includes('百度')) return '百度';
  if (name.includes('网易')) return '网易';
  if (name.includes('美团')) return '美团';
  return '其他';
}

function renderJobItems(items, total) {
  state.jds = items;
  state.jobItems = items;
  state.jobTotal = Number(total) || items.length;
  const channels = {};
  for (const item of items) {
    const key = jobChannelOf(item.sourceName);
    channels[key] = (channels[key] || 0) + 1;
  }
  state.jobChannels = channels;
  if (state.jobChannel !== 'all' && !channels[state.jobChannel]) state.jobChannel = 'all';
  $('#job-count').textContent = state.jobTotal;
  if (!items.length) {
    $('#job-list').innerHTML = '<div class="empty-compact">暂未找到匹配的中文岗位。当前只展示有公开来源的记录，可在右侧粘贴 JD 继续分析。</div>';
    return;
  }
  const chips = [['all', `全部 ${items.length}`], ...Object.entries(channels).map(([key, count]) => [key, `${key} ${count}`])]
    .map(([key, label]) => `<button type="button" class="job-chip${state.jobChannel === key ? ' active' : ''}" data-job-channel="${key}">${label}</button>`)
    .join('');
  const visible = state.jobChannel === 'all' ? items : items.filter(item => jobChannelOf(item.sourceName) === state.jobChannel);
  const cards = visible.map(item => {
    const active = state.currentJd?.id === item.id ? 'active' : '';
    const sourceUrl = safeUrl(item.sourceUrl);
    const source = item.sourceName || '来源未标注';
    const shortSource = source.replace(/\s*公开接口$/, '');
    const sourceClass = source.includes('腾讯') ? 'source-tencent' : source.includes('百度') ? 'source-baidu' : source.includes('网易') ? 'source-netease' : source.includes('美团') ? 'source-meituan' : 'source-other';
    const link = sourceUrl === '#' ? '<span class="job-link unavailable">链接缺失</span>' : `<a class="job-link" href="${sourceUrl}" target="_blank" rel="noopener noreferrer" title="打开原始岗位：${escapeHtml(item.title)}">查看原岗 ↗</a>`;
    return `<article class="job-card ${active}"><button class="job-item ${active}" data-job-id="${escapeHtml(item.id)}"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.company)} · ${escapeHtml(item.location)}</small></button><div class="job-card-meta"><div class="job-source-line"><span class="job-source ${sourceClass}" title="${escapeHtml(source)}">来源 · ${escapeHtml(shortSource)}</span>${link}</div><span class="job-date">${formatJobDate(item.collectedAt)}</span></div></article>`;
  }).join('');
  const more = state.jobMode === 'live' && !state.jobExhausted
    ? `<button type="button" class="job-more" data-job-more>加载更多岗位（已显示 ${items.length} 条）</button>`
    : '';
  $('#job-list').innerHTML = `<div class="job-channels">${chips}</div><div class="job-cards">${cards || '<div class="empty-compact">该渠道暂无岗位</div>'}</div>${more}`;
}

async function loadJds(keyword = '') {
  const data = await run(() => api.get(`/api/jds?keyword=${encodeURIComponent(keyword)}`));
  if (!data) return;
  resetRadarFilter();
  state.jobMode = 'library';
  state.jobChannel = 'all';
  state.jobExhausted = false;
  renderJobItems(data.items, data.total);
}

function resetRadarFilter() {
  state.radarFilter = null;
  state.radarBaseJobs = null;
}

function searchKeywordForRole(role = '') {
  const rules = [
    [/后端|Java|Node|Go|Python|PHP/i, '后端'], [/前端|Web|小程序/i, '前端'], [/AI|人工智能|大模型|算法/i, 'AI'],
    [/数据/i, '数据'], [/产品/i, '产品'], [/测试/i, '测试'], [/运维|云原生|云计算|DevOps/i, '运维'],
    [/运营/i, '运营'], [/设计|UI|UX/i, '设计'], [/销售|商务|市场/i, '销售'], [/人力|招聘|HR/i, '人力资源'],
    [/财务|会计|审计|税务/i, '财务'], [/法务|合规|律师/i, '法务'], [/物流|供应链|采购/i, '物流'],
    [/机械|自动化/i, '机械'], [/电子|电气|半导体|芯片/i, '电子'], [/建筑|土木|结构/i, '建筑'],
    [/医疗|医生|护士|护理|药/i, '医疗'], [/教育|教师|教研/i, '教育'], [/翻译/i, '翻译']
  ];
  const match = rules.find(([pattern]) => pattern.test(role));
  return match ? match[1] : String(role || '').replace(/\s+/g, '');
}

async function syncLiveJobs(silent = false, more = false) {
  const keyword = searchKeywordForRole(state.profile?.targetRole || '');
  if (more) {
    state.jobLimit = Math.min(state.jobLimit + 12, 40);
  } else {
    state.jobLimit = 12;
    state.jobExhausted = false;
    state.jobChannel = 'all';
    resetRadarFilter();
  }
  const previousIds = more ? new Set(state.jobItems.map(item => item.id)) : null;
  $('#job-count').textContent = '…';
  $('#job-source-status').textContent = more ? '加载更多' : '正在搜索';
  if (!more) $('#job-list').innerHTML = `<div class="empty-compact">正在联网检索${keyword ? `“${escapeHtml(keyword)}”` : '最新'}中文岗位…</div>`;
  const result = await run(() => api.post('/api/jds/search', { keyword, limit: state.jobLimit }));
  if (!result) {
    $('#job-source-status').textContent = '来源暂不可用';
    if (!more) await loadJds(keyword);
    return;
  }
  const availableSources = new Set((result.items || []).map(item => item.sourceName).filter(Boolean)).size;
  $('#job-source-status').textContent = `${availableSources} 个渠道`;
  state.jobMode = 'live';
  if (!result.items?.length) {
    if (!more) await loadJds(keyword);
    else { state.jobExhausted = true; renderJobItems(state.jobItems, state.jobTotal); toast('没有更多岗位了'); }
    return;
  }
  if (more) {
    const added = result.items.filter(item => !previousIds.has(item.id)).length;
    if (!added || state.jobLimit >= 40) {
      state.jobExhausted = true;
      toast(added ? '已显示全部可获取岗位' : '没有更多岗位了');
    }
  }
  renderJobItems(result.items, result.total);
  if (!silent && !more) toast(`已从 ${availableSources} 个官方来源同步 ${result.items.length} 个中文岗位`);
}

async function selectJd(id) {
  const jd = await run(() => api.get(`/api/jds/${encodeURIComponent(id)}`));
  if (!jd) return;
  state.currentJd = jd;
  state.diagnosis = null;
  state.consultation = null;
  state.activeKeyword = '';
  $('#jd-editor').value = jd.jdText;
  $('#context-role').textContent = jd.title;
  $('#add-application').disabled = false;
  const sourceUrl = safeUrl(jd.sourceUrl);
  const sourceLink = sourceUrl === '#' ? '' : `<a class="job-origin-link" href="${sourceUrl}" target="_blank" rel="noopener noreferrer">打开原始岗位 ↗</a>`;
  const publishDate = jd.publishedAt ? `<span>更新 ${escapeHtml(jd.publishedAt)}</span>` : '';
  $('#job-meta').innerHTML = `<div class="job-detail-head"><strong>${escapeHtml(jd.title)} · ${escapeHtml(jd.company)}</strong><div class="job-detail-meta"><span>${escapeHtml(jd.location)} · ${escapeHtml(jd.salary)}</span>${publishDate}</div><div class="job-detail-source"><span class="source-badge">来源 · ${escapeHtml(jd.sourceName)}</span><span>${formatJobDate(jd.collectedAt)}</span>${sourceLink}</div></div>`;
  $('#jd-source').textContent = `来源：${jd.sourceName}`;
  setJdSource('library');
  loadJds($('#job-search').value.trim());
  showResumePreview();
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? escapeHtml(url.href) : '#';
  } catch { return '#'; }
}

function requireMaterials() {
  if (!getResumeText() || !getJdText()) {
    toast('请先填写简历并选择或粘贴岗位 JD');
    return false;
  }
  return true;
}

async function diagnose() {
  if (!requireMaterials()) return;
  const result = await run(() => api.post('/api/diagnose', { resumeText: getResumeText(), jdText: getJdText(), jdId: state.currentJd?.id || null }));
  if (!result) return;
  state.diagnosis = result;
  state.consultation = null;
  state.appliedSuggestions = new Set();
  state.drawerTab = 'diagnosis';
  state.diagnosisView = 'overview';
  $('#mini-score').textContent = result.matchScore;
  state.lastRewrites = [];
  $('#drawer-summary').textContent = result.summary;
  openDrawer();
  renderDiagnosis(result);
  showResumePreview();
  showJdPreview();
  if (result.warning) toast(result.warning);
}

function openDrawer() {
  $('#insight-drawer').classList.add('open');
  $('.drawer-action').textContent = '收起分析 ↓';
}

function closeDrawer() {
  $('#insight-drawer').classList.remove('open');
  $('.drawer-action').textContent = '展开分析 ↑';
}

function renderDiagnosis(result) {
  const view = state.diagnosisView || 'overview';
  const importanceWeight = { high: 0, medium: 1, low: 2 };
  const orderedGaps = [...result.gaps].sort((a, b) => (importanceWeight[a.importance] ?? 1) - (importanceWeight[b.importance] ?? 1));
  const gapCards = orderedGaps.map(item => {
    const priority = item.importance === 'high' ? '优先补' : item.importance === 'low' ? '可以后补' : '建议补';
    const status = item.importance === 'high' ? '缺少直接证据' : item.importance === 'low' ? '可以补充说明' : '证据不够具体';
    const need = String(item.jdEvidence || `具备 ${item.skill} 相关能力`).replace(/^\s*(?:\d+[.、)]|[一二三四五六七八九十]+[、)])\s*/, '');
    const have = item.resumeEvidence || `没有找到与「${item.skill}」相关的项目、职责或技能描述`;
    return `<article class="gap-card ${escapeHtml(item.importance || 'medium')}"><header class="gap-card-top"><span class="priority-badge">${priority}</span><h4>${escapeHtml(item.skill)}</h4><span class="gap-status">${status}</span></header><div class="gap-compare"><div class="gap-need"><span>岗位要求</span><p>${escapeHtml(need)}</p></div><div class="gap-have"><span>你的简历</span><p>${escapeHtml(have)}</p></div></div><div class="gap-action"><strong>接下来</strong><p>${escapeHtml(item.suggestion || '如果有真实经历，请写清楚：在哪个项目、你负责哪部分、最后取得了什么结果；没有做过就不要添加。')}</p></div></article>`;
  }).join('');

  const applied = state.appliedSuggestions;
  const suggestionCards = result.suggestions.map((item, index) => {
    const requiresData = /\[请补充真实数据/.test(item.suggested);
    const isApplied = applied.has(item.id);
    const fact = item.fact || null;
    const blocked = Boolean(item.blocked) || Boolean(fact && !fact.pass);
    const factBadge = fact
      ? fact.placeholder
        ? '<span class="fact-badge pending">待补真实数据</span>'
        : fact.pass
          ? '<span class="fact-badge pass">✓ 事实一致</span>'
          : `<span class="fact-badge fail">✗ 新增 ${fact.added.map(entry => escapeHtml(entry.value)).join('、')}</span>`
      : '';
    const keywords = (item.keywords || []).length ? `<div class="keyword-chips">${item.keywords.map(skill => `<span>${escapeHtml(skill)}</span>`).join('')}</div>` : '';
    const target = `<span class="rewrite-target">改这里：${escapeHtml(item.target || '简历正文')}</span>`;
    const buttonLabel = isApplied ? '✓ 已更新到简历' : requiresData ? '先补真实数据' : blocked ? '事实校验未通过' : '✓ 一键确认，改到简历';
    const buttonClass = isApplied ? 'secondary applied' : requiresData || blocked ? 'secondary' : 'primary';
    const hint = isApplied ? '这句已经同步到左侧简历' : requiresData ? '这句要先补真实数据，确认后才会写进简历' : blocked ? '改写里出现了原文没有的事实，已拦截，不会写进简历' : '确认用这句替换简历里的原文，只改表达，不新增事实';
    return `<article class="rewrite-card ${isApplied ? 'applied' : ''}"><header><span class="rewrite-number">${String(index + 1).padStart(2, '0')}</span><div><h4>${escapeHtml(item.title || '调整这段简历表达')}</h4><div class="rewrite-meta">${target}${factBadge}${keywords}</div></div></header><div class="rewrite-diff"><div class="rewrite-before"><span>现在的写法</span><p>${escapeHtml(item.original)}</p></div><div class="rewrite-after"><span>改完是这样</span><p>${escapeHtml(item.suggested)}</p></div></div><div class="rewrite-confirm"><span>${hint}</span><button class="button ${buttonClass}" data-apply-suggestion="${escapeHtml(item.id)}" ${requiresData || isApplied || blocked ? 'disabled' : ''}>${buttonLabel}</button></div><div class="rewrite-reason"><span>为什么这样改</span><p>${escapeHtml(item.reason)}</p></div></article>`;
  }).join('');

  const limits = { requiredSkills: 40, experience: 30, keywords: 20, expression: 10 };
  const labels = { requiredSkills: '技能匹配', experience: '项目相关', keywords: '关键词覆盖', expression: '表达完整' };
  const breakdown = Object.entries(limits).map(([key, max]) => {
    const value = Number(result.scoreBreakdown?.[key] || 0);
    const ratio = Math.max(0, Math.min(100, value / max * 100));
    return `<div class="breakdown-row"><div><span>${labels[key]}</span><strong>${value}<small>/${max}</small></strong></div><i><b style="width:${ratio}%"></b></i></div>`;
  }).join('');

  const focusItems = orderedGaps.slice(0, 3).map((item, index) => `<div class="focus-action"><span>${index + 1}</span><div><strong>${escapeHtml(item.skill)}</strong><p>${escapeHtml(item.gapReason || item.suggestion || '需要补充真实经历证据')}</p></div></div>`).join('');
  const matchedSkills = result.matches || [];
  const matched = matchedSkills.length ? `<div class="matched-skills"><span>简历已体现</span><div>${matchedSkills.map(item => `<b>${escapeHtml(item.skill)}</b>`).join('')}</div></div>` : '';
  const readyList = result.suggestions.filter(item => !/\[请补充真实数据/.test(item.suggested) && !applied.has(item.id));
  const primary = result.suggestions[0];
  const primaryRequiresData = primary ? /\[请补充真实数据/.test(primary.suggested) : false;
  const primaryApplied = primary ? applied.has(primary.id) : false;
  const primaryLabel = primaryApplied ? '✓ 已更新到简历' : primaryRequiresData ? '先补真实数据' : '确认，改到简历';
  const primaryClass = primaryApplied ? 'secondary applied' : primaryRequiresData ? 'secondary' : 'primary';
  const primaryAction = primary
    ? `<div class="overview-next-actions"><button class="button ${primaryClass}" data-apply-suggestion="${escapeHtml(primary.id)}" ${primaryRequiresData || primaryApplied ? 'disabled' : ''}>${primaryLabel}</button>${readyList.length > 1 ? `<button class="button secondary" data-apply-all>一键全部改（${readyList.length} 条）</button>` : ''}</div>`
    : '';
  const nextSuggestion = primary ? `<div class="overview-next"><span>可以马上改</span><strong>${escapeHtml(primary.title || '调整简历表达')}</strong><p>${escapeHtml(primary.reason || '调整这句话的顺序，让招聘方先看到岗位要的内容')}</p>${primaryAction}</div>` : '';
  const totalSuggestions = result.suggestions.length;
  const blockedCount = result.suggestions.filter(item => item.fact && !item.fact.pass).length;
  const factBanner = totalSuggestions
    ? `<div class="fact-banner ${blockedCount ? 'warn' : 'ok'}"><strong>${blockedCount ? `已拦截 ${blockedCount} 条` : '事实校验全部通过'}</strong><span>${blockedCount ? '模型试图加入原文没有的事实，这几条已禁用，不会写进简历' : `${totalSuggestions} 条建议都没有新增原文没有的数字、年份或技能`}</span></div>`
    : '';
  const comparable = (result.matches || []).length + (result.gaps || []).length;
  const focusArea = orderedGaps.length
    ? `<div class="focus-list">${focusItems}</div>`
    : comparable
      ? '<div class="focus-empty"><strong>岗位核心要求都有对应证据</strong><p>下一步把最相关的项目放到简历前部，并进入模拟面试检查表达。</p></div>'
      : '<div class="focus-empty neutral"><strong>这次没法逐项比对</strong><p>JD 里没有出现系统认识的技能关键词，不能据此判断你缺少什么。请结合右侧原文人工核对，或换一份 JD 再试。</p></div>';
  const viewTab = (id, label, count) => `<button class="${view === id ? 'active' : ''}" data-diagnosis-view="${id}"><span>${label}</span><small>${count}</small></button>`;

  const overviewPanel = `<div class="diagnosis-panel ${view === 'overview' ? '' : 'hidden'}" data-diagnosis-panel="overview"><div class="overview-layout"><section><div class="result-heading"><div><h3>先做这几件事</h3><p>只列最影响当前岗位投递的行动</p></div><span>${Math.min(orderedGaps.length, 3)} 项</span></div>${focusArea}</section><aside class="overview-side">${matched}${nextSuggestion}${factBanner}<button class="overview-link" data-diagnosis-view="gaps">查看完整差距分析 →</button><button class="overview-link" data-diagnosis-view="rewrites">查看全部改写建议 →</button></aside></div></div>`;
  const gapsPanel = `<div class="diagnosis-panel ${view === 'gaps' ? '' : 'hidden'}" data-diagnosis-panel="gaps"><div class="result-heading"><div><h3>你和岗位差在哪里</h3><p>按重要程度排序，每项都有岗位要求、简历现状和下一步</p></div><span>${orderedGaps.length} 项</span></div>${gapCards ? `<div class="gap-list">${gapCards}</div>` : '<div class="result-empty">没有发现明显的技能缺失项。建议再检查项目成果和个人职责是否写清楚。</div>'}</div>`;
  const readyCount = readyList.length;
  const rewritesActions = `<div class="result-heading-actions">${readyCount ? `<button class="button primary" data-apply-all>一键全部确认（${readyCount} 处）</button>` : ''}<span>${result.suggestions.length} 条</span></div>`;
  const rewritesPanel = `<div class="diagnosis-panel ${view === 'rewrites' ? '' : 'hidden'}" data-diagnosis-panel="rewrites"><div class="result-heading"><div><h3>简历可以怎么改</h3><p>点“确认”就同步改到左边简历，只调整表达和顺序，不编造经历</p></div>${rewritesActions}</div>${suggestionCards ? `<div class="suggestion-list">${suggestionCards}</div>` : '<div class="result-empty"><strong>这次没找到能安全重排的句子</strong><p>系统只帮你换顺序和位置，不会替你加经历。你可以在「项目经历」里写一句“负责__，使用__完成__，结果是__”，或在「专业技能」里列出岗位要求的技术，再点一次诊断。</p></div>'}</div>`;

  $('#drawer-body').innerHTML = `${result.warning ? `<div class="warning-banner">${escapeHtml(result.warning)}</div>` : ''}<section class="diagnosis-overview"><div class="score-panel"><div class="score-ring" style="--score:${result.matchScore}"><div><strong>${result.matchScore}</strong><small>/ 100</small></div></div><p>岗位适配参考分</p></div><div class="diagnosis-conclusion"><p class="eyebrow">结论</p><h3>${escapeHtml(result.summary)}</h3><p>${result.provider === 'mock' ? '当前使用本地规则诊断，适合初步检查。' : '已使用 AI 语义诊断，请结合原文证据确认。'}</p></div><div class="diagnosis-breakdown"><p class="breakdown-title">分数是怎么来的</p>${breakdown}</div></section><nav class="diagnosis-switch" aria-label="诊断内容">${viewTab('overview', '结论总览', '先看')}${viewTab('gaps', '能力差距', orderedGaps.length)}${viewTab('rewrites', '改写建议', result.suggestions.length)}</nav>${overviewPanel}${gapsPanel}${rewritesPanel}`;
}

async function applySuggestion(id) {
  const suggestion = state.diagnosis?.suggestions.find(item => item.id === id);
  if (!suggestion || state.appliedSuggestions.has(id)) return;
  const result = await run(() => api.post('/api/rewrite', { resumeText: getResumeText(), original: suggestion.original, suggested: suggestion.suggested }));
  if (!result) return;
  state.lastRewrites = [suggestion.suggested];
  commitRewrite(result);
  state.appliedSuggestions.add(id);
  renderDiagnosis(state.diagnosis);
  toast('已更新到简历正文，左侧可直接核对');
}

async function applyAllSuggestions() {
  if (!state.diagnosis) return;
  const pending = state.diagnosis.suggestions.filter(item => !/\[请补充真实数据/.test(item.suggested) && !state.appliedSuggestions.has(item.id));
  if (!pending.length) { toast('当前没有可应用的修改'); return; }
  let appliedCount = 0;
  state.lastRewrites = [];
  for (const item of pending) {
    const result = await run(() => api.post('/api/rewrite', { resumeText: getResumeText(), original: item.original, suggested: item.suggested }));
    if (!result) break;
    state.lastRewrites.push(item.suggested);
    commitRewrite(result);
    state.appliedSuggestions.add(item.id);
    appliedCount += 1;
  }
  renderDiagnosis(state.diagnosis);
  toast(appliedCount ? `已把 ${appliedCount} 处修改同步到简历` : '这次没有成功更新，请重试');
}

function commitRewrite(result) {
  $('#resume-editor').value = result.resumeText;
  state.versions.unshift({ name: result.versionName, text: result.resumeText, createdAt: new Date().toISOString() });
  $('#version-name').textContent = '岗位草稿';
  $('#save-state').textContent = '改写已同步';
  persistDraft();
  showResumePreview();
  persistResumeVersion(result.resumeText);
}

function persistResumeVersion(content) {
  api.post('/api/resume/versions', {
    userId: getUserId(),
    versionName: state.currentJd ? `${state.currentJd.title} · 改写版` : '简历改写版',
    content,
    targetJdId: state.currentJd?.id || null
  }).catch(() => {});
}

function exportResume(format) {
  const text = getResumeText().trim();
  if (!text) { toast('简历还是空的，先填写或生成简历'); return; }
  const name = String(state.profile?.displayName || '我的简历').replace(/^#+\s*/, '').trim() || '我的简历';
  if (format === 'txt') {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}-简历.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('已导出 TXT，可直接粘贴到官网');
    return;
  }
  if (format === 'copy') {
    copyResumeText(text);
    return;
  }
  printResumePdf(text, name);
}

async function copyResumeText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('简历全文已复制，可直接粘贴到官网投递页');
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    toast(ok ? '简历全文已复制，可直接粘贴到官网投递页' : '复制失败，请改用 TXT 导出');
  }
}

const PRINT_HEADINGS = /^(?:个人信息|联系方式|求职意向|目标岗位|求职目标|应聘职位|教育背景|教育经历|学历|专业技能|技能清单|技能特长|技能|技术栈|核心能力|项目经历|项目经验|项目实践|工作经历|工作经验|实习经历|校园经历|社会实践|自我评价|个人评价|获奖情况|荣誉奖项|证书|语言能力)\s*[:：]?$/;

function buildPrintBody(text) {
  const lines = String(text).split(/\n/).map(line => line.trim());
  const blocks = [];
  let listOpen = false;
  const closeList = () => {
    if (listOpen) {
      blocks.push('</ul>');
      listOpen = false;
    }
  };
  lines.forEach((line, index) => {
    if (!line) { closeList(); return; }
    if (index === 0 && line.length <= 24 && !/[，。；：、,.;:]/.test(line)) {
      closeList();
      blocks.push(`<h1>${escapeHtml(line)}</h1>`);
      return;
    }
    if (PRINT_HEADINGS.test(line)) {
      closeList();
      blocks.push(`<h2>${escapeHtml(line.replace(/[:：]$/, ''))}</h2>`);
      return;
    }
    const bullet = line.match(/^[-*•·]\s*(.+)$/);
    if (bullet) {
      if (!listOpen) { blocks.push('<ul>'); listOpen = true; }
      blocks.push(`<li>${escapeHtml(bullet[1])}</li>`);
      return;
    }
    closeList();
    blocks.push(`<p>${escapeHtml(line)}</p>`);
  });
  closeList();
  return blocks.join('');
}

function printResumePdf(text, name) {
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(name)}-简历</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;padding:16mm 15mm;font-family:"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif;color:#1c1c1c;font-size:10.5pt;line-height:1.7}h1{font-size:20pt;letter-spacing:.04em;margin:0 0 6px;padding-bottom:8px;border-bottom:2px solid #2f6b4f;break-after:avoid}h2{font-size:11.5pt;color:#234f3b;margin:14px 0 5px;padding-left:8px;border-left:3px solid #2f6b4f;break-after:avoid}p{margin:0 0 4px}ul{margin:2px 0 6px;padding-left:18px}li{margin:0 0 3px;break-inside:avoid}</style></head><body>${buildPrintBody(text)}</body></html>`;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;background:#fff;pointer-events:none';
  document.body.append(frame);
  let started = false;
  let cleanupTimer = null;
  const cleanup = () => {
    if (cleanupTimer) { clearTimeout(cleanupTimer); cleanupTimer = null; }
    if (frame.isConnected) frame.remove();
  };
  const runPrint = () => {
    if (started) return;
    started = true;
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
      toast('已打开打印窗口，目标打印机选“另存为 PDF”即可');
    } catch (error) {
      toast('打印被浏览器拦截，请改用 TXT 或“复制全文”');
      cleanup();
      return;
    }
    try {
      frame.contentWindow.addEventListener('afterprint', () => setTimeout(cleanup, 600), { once: true });
    } catch {}
    cleanupTimer = setTimeout(cleanup, 60000);
  };
  frame.onload = () => setTimeout(runPrint, 120);
  frame.srcdoc = html;
  setTimeout(runPrint, 1200);
}

async function consult() {
  if (!requireMaterials()) return;
  const result = await run(() => api.post('/api/consultations', { resumeText: getResumeText(), jdText: getJdText() }));
  if (!result) return;
  state.consultation = result;
  state.diagnosis = result.diagnosis;
  state.appliedSuggestions = new Set();
  state.drawerTab = 'consultation';
  $('#mini-score').textContent = result.diagnosis.matchScore;
  openDrawer();
  switchDrawerTab('consultation');
  showResumePreview();
  showJdPreview();
}

function renderConsultation(result) {
  if (!result) {
    $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>尚未发起会诊</h3><p>点击顶部“开始会诊”，从机器筛选、招聘者、技术面试和求职策略四个角度检查当前简历。</p></div>';
    return;
  }
  const diagnosis = result.diagnosis;
  const gaps = diagnosis.gaps || [];
  const matches = diagnosis.matches || [];
  const topGap = gaps[0];
  const totalRequirements = gaps.length + matches.length;
  const verdict = topGap
    ? `先补齐「${topGap.skill}」的真实经历，再投递`
    : matches.length
      ? '简历证据基本完整，可以进入投递准备'
      : '先确认岗位方向是否匹配';
  const overview = totalRequirements
    ? `岗位识别到 ${totalRequirements} 项技能要求，简历有 ${matches.length} 项明确证据${gaps.length ? `，还缺 ${gaps.length} 项` : ''}。`
    : '当前 JD 没有识别到可逐项比对的技能，会诊只能作为方向参考。';
  const priority = topGap
    ? `最关键的问题是：简历没有提供「${topGap.skill}」的真实项目证据。仅补关键词不能解决这个问题。`
    : matches.length
      ? `简历已经能证明 ${matches.slice(0, 3).map(item => item.skill).join('、')}，下一步重点是把项目职责和结果讲清楚。`
      : '建议先换一份更具体的 JD，或手动补充岗位要求的核心技能。';
  const actionItems = gaps.length
    ? gaps.slice(0, 3).map((gap, index) => `<div class="consult-todo"><span>${index + 1}</span><div><strong>${escapeHtml(gap.skill)}</strong><p>${escapeHtml(gap.suggestion || '补充真实项目中的职责和结果，没有做过不要添加。')}</p></div></div>`).join('')
    : (diagnosis.suggestions || []).slice(0, 2).map((suggestion, index) => `<div class="consult-todo"><span>${index + 1}</span><div><strong>${escapeHtml(suggestion.title || '优化简历表达')}</strong><p>${escapeHtml(suggestion.reason || '调整项目经历的表达顺序。')}</p></div></div>`).join('') || '<div class="consult-todo empty"><span>✓</span><div><strong>当前没有必须立即修改的硬缺口</strong><p>建议进入模拟面试，确认项目表达能经得住追问。</p></div></div>';
  const roleMeta = {
    ats: { label: '机器筛选', hint: '关键词与格式' },
    hr: { label: '招聘者', hint: '岗位方向与表达' },
    technical: { label: '技术面试官', hint: '技术深度与证据' },
    strategy: { label: '求职策略', hint: '投递优先级' }
  };
  const perspectives = (result.opinions || []).map(item => {
    const meta = roleMeta[item.id] || { label: item.name || '审核视角', hint: '' };
    const risk = (item.risks || [])[0];
    return `<article class="perspective-card"><header><span>${escapeHtml(meta.label)}</span><small>${escapeHtml(meta.hint)}</small></header><p>${escapeHtml(item.summary || risk || '暂无补充意见')}</p>${risk ? `<div class="perspective-risk"><span>需要留意</span>${escapeHtml(risk)}</div>` : ''}</article>`;
  }).join('');
  const conflicts = (result.conflicts || []).map(item => `<div class="consult-caution"><span>需要留意</span><div><strong>${escapeHtml(item.topic)}</strong><p>机器筛选：${escapeHtml(item.atsView)}</p><p>技术面试：${escapeHtml(item.technicalView)}</p><p class="resolution">处理方式：${escapeHtml(item.resolution)}</p></div></div>`).join('');
  $('#drawer-body').innerHTML = `<section class="consult-summary"><div class="consult-score"><strong>${diagnosis.matchScore}</strong><span>/ 100<br>适配参考分</span></div><div class="consult-copy"><p class="eyebrow">会诊结论</p><h3>${escapeHtml(verdict)}</h3><p>${escapeHtml(overview)}</p><p class="consult-priority">${escapeHtml(priority)}</p></div></section><div class="consult-command"><button class="button primary" data-consult-action="rewrite">去修改简历</button><button class="button secondary" data-consult-action="interview">准备模拟面试</button></div><div class="consult-plan"><div class="result-heading"><div><h3>现在先做这些</h3><p>只保留最影响当前岗位的动作，不重复四个角色的话</p></div><span>${gaps.length ? Math.min(gaps.length, 3) : diagnosis.suggestions?.length || 0} 项</span></div><div class="consult-todo-list">${actionItems}</div></div>${conflicts}<details class="consult-roles"><summary><span><strong>四个审核视角</strong><small>需要时再展开查看依据</small></span><span class="consult-expand">展开</span></summary><div class="consult-grid">${perspectives}</div></details>`;
}

function switchDrawerTab(tab) {
  state.drawerTab = tab;
  $$('[data-tab]').forEach(item => item.classList.toggle('active', item.dataset.tab === tab));
  if (tab === 'diagnosis') state.diagnosis ? renderDiagnosis(state.diagnosis) : $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>等待诊断</h3><p>先填写材料并发起诊断。</p></div>';
  if (tab === 'audit') state.audit ? renderAudit() : runAudit();
  if (tab === 'history') renderHistory();
  if (tab === 'consultation') renderConsultation(state.consultation);
  if (tab === 'applications') loadApplications();
}

const AUDIT_STATUS = {
  pass: { label: '通过', cls: 'pass' },
  warn: { label: '要注意', cls: 'warn' },
  fail: { label: '要改', cls: 'fail' }
};

async function runAudit() {
  const resumeText = getResumeText();
  if (!resumeText) { toast('简历还是空的，先填写或生成简历'); return; }
  const result = await run(() => api.post('/api/audit', { resumeText, jdText: getJdText() }));
  if (!result) return;
  state.audit = result;
  openDrawer();
  switchDrawerTab('audit');
}


function renderAudit() {
  const badge = status => AUDIT_STATUS[status] || AUDIT_STATUS.warn;
  const data = state.audit;
  if (!data) {
    $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>还没体检</h3><p>填好简历后点「简历体检」。</p></div>';
    return;
  }
  const { ats, style, match } = data;
  const checks = ats.checks.map(item => {
    const meta = badge(item.status);
    return `<div class="audit-check ${meta.cls}"><span class="audit-badge">${meta.label}</span><div><strong>${escapeHtml(item.label)}</strong><p>${escapeHtml(item.detail)}</p></div></div>`;
  }).join('');
  const fixes = ats.fixes.length
    ? ats.fixes.map((item, index) => `<div class="audit-fix"><span>${index + 1}</span><div><strong>${escapeHtml(item.label)}</strong><p>${escapeHtml(item.fix)}</p></div></div>`).join('')
    : '<div class="audit-empty"><strong>没有需要马上改的问题</strong><p>结构、量化和关键词都过关。</p></div>';
  const styleGroups = style.groups.length ? style.groups.map(group => `<b>${escapeHtml(group.label)} × ${group.count}</b>`).join('') : '<b>没发现模板化表达</b>';
  const styleHits = style.hits.slice(0, 8).map(hit => `<li><span>第 ${hit.line} 行</span><em>${escapeHtml(hit.word)}</em><p>${escapeHtml(hit.tip)}</p></li>`).join('');
  const matchRing = match
    ? `<div class="score-panel"><div class="score-ring match" style="--score:${match.score}"><div><strong>${match.score}</strong><small>/ 100</small></div></div><p>岗位匹配度 · ${escapeHtml(match.level)}</p></div>`
    : '<div class="score-panel"><div class="score-ring empty"><div><strong>--</strong><small>/ 100</small></div></div><p>选一个目标岗位后计算匹配度</p></div>';
  const matrix = match && match.categories.length
    ? `<div class="match-matrix">${match.categories.map(group => `<div class="match-row"><span class="match-cat">${escapeHtml(group.name)}</span><div class="match-chips">${group.matched.map(item => `<b>${escapeHtml(item.term)}</b>`).join('')}${group.missing.map(item => `<b class="gap">${escapeHtml(item.term)}</b>`).join('')}</div></div>`).join('')}</div>`
    : '<p class="audit-notice">选择目标岗位后，这里按类别列出命中与缺失的关键词。</p>';
  const gapPanel = match && match.missing.length
    ? `<div class="match-gaps">${match.missing.slice(0, 5).map(item => {
        const advice = item.advice || {};
        const line = advice.sentence || advice.sample || '';
        return `<div class="match-gap"><div class="match-gap-head"><b>${escapeHtml(item.term)}</b><span>${escapeHtml(item.category)}</span><em>JD 出现 ${item.count} 次</em></div><p class="gap-where"><strong>写在哪</strong>${escapeHtml(advice.where || '项目经历里最相关的一段')}</p>${line ? `<p class="gap-sample"><strong>照着写</strong><code>${escapeHtml(line)}</code></p>` : ''}</div>`;
      }).join('')}</div>`
    : '<p class="audit-notice">没有发现明显缺失的岗位关键词。</p>';
  const FACT_LABELS = { number: '数字结果', year: '时间年份', skill: '技能' };
  const trace = data.facts;
  const factSummary = trace && trace.total
    ? Object.entries(trace.summary).map(([type, count]) => `<b>${FACT_LABELS[type] || type} ${count}</b>`).join('')
    : '';
  const factLines = trace && trace.lines.length
    ? trace.lines.slice(0, 10).map(group => {
        const chips = group.facts.map(fact => `<span class="fact-chip ${fact.type}">${escapeHtml(fact.value)}</span>`).join('');
        return `<div class="fact-line"><span class="fact-ln">L${group.line}</span><div class="fact-chips">${chips}</div><p>${escapeHtml(group.facts[0].context)}</p></div>`;
      }).join('')
    : '';
  const factPanel = `<section class="fact-panel"><div class="match-head"><h4>事实溯源</h4><span>${trace ? trace.total : 0} 条可核验事实</span></div>${factSummary ? `<div class="fact-summary">${factSummary}</div>` : ''}${factLines ? `<div class="fact-lines">${factLines}</div>` : '<p class="audit-notice">简历里还没有可核验的数字、年份或技能，改写时也就没有事实可对照。</p>'}<p class="audit-notice">每个数字和技能都标了所在行号；改写如果多出原文没有的事实，会标红并拦截。</p></section>`;
  $('#drawer-body').innerHTML = `<section class="audit-overview"><div class="score-panel"><div class="score-ring" style="--score:${ats.score}"><div><strong>${ats.score}</strong><small>/ 100</small></div></div><p>简历体检分 · ${escapeHtml(ats.level)}</p></div><div class="diagnosis-conclusion"><p class="eyebrow">体检结论</p><h3>${escapeHtml(ats.summary)}</h3><p>${ats.passed}/${ats.total} 项通过 · AI 味 ${style.score} 分（${escapeHtml(style.level)}）${match ? ` · 关键词覆盖 ${Math.round(match.skillCoverage * 100)}%` : ''}</p></div>${matchRing}</section><section class="match-panel"><div class="match-head"><h4>岗位关键词矩阵</h4><span>${match ? `已覆盖 ${match.matched.length} / ${match.total}` : '未选岗位'}</span></div>${matrix}<p class="audit-notice">${escapeHtml(match ? match.notice : '在左侧选择一个目标岗位，实时计算关键词覆盖与文本相似度。')}</p></section>${factPanel}<div class="audit-grid"><section><h4>检查项</h4><div class="audit-checks">${checks}</div></section><section><h4>优先修复</h4><div class="audit-fixes">${fixes}</div><h4>AI 痕迹</h4><div class="audit-style">${styleGroups}${styleHits ? `<ul>${styleHits}</ul>` : ''}</div></section></div><section class="match-gap-panel"><h4>缺失关键词怎么补</h4>${gapPanel}</section>`;
}

function buildResumeFromProfile() {
  const profile = state.profile;
  if (!profile) { openProfile(); return; }
  const displayName = String(profile.displayName || '').replace(/^#+\s*/, '').trim();
  const intention = [profile.targetRole, profile.targetCity, profile.salaryRange].filter(Boolean).join('｜');
  const sections = [];
  if (displayName) sections.push(displayName);
  if (intention) sections.push(`求职意向：${intention}`);
  if (profile.skills) sections.push(`专业技能\n${profile.skills}`);
  if (profile.projects) sections.push(`项目经历\n${profile.projects}`);
  if (profile.experience) sections.push(`实习与工作经历\n${profile.experience}`);
  $('#resume-editor').value = sections.join('\n\n');
  $('#version-name').textContent = '档案生成草稿';
  persistDraft();
  showResumeEditor();
  toast('已根据本人档案生成草稿，请继续核对');
}

function setProfileError(message = '', showRetry = false) {
  const element = $('#profile-form-error');
  element.replaceChildren();
  element.classList.toggle('hidden', !message);
  if (!message) return;
  const text = document.createElement('span');
  text.textContent = message;
  element.append(text);
  if (showRetry) {
    const retryButton = document.createElement('button');
    retryButton.type = 'button';
    retryButton.className = 'retry-button';
    retryButton.textContent = '重试保存';
    retryButton.addEventListener('click', () => $('#profile-form').requestSubmit());
    element.append(retryButton);
  }
}

function toggleCustomRoleInput() {
  const isCustom = $('#profile-target-role').value === OTHER_ROLE;
  $('#custom-role-label').classList.toggle('hidden', !isCustom);
  $('#profile-target-role-custom').required = isCustom;
  if (!isCustom) $('#profile-target-role-custom').value = '';
}

function populateRoleOptions(categoryName, selectedRole = '') {
  const roleSelect = $('#profile-target-role');
  const category = roleCategories.find(item => item.name === categoryName);
  if (!category) {
    roleSelect.innerHTML = '<option value="">请先选择岗位大类</option>';
    roleSelect.disabled = true;
    toggleCustomRoleInput();
    return;
  }
  const roles = [...category.roles];
  if (selectedRole && selectedRole !== OTHER_ROLE && !roles.includes(selectedRole)) roles.push(selectedRole);
  roleSelect.innerHTML = `<option value="">请选择具体岗位</option>${roles.map(role => `<option value="${escapeHtml(role)}">${escapeHtml(role)}</option>`).join('')}<option value="${OTHER_ROLE}">其他岗位（手动填写）</option>`;
  roleSelect.disabled = false;
  roleSelect.value = selectedRole || '';
  toggleCustomRoleInput();
}

function initializeRoleOptions() {
  const categorySelect = $('#profile-target-category');
  categorySelect.innerHTML = `<option value="">请选择岗位大类</option>${roleCategories.map(category => `<option value="${escapeHtml(category.name)}">${escapeHtml(category.name)}</option>`).join('')}`;
}

function openProfile() {
  const profile = state.profile || {};
  initializeRoleOptions();
  setProfileError();
  const legacyCategories = {
    '后端开发': '信息技术与互联网', '前端与全栈': '信息技术与互联网', 'AI 与数据': '信息技术与互联网',
    '云计算与运维': '信息技术与互联网', '测试与安全': '信息技术与互联网', '产品与运营': '产品与项目管理'
  };
  const storedCategory = profile.targetCategory || categoryForRole(profile.targetRole || '');
  const category = legacyCategories[storedCategory] || storedCategory;
  $('#profile-user-id').value = profile.userId || getUserId();
  $('#profile-display-name').value = profile.displayName || '';
  $('#profile-target-category').value = category;
  populateRoleOptions(category, profile.targetRole || '');
  $('#profile-target-city').value = profile.targetCity || '';
  $('#profile-salary').value = profile.salaryRange || '不限';
  $('#profile-skills').value = profile.skills || '';
  $('#profile-projects').value = profile.projects || '';
  $('#profile-experience').value = profile.experience || '';
  $('#profile-exclusions').value = profile.exclusions || '';
  openDialog('onboarding-dialog');
}

function getUserId() {
  let userId = localStorage.getItem('zhiyin_user_id');
  if (!userId) {
    userId = crypto.randomUUID();
    localStorage.setItem('zhiyin_user_id', userId);
  }
  return userId;
}

async function saveProfile(event) {
  event.preventDefault();
  setProfileError();
  const submitButton = $('#profile-submit');
  if (submitButton.disabled) return;
  const selectedRole = $('#profile-target-role').value;
  const targetRole = selectedRole === OTHER_ROLE ? $('#profile-target-role-custom').value.trim() : selectedRole;
  const displayName = $('#profile-display-name').value.trim();
  const targetCategory = $('#profile-target-category').value;
  if (!displayName) { setProfileError('请先填写称呼'); return; }
  if (!targetCategory) { setProfileError('请选择岗位大类'); return; }
  if (!targetRole) { setProfileError(selectedRole === OTHER_ROLE ? '请手动填写目标岗位' : '请选择目标岗位'); return; }
  const payload = {
    userId: $('#profile-user-id').value || getUserId(),
    displayName,
    targetCategory,
    targetRole,
    targetCity: $('#profile-target-city').value,
    salaryRange: $('#profile-salary').value,
    skills: $('#profile-skills').value,
    projects: $('#profile-projects').value,
    experience: $('#profile-experience').value,
    exclusions: $('#profile-exclusions').value
  };
  submitButton.disabled = true;
  submitButton.textContent = '正在保存…';
  try {
    const profile = await api.post('/api/profile', payload);
    state.profile = profile;
    updateProfileUi();
    closeDialog('onboarding-dialog');
    try { localStorage.setItem('zhiyin_profile', JSON.stringify(profile)); } catch { }
    buildResumeFromProfile();
    toast('职业档案已保存，正在联网检索中文岗位');
    syncLiveJobs(false);
  } catch (error) {
    setProfileError(`保存失败：${error.message}。已填写的内容会保留，可以直接重试。`, true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = '保存并生成简历草稿';
  }
}

function updateProfileUi() {
  const profile = state.profile;
  $('#profile-name').textContent = profile?.displayName || '访客用户';
  $('#profile-target').textContent = profile?.targetRole || '尚未建立职业档案';
  $('#avatar').textContent = profile?.displayName?.slice(0, 1) || '访';
  $('#context-role').textContent = state.currentJd?.title || profile?.targetRole || '未选择目标岗位';
}

async function loadApplications() {
  const items = await run(() => api.get('/api/applications'));
  if (!items) return;
  $('#drawer-body').innerHTML = items.length ? `<table class="application-table"><thead><tr><th>岗位</th><th>状态</th><th>创建时间</th></tr></thead><tbody>${items.map(item => `<tr><td>${escapeHtml(item.jobTitle || item.jdId)}</td><td><select data-application-id="${item.id}">${['saved','preparing','applied','interviewing','offer','rejected'].map(status => `<option value="${status}" ${item.status === status ? 'selected' : ''}>${({saved:'已收藏',preparing:'准备中',applied:'已投递',interviewing:'面试中',offer:'Offer',rejected:'已结束'})[status]}</option>`).join('')}</select></td><td>${new Date(item.createdAt).toLocaleString('zh-CN')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty-state horizontal"><h3>投递清单为空</h3><p>选择一个来源岗位后，可将其加入清单并手动维护进度。</p></div>';
}

async function addApplication() {
  if (!state.currentJd) return;
  const result = await run(() => api.post('/api/applications', { jdId: state.currentJd.id, jobTitle: `${state.currentJd.title} · ${state.currentJd.company}` }));
  if (result) toast('已加入投递台账，不会自动向招聘平台投递');
}

async function updateApplication(id, status) {
  const result = await run(() => api.patch(`/api/applications/${id}`, { status }));
  if (result) toast('投递状态已更新');
}

async function showRadar() {
  openDrawer();
  $$('[data-tab]').forEach(item => item.classList.remove('active'));
  $('#drawer-summary').textContent = '正在分析当前来源岗位与求职偏好…';
  $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>岗位雷达加载中</h3><p>正在读取岗位快照并计算匹配顺序。</p></div>';
  const result = await run(() => api.post('/api/jds/radar', { resumeText: getResumeText(), preferences: { exclusions: state.profile?.exclusions || '' } }));
  if (!result) {
    $('#drawer-summary').textContent = '岗位雷达暂时不可用';
    $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>岗位雷达加载失败</h3><p>请确认后端服务已启动，然后再次点击“岗位雷达”。</p></div>';
    return;
  }
  if (state.radarBaseJobs) renderJobItems(state.radarBaseJobs, state.radarBaseJobs.length);
  state.radar = result;
  state.radarFilter = null;
  state.radarBaseJobs = null;
  renderRadar(result);
}

function filterRadarItems(result, filter) {
  if (!filter) return result.items;
  const source = filter.type === 'category'
    ? result.clusters.find(item => item.category === filter.value)
    : filter.type === 'skill' ? result.opportunities.find(item => item.skill === filter.value) : null;
  if (!source) return [];
  const ids = new Set(source.jobIds || []);
  return result.items.filter(item => ids.has(item.id));
}

function renderRadar(result) {
  const filter = state.radarFilter;
  const visibleItems = filterRadarItems(result, filter);
  const clusters = result.clusters.map(item => {
    const active = filter?.type === 'category' && filter.value === item.category;
    return `<button type="button" class="radar-cluster ${active ? 'active' : ''}" data-radar-filter="category" data-radar-value="${escapeHtml(item.category)}" aria-pressed="${active}"><strong>${escapeHtml(item.category)}</strong><small>${item.count} 个岗位</small><span class="radar-filter-hint">${active ? '已筛选' : '筛选'}</span></button>`;
  }).join('');
  const maxOpportunity = Math.max(1, ...result.opportunities.map(item => item.relatedJobCount));
  const opportunities = result.opportunities.slice(0, 9).map(item => {
    const active = filter?.type === 'skill' && filter.value === item.skill;
    return `<button type="button" class="radar-opportunity ${active ? 'active' : ''}" data-radar-filter="skill" data-radar-value="${escapeHtml(item.skill)}" aria-pressed="${active}"><span class="radar-opportunity-head"><strong>${escapeHtml(item.skill)}</strong><span>${item.relatedJobCount} 个岗位</span></span><span class="radar-meter"><i style="width:${Math.max(8, Math.round(item.relatedJobCount / maxOpportunity * 100))}%"></i></span><span class="radar-opportunity-copy">${active ? '已筛选当前目录' : '点击筛选相关岗位'}</span></button>`;
  }).join('');
  const rows = visibleItems.map(item => `<tr><td><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.company)} · ${escapeHtml(item.location)}</small></td><td><span class="radar-score">${item.matchScore}</span></td><td>${escapeHtml(item.recommendationReason)}</td><td><button class="button secondary" data-radar-job="${escapeHtml(item.id)}">查看岗位</button></td></tr>`).join('');
  const filterLabel = filter?.type === 'category' ? `岗位簇 ${filter.value}` : filter?.type === 'skill' ? `技能 ${filter.value}` : '';
  const filterBar = filter ? `<div class="radar-filter-bar"><span>当前筛选：<strong>${escapeHtml(filterLabel)}</strong> · ${visibleItems.length} 个岗位</span><button type="button" data-radar-clear>清除筛选</button></div>` : '';
  $('#drawer-summary').textContent = `岗位雷达：${result.total} 个可见岗位，${result.clusters.length} 个岗位簇`;
  $('#drawer-body').innerHTML = `<div class="radar-overview"><div><strong>${result.total}</strong><span>可见岗位</span></div><div><strong>${result.clusters.length}</strong><span>岗位簇</span></div><div><strong>${result.excludedCount}</strong><span>按偏好排除</span></div><p>${escapeHtml(result.notice)}</p></div>${filterBar}<section class="radar-section"><div class="radar-section-head"><div><h3>岗位簇</h3><p>点击岗位簇筛选当前目录</p></div></div><div class="radar-cluster-list">${clusters || '<span class="radar-muted">暂无可展示的岗位簇</span>'}</div></section><section class="radar-section"><div class="radar-section-head"><div><h3>机会提升参考</h3><p>点击技能筛选要求该技能的相关岗位</p></div><span>${Math.min(result.opportunities.length, 9)} 项</span></div><div class="radar-opportunity-grid">${opportunities || '<div class="radar-muted">当前没有可识别的提升项</div>'}</div><p class="radar-note">关联数量只表示岗位要求中出现该技能，不代表补充关键词后就能获得投递资格。</p></section><section class="radar-section"><div class="radar-section-head"><div><h3>岗位排序</h3><p>点击上方卡片可筛选岗位</p></div><span>${visibleItems.length} 个</span></div><div class="radar-table-wrap"><table class="application-table radar-table"><thead><tr><th>岗位</th><th>覆盖</th><th>排序理由</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="4">当前筛选下没有岗位</td></tr>'}</tbody></table></div></section>`;
}

function setRadarFilter(type, value) {
  if (!state.radar) return;
  const same = state.radarFilter?.type === type && state.radarFilter?.value === value;
  if (!state.radarBaseJobs) state.radarBaseJobs = state.jds.slice();
  state.radarFilter = same ? null : { type, value };
  const visibleItems = filterRadarItems(state.radar, state.radarFilter);
  if (state.radarFilter) {
    const ids = new Set(visibleItems.map(item => item.id));
    const directoryJobs = state.radarBaseJobs.filter(job => ids.has(job.id));
    renderJobItems(directoryJobs, directoryJobs.length);
    toast(`已筛选当前目录：${visibleItems.length} 个岗位`);
  } else {
    renderJobItems(state.radarBaseJobs, state.radarBaseJobs.length);
    state.radarBaseJobs = null;
  }
  renderRadar(state.radar);
  requestAnimationFrame(() => $('.radar-table-wrap')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
}

function openInterview() {
  if (!requireMaterials()) return;
  openDialog('interview-dialog');
}

async function startInterview() {
  const result = await run(() => api.post('/api/interviews', { resumeText: getResumeText(), jdText: getJdText() }));
  if (!result) return;
  state.interview = result;
  renderInterview();
}

function renderInterview() {
  const session = state.interview;
  if (!session) return;
  if (session.status === 'completed') { showInterviewReport(); return; }
  const question = session.currentQuestion;
  const history = session.turns.map(turn => `<div class="turn-item"><strong>${escapeHtml(turn.skill)} · ${turn.stage === 'followUp' ? '深挖追问' : '初始问题'} · ${turn.score} 分</strong><br>${escapeHtml(turn.answer)}<br><span>${escapeHtml(turn.evaluation)}</span></div>`).join('');
  $('#interview-content').innerHTML = `${history}<div class="interview-question"><div class="question-meta">${escapeHtml(question.skill)} · ${question.stage === 'followUp' ? '知识点深挖' : `第 ${session.currentIndex + 1} 题`} · 难度 ${question.difficulty}/5</div><h3>${escapeHtml(question.question)}</h3></div><textarea class="interview-answer" id="interview-answer" placeholder="根据自己的真实经历回答，不会由 AI 代替你编造项目细节。"></textarea><div class="interview-actions"><span>已回答 ${session.progress.answered} 次 · 共 ${session.progress.total} 个主题</span><button class="button primary" id="submit-answer">提交并继续追问</button></div>`;
  $('#submit-answer').addEventListener('click', submitAnswer);
  $('#interview-answer').focus();
}

async function submitAnswer() {
  const answer = $('#interview-answer').value.trim();
  if (!answer) { toast('请先填写回答'); return; }
  const result = await run(() => api.post(`/api/interviews/${state.interview.id}/answers`, { answer }));
  if (!result) return;
  state.interview = result;
  renderInterview();
}

async function showInterviewReport() {
  const report = await run(() => api.get(`/api/interviews/${state.interview.id}/report`));
  if (!report) return;
  $('#interview-content').innerHTML = `<p class="eyebrow">READINESS REPORT</p><div class="report-score">${report.readinessScore}<small>/100</small></div><h3>岗位准备度报告</h3><p>${escapeHtml(report.notice)}</p><div class="gap-list">${report.knowledgeGaps.length ? report.knowledgeGaps.map(item => `<div class="gap-item"><strong>${escapeHtml(item.skill)}</strong><p>${escapeHtml(item.suggestion)}</p></div>`).join('') : '<p>本次未触发明显表达风险，仍建议人工复核技术回答。</p>'}</div><div class="modal-actions"><button class="button secondary" id="restart-interview">重新面试</button><button class="button primary" data-close="interview-dialog">返回工作台</button></div>`;
  $('#restart-interview').addEventListener('click', startInterview);
  $('[data-close="interview-dialog"]').addEventListener('click', () => closeDialog('interview-dialog'));
}

function formatDateTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '时间未知';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function scoreLevel(score) {
  if (score >= 80) return { text: '匹配良好', className: 'good' };
  if (score >= 60) return { text: '有待提升', className: 'mid' };
  return { text: '差距较大', className: 'low' };
}

async function renderHistory() {
  $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>正在读取诊断历史</h3><p>统计最近 10 次诊断的适配分变化。</p></div>';
  const history = await run(() => api.get('/api/diagnose/history'));
  if (!history) return;
  state.history = history;
  if (!history.length) {
    $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>还没有诊断记录</h3><p>完成一次诊断后，这里会记录适配分变化，帮助你判断改简历到底有没有效果。</p></div>';
    return;
  }
  const recent = history.slice(0, 10).reverse();
  const bars = recent.map(item => {
    const score = Number(item.matchScore) || 0;
    const level = scoreLevel(score);
    return `<div class="trend-bar ${level.className}" title="${formatDateTime(item.createdAt)} · ${score} 分"><span style="height:${Math.max(8, score)}%"></span><small>${score}</small></div>`;
  }).join('');
  const latestScore = Number(recent[recent.length - 1].matchScore) || 0;
  const list = history.slice(0, 10).map(item => {
    const score = Number(item.matchScore) || 0;
    const level = scoreLevel(score);
    return `<div class="history-item"><span class="history-score ${level.className}">${score}</span><div class="history-meta"><strong>${level.text}</strong><small>${formatDateTime(item.createdAt)}</small></div></div>`;
  }).join('');
  $('#drawer-body').innerHTML = `<div class="history-head"><h3 class="section-title">最近 ${recent.length} 次适配分走势</h3><span class="history-latest">最新 ${latestScore} 分</span></div><div class="history-trend">${bars}</div><div class="history-list">${list}</div><p class="history-note">适配分只反映简历与岗位的文字匹配，不代表录用结果。修改简历后可再次诊断对比。</p>`;
}

async function showVersions() {
  openDrawer();
  $$('[data-tab]').forEach(item => item.classList.remove('active'));
  $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>正在读取版本记录</h3><p>本地会话版本与已保存版本会一起列出。</p></div>';
  let remote = [];
  try {
    remote = await api.get(`/api/resume/versions?userId=${encodeURIComponent(getUserId())}`);
  } catch {
    remote = [];
  }
  const remoteItems = (remote || []).map(item => ({ name: item.versionName, text: item.content, createdAt: item.createdAt, remote: true }));
  const seen = new Set(remoteItems.map(item => `${item.name}|${String(item.text).slice(0, 120)}`));
  const localItems = state.versions
    .filter(item => !seen.has(`${item.name}|${String(item.text).slice(0, 120)}`))
    .map(item => ({ ...item, remote: false }));
  state.versionItems = [...localItems, ...remoteItems];
  if (!state.versionItems.length) {
    $('#drawer-body').innerHTML = '<div class="empty-state horizontal"><h3>暂无版本记录</h3><p>应用诊断建议或导入简历后会自动保留版本，可随时恢复。</p></div>';
    return;
  }
  const cards = state.versionItems.map((version, index) => `<div class="version-item"><div class="version-item-head"><strong>${escapeHtml(version.name)}</strong><span class="version-tag${version.remote ? ' remote' : ''}">${version.remote ? '已保存' : '本次会话'}</span><span class="version-time">${formatDateTime(version.createdAt)}</span></div><p>${escapeHtml(String(version.text || '').slice(0, 180))}…</p><button type="button" class="version-restore" data-restore-version="${index}">恢复此版本</button></div>`).join('');
  $('#drawer-body').innerHTML = `<h3 class="section-title">简历版本 · 共 ${state.versionItems.length} 条</h3><div class="version-list">${cards}</div>`;
}

async function showSettings() {
  const health = state.health;
  $('#settings-content').innerHTML = `<div class="setting-row"><strong>后端服务</strong><span>${health ? '运行正常' : '尚未连接'}</span></div><div class="setting-row"><strong>AI 提供方</strong><span>${escapeHtml(health?.aiProvider || '未知')}</span></div><div class="setting-row"><strong>公开来源岗位</strong><span>${health?.verifiedJdCount ?? 0} 个</span></div><div class="setting-row"><strong>简历草稿</strong><span>仅保存在当前浏览器</span></div><div class="setting-row"><strong>自动投递</strong><span>未启用，需用户在招聘平台确认</span></div><section class="eval-block" id="eval-block"><h4>能力评测</h4><p class="eval-loading">读取中…</p></section><p class="privacy-note">密钥只从服务端环境变量读取，不会传入浏览器。生产环境需接入正式身份认证和持久化存储。</p>`;
  openDialog('settings-dialog');
  let report = null;
  try { report = await api.get('/api/eval-report'); } catch { report = null; }
  const block = $('#eval-block');
  if (!block) return;
  if (!report) {
    block.innerHTML = '<h4>能力评测</h4><p class="eval-loading">还没有评测数据。运行 npm run eval:rewrite 生成报告后再看。</p>';
    return;
  }
  const next = report.overall?.next || {};
  const pct = value => `${Math.round((value || 0) * 100)}%`;
  const maas = report.maas || {};
  const maasRate = report.overall?.maas?.factViolationRate || 0;
  const maasNote = maas.groups
    ? `<div class="eval-maas"><span>DeepSeek 对照组 ${maas.groups} 组真实调用</span><b>原始违规率 ${pct(maasRate)}</b><b>职引拦截 ${maas.blocked} 条</b></div>`
    : '';
  block.innerHTML = `<h4>能力评测 <small>${report.jobCount} 组真实 JD</small></h4><div class="eval-metrics"><div><b>${pct(next.factViolationRate)}</b><span>事实违规率</span></div><div><b>${pct(next.applicableRate)}</b><span>可一键应用</span></div><div><b>${next.types || 0}</b><span>改写策略</span></div><div><b>${next.total || 0}</b><span>改写条数</span></div></div>${maasNote}<p class="eval-note">规则引擎在 ${report.jobCount} 组真实 JD 上产出 ${next.total || 0} 条改写，没有一条引入原文没有的数字、年份或技能。${maas.groups ? '模型原始违规率衡量的是「模型自己会不会编」，被拦截的建议不会写进简历。' : '当前未配置 MaaS，本数据只含规则引擎，不掺模型组数据。'}</p>`;
}

function bindEvents() {
  $('#diagnose-button').addEventListener('click', diagnose);
  $('#consult-button').addEventListener('click', consult);
  $('#resume-editor').addEventListener('input', persistDraft);
  $('#resume-editor').addEventListener('paste', () => {
    if ($('#resume-editor').value.trim()) return;
    setTimeout(() => {
      const pastedText = getResumeText();
      if (pastedText.length >= 30) autoFormatResume(pastedText, '粘贴简历');
    }, 60);
  });
  $('#jd-editor').addEventListener('input', () => { state.diagnosis = null; });
  $('#resume-edit-mode').addEventListener('click', showResumeEditor);
  $('#resume-preview-mode').addEventListener('click', showResumePreview);
  $('#build-from-profile').addEventListener('click', buildResumeFromProfile);

  $('#resume-upload-button').addEventListener('click', () => $('#resume-file').click());
  $('#resume-file').addEventListener('change', importResume);
  $('#job-list').addEventListener('click', event => {
    const channel = event.target.closest('[data-job-channel]');
    if (channel) {
      state.jobChannel = channel.dataset.jobChannel;
      renderJobItems(state.jobItems, state.jobTotal);
      return;
    }
    if (event.target.closest('[data-job-more]')) { syncLiveJobs(true, true); return; }
    const button = event.target.closest('[data-job-id]');
    if (button) selectJd(button.dataset.jobId);
  });
  $('#job-search').addEventListener('input', debounce(event => loadJds(event.target.value.trim()), 300));
  $('#refresh-jobs').addEventListener('click', () => syncLiveJobs(false));
  $$('[data-jd-source]').forEach(item => item.addEventListener('click', () => setJdSource(item.dataset.jdSource)));
  $('#jd-preview').addEventListener('click', event => {
    const keyword = event.target.closest('[data-keyword]');
    if (!keyword) return;
    state.activeKeyword = keyword.dataset.keyword;
    showResumePreview();
    toast(`已在简历中定位 ${state.activeKeyword}；没有高亮表示当前版本未覆盖`);
  });
  $('#drawer-toggle').addEventListener('click', () => $('#insight-drawer').classList.contains('open') ? closeDrawer() : openDrawer());
  $$('[data-tab]').forEach(item => item.addEventListener('click', () => switchDrawerTab(item.dataset.tab)));
  $('#drawer-body').addEventListener('click', event => {
    const consultAction = event.target.closest('[data-consult-action]')?.dataset.consultAction;
    if (consultAction === 'rewrite') {
      state.diagnosisView = 'rewrites';
      switchDrawerTab('diagnosis');
      return;
    }
    if (consultAction === 'interview') {
      closeDrawer();
      openInterview();
      return;
    }
    const diagnosisView = event.target.closest('[data-diagnosis-view]');
    if (diagnosisView) {
      state.diagnosisView = diagnosisView.dataset.diagnosisView;
      state.drawerTab = 'diagnosis';
      renderDiagnosis(state.diagnosis);
      return;
    }
    const suggestion = event.target.closest('[data-apply-suggestion]');
    if (suggestion) applySuggestion(suggestion.dataset.applySuggestion);
    if (event.target.closest('[data-apply-all]')) { applyAllSuggestions(); return; }
    const version = event.target.closest('[data-restore-version]');
    if (version) restoreVersion(Number(version.dataset.restoreVersion));
    const radarFilter = event.target.closest('[data-radar-filter]');
    if (radarFilter) {
      setRadarFilter(radarFilter.dataset.radarFilter, radarFilter.dataset.radarValue);
      return;
    }
    if (event.target.closest('[data-radar-clear]')) {
      if (state.radarFilter) setRadarFilter(state.radarFilter.type, state.radarFilter.value);
      return;
    }
    const radarJob = event.target.closest('[data-radar-job]');
    if (radarJob) selectJd(radarJob.dataset.radarJob);
  });
  $('#drawer-body').addEventListener('change', event => { if (event.target.dataset.applicationId) updateApplication(event.target.dataset.applicationId, event.target.value); });
  $('#add-application').addEventListener('click', addApplication);
  $('#profile-form').addEventListener('submit', saveProfile);
  $('#skip-onboarding').addEventListener('click', () => closeDialog('onboarding-dialog'));
  $('#ocr-upload-button').addEventListener('click', () => $('#ocr-file').click());
  $('#ocr-file').addEventListener('change', recognizeOcr);
  $('#start-interview').addEventListener('click', startInterview);
  $('#collapse-sidebar').addEventListener('click', () => $('#sidebar').classList.toggle('collapsed'));
  $('#profile-target-category').addEventListener('change', event => {
    setProfileError();
    populateRoleOptions(event.target.value);
  });
  $('#profile-target-role').addEventListener('change', () => {
    setProfileError();
    toggleCustomRoleInput();
  });
  $$('[data-action]').forEach(item => item.addEventListener('click', event => {
    event.preventDefault();
    const action = item.dataset.action;
    if (item.classList.contains('nav-item') || action === 'workspace') setActiveNav(action);
    if (action === 'profile') openProfile();
    if (action === 'consult') consult();
    if (action === 'interview') openInterview();
    if (action === 'applications') { openDrawer(); switchDrawerTab('applications'); }
    if (action === 'versions') showVersions();
    if (action === 'settings') showSettings();
    if (action === 'radar') { setJdSource('library'); showRadar(); }
    if (action === 'workspace') setActiveNav('workspace');
  }));
  $('#export-button').addEventListener('click', event => {
    event.stopPropagation();
    $('#export-menu').classList.toggle('hidden');
  });
  document.addEventListener('click', event => {
    const close = event.target.closest('[data-close]');
    if (close) closeDialog(close.dataset.close);
    const exportItem = event.target.closest('[data-export]');
    if (exportItem) {
      $('#export-menu').classList.add('hidden');
      exportResume(exportItem.dataset.export);
      return;
    }
    if (!event.target.closest('#export-menu') && !event.target.closest('#export-button')) $('#export-menu')?.classList.add('hidden');
  });
}

function restoreVersion(index) {
  const version = state.versionItems[index] || state.versions[index];
  if (!version) return;
  $('#resume-editor').value = version.text;
  $('#version-name').textContent = version.name;
  persistDraft();
  showResumePreview();
  toast('已恢复所选版本');
}

async function autoFormatResume(rawText, sourceLabel = '粘贴内容') {
  const source = String(rawText || '').trim();
  if (source.length < 30) return false;
  if (state.formatting) return false;
  if (source.length > 50000) {
    toast('简历文本不能超过 5 万字');
    return false;
  }
  state.formatting = true;
  const previousText = getResumeText();
  $('#version-name').textContent = '正在整理…';
  const result = await run(() => api.post('/api/resume/format', { resumeText: source }));
  state.formatting = false;
  if (!result) {
    if (!previousText) {
      $('#resume-editor').value = source;
      persistDraft();
    }
    $('#version-name').textContent = '原始版本';
    toast('自动整理暂时不可用，简历原文已保留');
    return false;
  }
  if (result.resumeText === source) {
    $('#resume-editor').value = source;
    $('#version-name').textContent = '结构化简历';
    persistDraft();
    showResumeEditor();
    toast('简历已经是结构化格式，可直接编辑');
    return true;
  }
  if (previousText && previousText !== source) {
    state.versions.unshift({ name: '整理前版本', text: previousText, createdAt: new Date().toISOString() });
  }
  state.versions.unshift({ name: `${sourceLabel}原文`, text: source, createdAt: new Date().toISOString() });
  state.versions.unshift({ name: '自动整理草稿', text: result.resumeText, createdAt: new Date().toISOString() });
  $('#resume-editor').value = result.resumeText;
  $('#version-name').textContent = '自动整理草稿';
  persistDraft();
  showResumeEditor();
  const warning = result.warnings?.[0];
  toast(warning || '已自动整理为简历草稿，原文可在“简历版本”中恢复');
  return true;
}

async function importResume(event) {
  const file = event.target.files[0];
  if (!file) return;
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (!['txt', 'md', 'markdown'].includes(extension) && !file.type.startsWith('text/')) {
    toast('目前支持 TXT 和 Markdown 文件；PDF、Word 请先转换为文本');
    event.target.value = '';
    return;
  }
  if (file.size > 1024 * 1024) { toast('文本文件不能超过 1MB'); return; }
  const rawText = await file.text();
  $('#resume-editor').value = rawText;
  persistDraft();
  showResumeEditor();
  event.target.value = '';
  await autoFormatResume(rawText, '导入文件');
}

async function recognizeOcr(event) {
  const file = event.target.files[0];
  if (!file) return;
  const result = await run(() => api.upload('/api/ocr-jd', file));
  if (result) {
    $('#jd-editor').value = result.text;
    state.currentJd = null;
    setJdSource('paste');
    toast('OCR 完成，请核对识别文本');
  }
  event.target.value = '';
}

function debounce(callback, delay) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => callback(...args), delay); };
}

async function init() {
  bindEvents();
  const savedProfile = localStorage.getItem('zhiyin_profile');
  if (savedProfile) {
    try { state.profile = JSON.parse(savedProfile); } catch { localStorage.removeItem('zhiyin_profile'); }
  }
  const savedDraft = localStorage.getItem('zhiyin_resume_draft') || '';
  const repairedDraft = savedDraft
    .replace(/^#\s+(.+的求职简历)\s*$/gm, '$1')
    .replace(/^(?:在项目经历中优先呈现[:：])+\s*/gm, '');
  $('#resume-editor').value = repairedDraft;
  if (repairedDraft !== savedDraft) localStorage.setItem('zhiyin_resume_draft', repairedDraft);
  updateProfileUi();
  updateStats();
  await Promise.all([loadHealth(), syncLiveJobs(true)]);
  if (!state.profile) openProfile();
}

init();