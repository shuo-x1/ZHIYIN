import { diagnoseResume } from './diagnose.service.js';
import { chatJson } from './maas.service.js';

const roles = [
  { id: 'ats', name: 'ATS 筛选 Agent', focus: '检查硬性要求、关键词覆盖和简历结构' },
  { id: 'hr', name: 'HR Agent', focus: '检查岗位相关性、职业方向和表达质量' },
  { id: 'technical', name: '技术面试 Agent', focus: '检查技术深度、项目合理性和追问风险' },
  { id: 'strategy', name: '求职策略 Agent', focus: '判断投递优先级、准备成本和下一步行动' }
];

function rolePrompt(role) {
  return `你是${role.name}，${role.focus}。只能依据输入材料，输出JSON：summary、strengths(字符串数组)、risks(字符串数组)、actions(字符串数组)。不得虚构经历或岗位信息。`;
}

function mockRoles(diagnosis) {
  const covered = diagnosis.matches.map(item => item.skill).join('、') || '暂无明显匹配技能';
  const missing = diagnosis.gaps.map(item => item.skill).join('、');
  const firstMissing = diagnosis.gaps[0]?.skill;
  const firstCovered = diagnosis.matches[0]?.skill;
  const hasCovered = diagnosis.matches.length > 0;
  return [
    {
      id: 'ats',
      name: 'ATS 筛选 Agent',
      summary: `当前岗位适配参考分 ${diagnosis.matchScore}：机器筛简历时，${hasCovered ? `看到了 ${covered}` : '没有看到岗位要求的关键词'}`,
      strengths: hasCovered ? [`这些词已经出现在简历里：${covered}`] : [],
      risks: firstMissing ? [`还没出现：${missing}。只在技能栏写一下不算，要放进项目经历里。`] : ['岗位要求的关键词基本都能找到'],
      actions: [firstMissing ? `把 ${firstMissing} 写进一段真实项目，说明你负责什么、结果是什么` : '关键词已覆盖，接下来重点看项目写得够不够具体']
    },
    {
      id: 'hr',
      name: 'HR Agent',
      summary: '招聘者大约 10 秒扫一份简历，最先看“你做过什么、和这个岗位像不像”。',
      strengths: diagnosis.gaps.length < 3 ? ['岗位方向整体对得上'] : [],
      risks: ['项目里只写了“参与了什么”，没写“你负责哪一块、做出了什么结果”'],
      actions: ['把和这个岗位最像的项目放到最前面', '每段项目先写结果，再写做了什么']
    },
    {
      id: 'technical',
      name: '技术面试 Agent',
      summary: hasCovered ? `面试官看到 ${firstCovered}，会追问：为什么这样做、遇到过什么问题、怎么解决。` : '简历里还没有能被追问的技术细节，面试容易没话说。',
      strengths: hasCovered ? [`可围绕 ${covered} 准备项目说明`] : [],
      risks: hasCovered ? [`${covered} 不能只停留在技术名词`] : ['技术细节不足，面试官没有可追问的内容'],
      actions: ['挑 1 个项目，按“背景 → 我做了什么 → 结果”准备 2 分钟讲稿']
    },
    {
      id: 'strategy',
      name: '求职策略 Agent',
      summary: diagnosis.matchScore >= 70 ? '建议修改后投递' : '建议先完成重点准备',
      strengths: [],
      risks: diagnosis.gaps.slice(0, 2).map(item => `${item.skill} 可能影响岗位覆盖`),
      actions: [diagnosis.matchScore >= 70 ? '先改完简历再投，不要用原版直接投' : '先补最关键的 1 项真实经历，再投这个岗位']
    }
  ];
}

export async function createConsultation(resumeText, jdText) {
  const diagnosis = await diagnoseResume(resumeText, jdText);
  let opinions;
  if (diagnosis.provider === 'mock') {
    opinions = mockRoles(diagnosis);
  } else {
    const input = `【岗位JD】\n${jdText}\n\n【简历】\n${resumeText}\n\n【基础诊断】\n${JSON.stringify(diagnosis)}`;
    opinions = await Promise.all(roles.map(async role => ({ id: role.id, name: role.name, ...await chatJson(rolePrompt(role), input) })));
  }
  const technical = opinions.find(item => item.id === 'technical');
  const conflicts = diagnosis.matches.length ? [{
    topic: '关键词覆盖不等于技术掌握',
    atsView: '简历已出现部分岗位关键词',
    technicalView: technical?.risks?.[0] || '仍需通过项目追问验证',
    resolution: '保留真实关键词，同时生成针对性模拟面试'
  }] : [];
  return {
    id: crypto.randomUUID(),
    decision: diagnosis.matchScore >= 70 ? '建议修改并完成面试准备后投递' : '建议先补齐高优先级差距',
    provider: diagnosis.provider,
    diagnosis,
    opinions,
    conflicts,
    actions: opinions.flatMap(item => (item.actions || []).map(action => ({ role: item.name, content: action }))).slice(0, 8),
    createdAt: new Date().toISOString()
  };
}