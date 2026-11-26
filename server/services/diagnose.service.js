import { chatJson } from './maas.service.js';
import { mockDiagnose } from './mock-ai.service.js';
import { auditRewrite } from './fact-guard.service.js';
import { HttpError } from '../utils/http.js';

const systemPrompt = `你是资深HR、ATS系统和技术面试官。只依据提供的JD和简历分析，不编造候选人没有的经历。输出严格JSON：matchScore(0-100整数)、summary、scoreBreakdown(对象)、matches(数组)、gaps(数组，每项含skill/importance/status/jdEvidence/resumeEvidence/gapReason/suggestion)、suggestions(数组，每条含id/title/priority/target/original/suggested/reason/keywords)。

表达要求：
1. 面向普通求职者，说人话，不堆技术术语，不用空泛套话。
2. summary不超过60字，先说整体结论，再说最重要的一件事。
3. gaps的gapReason说清楚“岗位要什么、简历里缺什么”，suggestion要写成用户可以立刻执行的一步，例如写清在哪段项目里补什么。
4. suggestions的title不超过16字；target说明改简历的哪一部分（如“项目经历第2段”“专业技能”）；reason用大白话说明“原来这句哪里不够、改完招聘方会先看到什么”，不超过60字；priority只能是high、medium、low。
5. 改写必须结合简历里已有的项目和岗位要求：优先把岗位要求的技术、职责、结果放到更显眼的位置，只调整表达和顺序。
6. 不能虚构事实，不能新增原文没有的技能、数字、年限、职位或职责；缺少数值时使用[请补充真实数据]。
7. original必须逐字来自简历，jdEvidence和resumeEvidence必须来自对应原文。
8. suggested必须是在original基础上真正改善后的完整句子，不能与original相同，不能只是在original前添加“优先呈现”“建议突出”等标签。`;

function validateResult(result, resumeText) {
  if (!Number.isInteger(result.matchScore) || result.matchScore < 0 || result.matchScore > 100 || !Array.isArray(result.gaps) || !Array.isArray(result.suggestions)) {
    throw new HttpError(502, '模型诊断结果结构不符合要求');
  }
  const suggestions = result.suggestions.filter(item => {
    if (!item || typeof item.original !== 'string' || typeof item.suggested !== 'string' || typeof item.reason !== 'string') return false;
    const original = item.original.trim();
    const suggested = item.suggested.trim();
    return original && suggested && original !== suggested && !suggested.includes(original)
      && resumeText.includes(original)
      && !/在项目经历中优先呈现[:：]/.test(suggested);
  }).map(item => {
    const needsData = /\[请补充真实数据/.test(item.suggested);
    const fact = { ...auditRewrite(item.original, item.suggested), placeholder: needsData };
    return { ...item, fact, blocked: !fact.pass };
  });
  const blocked = suggestions.filter(item => item.blocked).length;
  return {
    ...result,
    suggestions,
    factGuard: { total: suggestions.length, blocked },
    provider: 'maas',
    warning: ''
  };
}

export async function diagnoseResume(resumeText, jdText) {
  const provider = process.env.AI_PROVIDER || 'mock';
  if (provider === 'mock') return mockDiagnose(resumeText, jdText);
  try {
    const result = await chatJson(systemPrompt, `【岗位JD】\n${jdText}\n\n【候选人简历】\n${resumeText}`);
    return validateResult(result, resumeText);
  } catch (error) {
    if (process.env.AI_FALLBACK_MOCK === 'true') {
      return mockDiagnose(resumeText, jdText, `MaaS 暂不可用，本次已降级为规则诊断：${error.message}`);
    }
    throw error;
  }
}