const BUZZWORDS = [
  '赋能', '闭环', '抓手', '全链路', '深度赋能', '打法', '颗粒度', '拉通', '联动', '沉淀',
  '降本增效', '顶层设计', '方法论', '组合拳', '破局', '生态化', '数智化', '高质量发展', '价值最大化', '护城河'
];

const VAGUE_WORDS = ['优秀的', '良好的', '较强的', '扎实的', '丰富的', '出色的', '敏锐的', '极强', '责任心强', '学习能力强'];

const TEMPLATES = [
  { id: 'not-only', pattern: /不仅.{0,24}而且/, tip: '“不仅…而且”是模板句，改成具体做了什么、结果是多少' },
  { id: 'aspect', pattern: /在.{0,12}方面/, tip: '“在…方面”太笼统，直接写动作和结果' },
  { id: 'ability', pattern: /具有.{0,12}能力/, tip: '“具有…能力”没有证据，换成真实做过的项目' },
  { id: 'through', pattern: /通过.{0,16}(提升|优化|改善|实现)/, tip: '“通过…提升…”后面要跟可验证的数字' },
  { id: 'summary', pattern: /综上所述|总而言之|总的来说/, tip: '简历不需要总结性套话，删掉更清爽' },
  { id: 'responsible-for', pattern: /主要负责|日常负责|协助负责/, tip: '“负责”已足够，加“主要/日常/协助”显得虚' }
];

function scanLines(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line, index) => ({ text: line.trim(), index }))
    .filter(item => item.text);
}

export function detectAiFlavor(resumeText) {
  const rows = scanLines(resumeText);
  const hits = [];

  for (const row of rows) {
    for (const word of BUZZWORDS) {
      if (row.text.includes(word)) {
        hits.push({
          type: 'buzzword',
          label: '职场空话',
          word,
          line: row.index + 1,
          text: row.text.slice(0, 60),
          tip: `「${word}」是空话，换成具体做了什么、影响了多少人`
        });
      }
    }
    for (const word of VAGUE_WORDS) {
      if (row.text.includes(word)) {
        hits.push({
          type: 'vague',
          label: '无证据形容词',
          word,
          line: row.index + 1,
          text: row.text.slice(0, 60),
          tip: `「${word}」没有证据支撑，用一个真实事例或数字替换`
        });
      }
    }
    for (const item of TEMPLATES) {
      if (item.pattern.test(row.text)) {
        hits.push({
          type: 'template',
          label: '模板句式',
          word: row.text.match(item.pattern)?.[0] || '',
          line: row.index + 1,
          text: row.text.slice(0, 60),
          tip: item.tip
        });
      }
    }
  }

  const buzzCount = hits.filter(item => item.type === 'buzzword').length;
  const templateCount = hits.filter(item => item.type === 'template').length;
  const vagueCount = hits.filter(item => item.type === 'vague').length;
  const score = Math.min(100, buzzCount * 8 + templateCount * 6 + vagueCount * 5);
  const level = score >= 60 ? 'AI 味偏重' : score >= 30 ? '有一点模板感' : '表达自然';

  const grouped = [
    { key: 'buzzword', label: '职场空话', count: buzzCount },
    { key: 'template', label: '模板句式', count: templateCount },
    { key: 'vague', label: '无证据形容词', count: vagueCount }
  ].filter(item => item.count > 0);

  return {
    score,
    level,
    hits: hits.slice(0, 20),
    groups: grouped,
    summary: hits.length
      ? `发现 ${hits.length} 处模板化表达，AI 味 ${score} 分；改成“动作 + 对象 + 真实结果”即可`
      : '没有发现明显的模板化表达，读起来像你自己写的',
    provider: 'rules'
  };
}