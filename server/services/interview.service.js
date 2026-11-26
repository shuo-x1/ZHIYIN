import { analyzeSkills } from './skills.service.js';
import { HttpError } from '../utils/http.js';
import { chatJson } from './maas.service.js';
import { loadInterviewSession, saveInterviewSession } from './persistence.service.js';

const sessions = new Map();
const questionBank = {
  'Node.js': ['请结合项目说明为什么选择 Node.js，以及你本人完成了哪些工作？', 'Node.js 的事件循环如何影响高并发接口设计？'],
  'Express': ['请说明你在项目中如何使用 Express，以及一个中间件的执行顺序。', '如果某个中间件抛出异常，你的项目如何统一处理？'],
  'MySQL': ['你的项目如何设计 MySQL 数据表和查询索引？', '联合索引为什么可能受到最左匹配原则影响？'],
  'Redis': ['请结合真实项目说明为什么使用 Redis，以及缓存了什么数据。', '如果数据库已更新但缓存尚未过期，你如何处理一致性？'],
  'Docker': ['请说明你在项目中使用 Docker 完成的具体工作。', '镜像和容器有什么区别，如何排查容器启动失败？'],
  'MaaS': ['你的项目如何约束大模型输出结构并处理非法 JSON？', '如何防止大模型在简历改写中虚构候选人经历？']
};

function genericQuestion(skill) {
  return [`请结合简历说明你在哪个真实环节使用过 ${skill}，本人负责什么？`, `使用 ${skill} 时遇到过什么问题，你如何定位和解决？`];
}

export function startInterview(resumeText, jdText) {
  const { matches, gaps } = analyzeSkills(resumeText, jdText);
  const skills = [...matches.map(item => item.skill), ...gaps.slice(0, 1).map(item => item.skill)];
  const selected = skills.length ? skills.slice(0, 4) : ['项目经历'];
  const questions = selected.map((skill, index) => {
    const pair = questionBank[skill] || genericQuestion(skill);
    return {
      id: `q-${index + 1}`,
      skill,
      question: pair[0],
      followUp: pair[1],
      difficulty: index < 2 ? 2 : 3,
      sourceType: gaps.some(item => item.skill === skill) ? 'jdGap' : 'resumeFact',
      expectedPoints: ['说明真实使用场景', '明确本人职责', '解释关键技术取舍']
    };
  });
  const session = {
    id: crypto.randomUUID(), resumeText, jdText, questions, currentIndex: 0,
    awaitingFollowUp: false, turns: [], knowledgeGaps: [], status: 'active', createdAt: new Date().toISOString()
  };
  sessions.set(session.id, session);
  saveInterviewSession(session).catch(error => console.error('[interview] 保存场次失败:', error.message));
  return publicSession(session);
}

function publicSession(session) {
  const current = session.questions[session.currentIndex] || null;
  return {
    id: session.id,
    status: session.status,
    progress: { answered: session.turns.length, total: session.questions.length },
    currentQuestion: session.status === 'active' && current ? {
      ...current,
      question: session.awaitingFollowUp ? (session.dynamicFollowUp || current.followUp) : current.question,
      stage: session.awaitingFollowUp ? 'followUp' : 'initial'
    } : null,
    turns: session.turns,
    knowledgeGaps: session.knowledgeGaps
  };
}

export async function answerInterview(id, answer) {
  const session = sessions.get(id) || await loadInterviewSession(id);
  if (session && !sessions.has(id)) sessions.set(id, session);
  if (!session) throw new HttpError(404, '面试场次不存在');
  if (session.status !== 'active') throw new HttpError(400, '面试已结束');
  const question = session.questions[session.currentIndex];
  const hasDetail = answer.length >= 30;
  const hasOwnership = /我|本人|负责|承担/.test(answer);
  let score = Math.min(100, (hasDetail ? 55 : 30) + (hasOwnership ? 25 : 10) + (/因为|因此|通过|所以|原理/.test(answer) ? 20 : 5));
  let evaluation = hasDetail ? '包含一定细节，仍建议核对技术准确性' : '回答偏概括，需要补充项目细节和技术依据';
  let followUp = question.followUp;
  let provider = 'rules';
  if ((process.env.AI_PROVIDER || 'mock') !== 'mock') {
    try {
      const result = await chatJson(
        '你是严谨的技术面试官。只根据提供的简历、JD、问题和回答评估，不替候选人补充经历。输出JSON：score(0-100整数)、evaluation(中文简评)、followUp(一个针对回答和原简历的深挖问题)、knowledgeGap(知识或表达差距字符串，没有则为空)。重点区分知识不足、经历证据不足和表达不清。',
        `【JD】\n${session.jdText}\n【简历】\n${session.resumeText}\n【当前问题】\n${session.awaitingFollowUp ? (session.dynamicFollowUp || question.followUp) : question.question}\n【候选人回答】\n${answer}`
      );
      if (Number.isInteger(result.score) && result.score >= 0 && result.score <= 100 && result.evaluation && result.followUp) {
        score = result.score;
        evaluation = result.evaluation;
        followUp = result.followUp;
        provider = 'maas';
        session.evaluationProvider = 'maas';
      }
    } catch (error) {
      if (process.env.AI_FALLBACK_MOCK !== 'true') throw error;
      session.evaluationWarning = 'MaaS 评估暂不可用，本次回答使用完整度规则评估';
    }
  }
  const stage = session.awaitingFollowUp ? 'followUp' : 'initial';
  session.turns.push({ questionId: question.id, skill: question.skill, stage, answer, score, evaluation, provider });
  if (score < 60 && !session.knowledgeGaps.some(item => item.skill === question.skill)) {
    session.knowledgeGaps.push({ skill: question.skill, type: 'expressionOrKnowledge', suggestion: '补充真实项目细节，并复习对应技术原理' });
  }
  if (!session.awaitingFollowUp) {
    session.dynamicFollowUp = followUp;
    session.awaitingFollowUp = true;
  } else {
    session.awaitingFollowUp = false;
    session.dynamicFollowUp = '';
    session.currentIndex += 1;
    if (session.currentIndex >= session.questions.length) session.status = 'completed';
  }
  const scores = session.turns.map(item => item.score);
  const readinessScore = scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : 0;
  saveInterviewSession(session, { readinessScore }).catch(error => console.error('[interview] 保存进度失败:', error.message));
  return publicSession(session);
}

export function getInterviewReport(id) {
  const session = sessions.get(id);
  if (!session) throw new HttpError(404, '面试场次不存在');
  const scores = session.turns.map(item => item.score);
  return {
    id,
    status: session.status,
    readinessScore: scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : 0,
    answeredQuestions: session.turns.length,
    knowledgeGaps: session.knowledgeGaps,
    notice: session.evaluationProvider === 'maas' ? '本次包含 MaaS 技术回答评估，结论仍需人工复核' : '本地规则评分仅评估回答完整度；技术准确性需配置 MaaS 后进一步评估',
    turns: session.turns
  };
}