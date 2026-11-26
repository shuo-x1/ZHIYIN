import { buildGapAdvice } from './gap-advice.service.js';

const LEXICON = [
  { term: 'JavaScript', category: '编程语言', aliases: ['javascript', 'js', 'es6', 'ecmascript'] },
  { term: 'TypeScript', category: '编程语言', aliases: ['typescript', 'ts'] },
  { term: 'Python', category: '编程语言', aliases: ['python'] },
  { term: 'Java', category: '编程语言', aliases: ['java'] },
  { term: 'Go', category: '编程语言', aliases: ['golang', 'go语言'] },
  { term: 'C++', category: '编程语言', aliases: ['c++'] },
  { term: 'C#', category: '编程语言', aliases: ['c#', '.net'] },
  { term: 'PHP', category: '编程语言', aliases: ['php'] },
  { term: 'Ruby', category: '编程语言', aliases: ['ruby'] },
  { term: 'Rust', category: '编程语言', aliases: ['rust'] },
  { term: 'Kotlin', category: '编程语言', aliases: ['kotlin'] },
  { term: 'Swift', category: '编程语言', aliases: ['swift'] },
  { term: 'SQL', category: '编程语言', aliases: ['sql'] },
  { term: 'Shell', category: '编程语言', aliases: ['shell', 'bash'] },
  { term: 'Scala', category: '编程语言', aliases: ['scala'] },
  { term: 'React', category: '前端', aliases: ['react'] },
  { term: 'Vue', category: '前端', aliases: ['vue', 'vuex', 'vue3'] },
  { term: 'Angular', category: '前端', aliases: ['angular'] },
  { term: 'Next.js', category: '前端', aliases: ['next.js', 'nextjs'] },
  { term: 'Nuxt', category: '前端', aliases: ['nuxt'] },
  { term: 'Svelte', category: '前端', aliases: ['svelte'] },
  { term: 'HTML', category: '前端', aliases: ['html', 'html5'] },
  { term: 'CSS', category: '前端', aliases: ['css', 'css3', 'sass', 'less', 'scss'] },
  { term: 'Tailwind CSS', category: '前端', aliases: ['tailwind'] },
  { term: 'Webpack', category: '前端', aliases: ['webpack'] },
  { term: 'Vite', category: '前端', aliases: ['vite'] },
  { term: '小程序', category: '前端', aliases: ['小程序', '微信小程序'] },
  { term: 'Flutter', category: '前端', aliases: ['flutter'] },
  { term: 'React Native', category: '前端', aliases: ['react native', 'react-native'] },
  { term: 'Node.js', category: '后端', aliases: ['node.js', 'nodejs', 'node'] },
  { term: 'Express', category: '后端', aliases: ['express'] },
  { term: 'NestJS', category: '后端', aliases: ['nestjs', 'nest'] },
  { term: 'Spring Boot', category: '后端', aliases: ['spring boot', 'springboot'] },
  { term: 'Spring Cloud', category: '后端', aliases: ['spring cloud', 'springcloud'] },
  { term: 'Django', category: '后端', aliases: ['django'] },
  { term: 'Flask', category: '后端', aliases: ['flask'] },
  { term: 'FastAPI', category: '后端', aliases: ['fastapi'] },
  { term: 'Laravel', category: '后端', aliases: ['laravel'] },
  { term: 'Gin', category: '后端', aliases: ['gin'] },
  { term: 'gRPC', category: '后端', aliases: ['grpc'] },
  { term: 'RESTful API', category: '后端', aliases: ['restful', 'rest api', 'rest接口', 'http接口'] },
  { term: 'GraphQL', category: '后端', aliases: ['graphql'] },
  { term: 'WebSocket', category: '后端', aliases: ['websocket', 'socket'] },
  { term: '微服务', category: '后端', aliases: ['微服务', 'microservice', 'micro service'] },
  { term: '分布式系统', category: '后端', aliases: ['分布式', 'distributed'] },
  { term: '高并发', category: '后端', aliases: ['高并发', '并发'] },
  { term: '消息队列', category: '中间件', aliases: ['消息队列', 'mq'] },
  { term: 'Kafka', category: '中间件', aliases: ['kafka'] },
  { term: 'RabbitMQ', category: '中间件', aliases: ['rabbitmq'] },
  { term: 'RocketMQ', category: '中间件', aliases: ['rocketmq'] },
  { term: 'Nginx', category: '中间件', aliases: ['nginx'] },
  { term: '缓存', category: '中间件', aliases: ['缓存', 'cache'] },
  { term: 'MySQL', category: '数据库', aliases: ['mysql'] },
  { term: 'PostgreSQL', category: '数据库', aliases: ['postgresql', 'postgres', 'pg'] },
  { term: 'Oracle', category: '数据库', aliases: ['oracle'] },
  { term: 'SQL Server', category: '数据库', aliases: ['sql server', 'sqlserver'] },
  { term: 'MongoDB', category: '数据库', aliases: ['mongodb', 'mongo'] },
  { term: 'Redis', category: '数据库', aliases: ['redis'] },
  { term: 'Elasticsearch', category: '数据库', aliases: ['elasticsearch', 'es搜索'] },
  { term: 'ClickHouse', category: '数据库', aliases: ['clickhouse'] },
  { term: 'HBase', category: '数据库', aliases: ['hbase'] },
  { term: 'Docker', category: '云与运维', aliases: ['docker', '容器化'] },
  { term: 'Kubernetes', category: '云与运维', aliases: ['kubernetes', 'k8s'] },
  { term: 'Jenkins', category: '云与运维', aliases: ['jenkins'] },
  { term: 'CI/CD', category: '云与运维', aliases: ['ci/cd', 'cicd', '持续集成', '持续交付'] },
  { term: 'Linux', category: '云与运维', aliases: ['linux', 'unix'] },
  { term: '云原生', category: '云与运维', aliases: ['云原生', 'cloud native'] },
  { term: '阿里云', category: '云与运维', aliases: ['阿里云', 'aliyun'] },
  { term: '腾讯云', category: '云与运维', aliases: ['腾讯云', 'tencent cloud'] },
  { term: '华为云', category: '云与运维', aliases: ['华为云', 'huawei cloud'] },
  { term: 'AWS', category: '云与运维', aliases: ['aws', 'amazon web services'] },
  { term: 'Prometheus', category: '云与运维', aliases: ['prometheus'] },
  { term: 'Grafana', category: '云与运维', aliases: ['grafana'] },
  { term: 'Terraform', category: '云与运维', aliases: ['terraform'] },
  { term: 'Ansible', category: '云与运维', aliases: ['ansible'] },
  { term: 'Hadoop', category: '数据与AI', aliases: ['hadoop'] },
  { term: 'Spark', category: '数据与AI', aliases: ['spark'] },
  { term: 'Flink', category: '数据与AI', aliases: ['flink'] },
  { term: 'Hive', category: '数据与AI', aliases: ['hive'] },
  { term: 'ETL', category: '数据与AI', aliases: ['etl', '数据清洗'] },
  { term: '数据仓库', category: '数据与AI', aliases: ['数据仓库', '数仓', 'data warehouse'] },
  { term: '数据挖掘', category: '数据与AI', aliases: ['数据挖掘'] },
  { term: '机器学习', category: '数据与AI', aliases: ['机器学习', 'machine learning', 'ml'] },
  { term: '深度学习', category: '数据与AI', aliases: ['深度学习', 'deep learning'] },
  { term: '大模型', category: '数据与AI', aliases: ['大模型', '大语言模型', 'llm', 'maas'] },
  { term: 'RAG', category: '数据与AI', aliases: ['rag', '检索增强'] },
  { term: 'NLP', category: '数据与AI', aliases: ['nlp', '自然语言处理'] },
  { term: '推荐系统', category: '数据与AI', aliases: ['推荐系统', '推荐算法'] },
  { term: '计算机视觉', category: '数据与AI', aliases: ['计算机视觉', 'cv算法', 'opencv'] },
  { term: 'PyTorch', category: '数据与AI', aliases: ['pytorch'] },
  { term: 'TensorFlow', category: '数据与AI', aliases: ['tensorflow'] },
  { term: 'Pandas', category: '数据与AI', aliases: ['pandas', 'numpy'] },
  { term: 'OCR', category: '数据与AI', aliases: ['ocr', '文字识别'] },
  { term: 'Jest', category: '测试', aliases: ['jest'] },
  { term: 'Vitest', category: '测试', aliases: ['vitest'] },
  { term: 'Pytest', category: '测试', aliases: ['pytest'] },
  { term: 'JUnit', category: '测试', aliases: ['junit'] },
  { term: 'Selenium', category: '测试', aliases: ['selenium'] },
  { term: 'Cypress', category: '测试', aliases: ['cypress'] },
  { term: 'Playwright', category: '测试', aliases: ['playwright'] },
  { term: '单元测试', category: '测试', aliases: ['单元测试', 'unit test'] },
  { term: '自动化测试', category: '测试', aliases: ['自动化测试'] },
  { term: '性能测试', category: '测试', aliases: ['性能测试', '压测'] },
  { term: '接口测试', category: '测试', aliases: ['接口测试'] },
  { term: '性能优化', category: '工程能力', aliases: ['性能优化', '性能调优'] },
  { term: '组件库', category: '工程能力', aliases: ['组件库', '组件化'] },
  { term: '工程化', category: '工程能力', aliases: ['工程化'] },
  { term: '设计模式', category: '工程能力', aliases: ['设计模式'] },
  { term: '重构', category: '工程能力', aliases: ['重构'] },
  { term: '需求分析', category: '产品与设计', aliases: ['需求分析', '需求评审'] },
  { term: 'PRD', category: '产品与设计', aliases: ['prd', '产品需求文档'] },
  { term: '原型设计', category: '产品与设计', aliases: ['原型设计', '原型图', 'axure'] },
  { term: '用户研究', category: '产品与设计', aliases: ['用户研究', '用户调研'] },
  { term: '数据分析', category: '产品与设计', aliases: ['数据分析', '数据报表'] },
  { term: 'A/B 测试', category: '产品与设计', aliases: ['a/b测试', 'ab测试', 'ab test'] },
  { term: '竞品分析', category: '产品与设计', aliases: ['竞品分析'] },
  { term: '用户增长', category: '产品与设计', aliases: ['用户增长', '增长黑客'] },
  { term: 'Figma', category: '产品与设计', aliases: ['figma'] },
  { term: 'Sketch', category: '产品与设计', aliases: ['sketch'] },
  { term: 'Photoshop', category: '产品与设计', aliases: ['photoshop', 'ps设计'] },
  { term: 'Git', category: '协作工具', aliases: ['git', 'github', 'gitlab', 'gitee'] },
  { term: 'Jira', category: '协作工具', aliases: ['jira', 'confluence'] },
  { term: '敏捷开发', category: '协作工具', aliases: ['敏捷开发', 'agile', 'scrum'] },
  { term: '项目管理', category: '协作工具', aliases: ['项目管理', 'okr'] },
  { term: '沟通能力', category: '软技能', aliases: ['沟通能力', '沟通表达'] },
  { term: '团队协作', category: '软技能', aliases: ['团队协作', '团队合作'] },
  { term: '跨部门协作', category: '软技能', aliases: ['跨部门', '跨团队'] },
  { term: '抗压能力', category: '软技能', aliases: ['抗压'] },
  { term: '学习能力', category: '软技能', aliases: ['学习能力', '快速学习'] },
  { term: '解决复杂问题', category: '软技能', aliases: ['解决问题', '问题分析'] },
  { term: '销售', category: '通用职场', aliases: ['销售', '客户开发'] },
  { term: '客户管理', category: '通用职场', aliases: ['客户管理', '客户维护', 'crm'] },
  { term: '运营', category: '通用职场', aliases: ['运营', '内容运营', '活动运营'] },
  { term: '市场营销', category: '通用职场', aliases: ['市场营销', '品牌推广'] },
  { term: '财务', category: '通用职场', aliases: ['财务', '会计', '预算'] },
  { term: '人力资源', category: '通用职场', aliases: ['人力资源', 'hrbp', '人力资源专员'] },
  { term: '供应链', category: '通用职场', aliases: ['供应链', '采购', '物流'] },
  { term: '客服', category: '通用职场', aliases: ['客服', '售后'] },
  { term: '教学', category: '通用职场', aliases: ['教学', '课程设计', '教研'] }
];

