import { analyzeSkills } from './skills.service.js';

export function buildJobRadar(jds, resumeText, preferences = {}) {
  const exclusions = String(preferences.exclusions || '').split(/[，,\n；;]/).map(item => item.trim()).filter(item => item.length > 1);
  const evaluated = jds.map(jd => {
    const text = `${jd.title}${jd.company}${jd.jdText}`;
    const excludedBy = exclusions.find(rule => text.toLowerCase().includes(rule.toLowerCase()));
    const { matches, gaps } = analyzeSkills(resumeText, jd.jdText);
    const total = matches.length + gaps.length;
    const matchScore = total ? Math.round(matches.length / total * 100) : 0;
    return {
      ...jd,
      jdText: undefined,
      matchScore,
      matchedSkills: matches.map(item => item.skill),
      missingSkills: gaps.map(item => item.skill),
      excluded: Boolean(excludedBy),
      excludedBy: excludedBy || '',
      recommendationReason: total ? `已覆盖 ${matches.length}/${total} 项词典技能要求` : '需要 MaaS 进一步进行语义匹配'
    };
  });
  const visible = evaluated.filter(item => !item.excluded).sort((a, b) => b.matchScore - a.matchScore);
  const clusterMap = new Map();
  for (const item of visible) {
    if (!clusterMap.has(item.category)) clusterMap.set(item.category, []);
    clusterMap.get(item.category).push(item.id);
  }
  const gapMap = new Map();
  for (const item of visible) {
    for (const skill of item.missingSkills) {
      if (!gapMap.has(skill)) gapMap.set(skill, []);
      gapMap.get(skill).push(item.id);
    }
  }
  return {
    total: visible.length,
    excludedCount: evaluated.length - visible.length,
    items: visible,
    clusters: [...clusterMap.entries()].map(([category, jobIds]) => ({ category, count: jobIds.length, jobIds })),
    opportunities: [...gapMap.entries()].map(([skill, jobIds]) => ({
      skill,
      relatedJobCount: jobIds.length,
      jobIds,
      suggestion: `如有真实 ${skill} 实践，可补充证据后重新评估这些岗位；不代表必然获得投递资格`
    })).sort((a, b) => b.relatedJobCount - a.relatedJobCount),
    notice: '排序基于当前来源岗位快照和技能词典，不构成岗位有效性或录用承诺'
  };
}