const CATEGORY_WEIGHT = {
  '编程语言': 1.4,
  '前端': 1.3,
  '后端': 1.3,
  '中间件': 1.2,
  '数据库': 1.3,
  '云与运维': 1.25,
  '数据与AI': 1.35,
  '测试': 1.1,
  '工程能力': 1.2,
  '产品与设计': 1.2,
  '协作工具': 1.0,
  '软技能': 0.9,
  '通用职场': 1.0,
  '经验描述': 0.7
};

const ENGLISH_STOP = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are', 'was', 'were',
  'be', 'been', 'as', 'at', 'by', 'from', 'we', 'you', 'your', 'our', 'their', 'this', 'that', 'it',
  'its', 'will', 'can', 'could', 'should', 'would', 'have', 'has', 'had', 'using', 'use', 'etc', 'all',
  'any', 'more', 'than', 'not', 'but', 'also', 'such', 'into', 'over', 'per', 'job', 'role', 'team'
]);

const CJK_STOP = new Set('的了和与及或在是有对从到为以等并也都就第你我他她它们这那些每各该其之于而若则即呢吗吧啊'.split(''));

const BOILERPLATE = new Set([
  '岗位职责', '任职要求', '工作职责', '职位描述', '岗位要求', '我们提供', '薪资面议', '五险一金',
  '节日福利', '弹性工作', '优先考虑', '以上学历', '相关经验', '团队氛围', '发展空间', '工作地点'
]);

const VERB_START = /^(负责|参与|熟悉|掌握|了解|具备|要求|优先|完成|根据|通过|能够|可以|具有|需要|工作|岗位|职位|我们|公司|以上|以下|相关|有限|有|对|在|为|并|能|会)/;

const ALIAS_MAP = new Map();
const ASCII_ALIASES = new Set();
for (const entry of LEXICON) {
  ALIAS_MAP.set(entry.term, entry.aliases);
  for (const alias of entry.aliases) {
    if (/^[\x00-\x7F]+$/.test(alias)) ASCII_ALIASES.add(alias.toLowerCase());
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countAlias(lowerText, alias) {
  if (!/^[\x00-\x7F]+$/.test(alias)) {
    let count = 0;
    let from = 0;
    while (true) {
      const index = lowerText.indexOf(alias, from);
      if (index < 0) break;
      count += 1;
      from = index + alias.length;
    }
    return count;
  }
  const escaped = escapeRegExp(alias);
  const prev = alias === 'js' || alias === 'ts' || alias === 'pg' ? '[a-z0-9.]' : '[a-z0-9]';
  const pattern = new RegExp(`(?<!${prev})${escaped}(?![a-z0-9])`, 'g');
  return (lowerText.match(pattern) || []).length;
}

function englishTokens(text) {
  const matches = text.toLowerCase().match(/[a-z][a-z0-9+#.\-]*/g) || [];
  return matches.filter(token => token.length >= 2 && !ENGLISH_STOP.has(token));
}

function cjkBigrams(text) {
  const out = [];
  const cleaned = text.replace(/[^\u4e00-\u9fa5]+/g, ' ');
  for (const chunk of cleaned.split(/\s+/)) {
    if (!chunk) continue;
    if (chunk.length === 1) {
      if (!CJK_STOP.has(chunk)) out.push(chunk);
      continue;
    }
    for (let index = 0; index < chunk.length - 1; index += 1) {
      const first = chunk[index];
      const second = chunk[index + 1];
      if (!CJK_STOP.has(first) && !CJK_STOP.has(second)) out.push(first + second);
    }
  }
  return out;
}

export function tokenize(text) {
  const value = String(text || '');
  return [...englishTokens(value), ...cjkBigrams(value)];
}

function frequency(tokens) {
  const map = new Map();
  for (const token of tokens) map.set(token, (map.get(token) || 0) + 1);
  return map;
}

export function tfidfCosine(leftText, rightText) {
  const left = tokenize(leftText);
  const right = tokenize(rightText);
  if (!left.length || !right.length) return 0;
  const leftFreq = frequency(left);
  const rightFreq = frequency(right);
  const vocab = new Set([...leftFreq.keys(), ...rightFreq.keys()]);
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (const term of vocab) {
    const df = (leftFreq.has(term) ? 1 : 0) + (rightFreq.has(term) ? 1 : 0);
    const idf = Math.log(3 / (df + 1)) + 1;
    const leftWeight = (leftFreq.get(term) || 0) * idf;
    const rightWeight = (rightFreq.get(term) || 0) * idf;
    dot += leftWeight * rightWeight;
    leftNorm += leftWeight * leftWeight;
    rightNorm += rightWeight * rightWeight;
  }
  if (!leftNorm || !rightNorm) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
}

function evidenceFor(text, term) {
  const lower = text.toLowerCase();
  const index = lower.indexOf(term.toLowerCase());
  if (index < 0) return '';
  const start = text.lastIndexOf('\n', index);
  const end = text.indexOf('\n', index);
  const line = text.slice(start < 0 ? 0 : start + 1, end < 0 ? text.length : end).trim();
  return line.length > 80 ? `${line.slice(0, 78)}…` : line;
}

export function extractJdKeywords(jdText) {
  const text = String(jdText || '');
  if (!text.trim()) return [];
  const lower = text.toLowerCase();
  const items = [];
  const seen = new Set();

  for (const entry of LEXICON) {
    const count = entry.aliases.reduce((sum, alias) => sum + countAlias(lower, alias), 0);
    if (!count) continue;
    items.push({
      term: entry.term,
      category: entry.category,
      count,
      weight: count * (CATEGORY_WEIGHT[entry.category] || 1),
      source: 'lexicon'
    });
    seen.add(entry.term);
    seen.add(entry.term.toLowerCase());
  }

  const wordCounts = new Map();
  for (const token of englishTokens(text)) {
    if (ASCII_ALIASES.has(token)) continue;
    wordCounts.set(token, (wordCounts.get(token) || 0) + 1);
  }
  for (const [term, count] of wordCounts) {
    if (count < 2 || term.length < 3) continue;
    items.push({ term, category: '经验描述', count, weight: count * 0.8, source: 'token' });
    seen.add(term.toLowerCase());
  }

  const segments = text.split(/[，。；、！？\n\r|/（）()【】[\]：:]+/).map(part => part.trim()).filter(Boolean);
  const phraseCounts = new Map();
  for (const segment of segments) {
    const clean = segment.replace(/\s+/g, '');
    if (clean.length < 2 || clean.length > 10) continue;
    if (VERB_START.test(clean) || BOILERPLATE.has(clean)) continue;
    if (!/[\u4e00-\u9fa5]/.test(clean)) continue;
    if (seen.has(clean)) continue;
    phraseCounts.set(clean, (phraseCounts.get(clean) || 0) + 1);
  }
  for (const [term, count] of phraseCounts) {
    if (count < 2) continue;
    items.push({ term, category: '经验描述', count, weight: count * 0.7, source: 'phrase' });
  }

  return items.sort((a, b) => b.weight - a.weight).slice(0, 40);
}

function keywordHit(resumeText, keyword) {
  const lower = resumeText.toLowerCase();
  const aliases = ALIAS_MAP.get(keyword.term) || [keyword.term];
  return aliases.some(alias => countAlias(lower, alias) > 0);
}

function keywordEvidence(resumeText, keyword) {
  const aliases = ALIAS_MAP.get(keyword.term) || [keyword.term];
  for (const alias of aliases) {
    const evidence = evidenceFor(resumeText, alias);
    if (evidence) return evidence;
  }
  return '';
}

function buildCategories(matchedSet, jdKeywords) {
  const buckets = new Map();
  for (const keyword of jdKeywords) {
    if (!buckets.has(keyword.category)) buckets.set(keyword.category, { name: keyword.category, matched: [], missing: [] });
    const bucket = buckets.get(keyword.category);
    const target = matchedSet.has(keyword.term) ? bucket.matched : bucket.missing;
    target.push({ term: keyword.term, count: keyword.count, source: keyword.source });
  }
  return [...buckets.values()];
}

export function matchResumeToJd(resumeText, jdText) {
  const resume = String(resumeText || '');
  const jd = String(jdText || '');
  if (!jd.trim()) return null;

  const jdKeywords = extractJdKeywords(jd);
  const matched = [];
  const missing = [];
  let matchedWeight = 0;
  let totalWeight = 0;

  for (const keyword of jdKeywords) {
    totalWeight += keyword.weight;
    const jdEvidence = keywordEvidence(jd, keyword);
    if (keywordHit(resume, keyword)) {
      matchedWeight += keyword.weight;
      matched.push({ ...keyword, jdEvidence, evidence: keywordEvidence(resume, keyword) });
    } else {
      missing.push({ ...keyword, jdEvidence });
    }
  }

  const usedAnchors = [];
  for (const item of missing) {
    item.advice = buildGapAdvice(item.term, item.category, resume, matched, usedAnchors);
    if (item.advice.anchor) usedAnchors.push(item.advice.anchor);
  }

  const skillCoverage = totalWeight ? matchedWeight / totalWeight : 0;
  const cosine = tfidfCosine(resume, jd);
  const score = Math.round((skillCoverage * 0.7 + cosine * 0.3) * 100);
  const matchedSet = new Set(matched.map(item => item.term));

  return {
    score,
    skillCoverage: Number(skillCoverage.toFixed(2)),
    cosine: Number(cosine.toFixed(2)),
    level: score >= 75 ? '高度匹配' : score >= 55 ? '基本匹配' : score >= 35 ? '存在差距' : '差距较大',
    matched,
    missing,
    total: jdKeywords.length,
    categories: buildCategories(matchedSet, jdKeywords),
    notice: '匹配度基于岗位关键词覆盖与文本相似度，只提示差距，不会替你新增经历'
  };
}

export { LEXICON, CATEGORY_WEIGHT };