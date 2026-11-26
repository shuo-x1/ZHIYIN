export const skillCatalog = {
  'Node.js': ['node.js', 'nodejs', 'node'],
  'Express': ['express'],
  'MySQL': ['mysql'],
  'Redis': ['redis'],
  'Docker': ['docker'],
  'Kubernetes': ['kubernetes', 'k8s'],
  'Java': ['java'],
  'Spring Boot': ['spring boot', 'springboot'],
  'Python': ['python'],
  'JavaScript': ['javascript', 'js'],
  'TypeScript': ['typescript', 'ts'],
  'HTML/CSS': ['html', 'css'],
  'React': ['react'],
  'Vue': ['vue'],
  'Linux': ['linux'],
  'Git': ['git'],
  'MongoDB': ['mongodb'],
  '微服务': ['微服务', 'microservice'],
  'MaaS': ['maas', '大模型', 'llm'],
  'OCR': ['ocr']
};

function findAlias(text, aliases) {
  for (const alias of aliases) {
    if (!/^[\x00-\x7F]+$/.test(alias)) {
      if (text.toLowerCase().includes(alias.toLowerCase())) return alias;
      continue;
    }
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const previousCharacters = alias.toLowerCase() === 'js' ? '[a-z0-9.]' : '[a-z0-9]';
    const match = new RegExp(`(?<!${previousCharacters})${escaped}(?![a-z0-9])`, 'i').exec(text);
    if (match) return match[0];
  }
  return '';
}

function includesSkill(text, aliases) {
  return Boolean(findAlias(text, aliases));
}

export function analyzeSkills(resumeText, jdText) {
  const matches = [];
  const gaps = [];
  for (const [skill, aliases] of Object.entries(skillCatalog)) {
    const inJd = includesSkill(jdText, aliases);
    if (!inJd) continue;
    const inResume = includesSkill(resumeText, aliases);
    const jdEvidence = findEvidence(jdText, aliases);
    const resumeEvidence = inResume ? findEvidence(resumeText, aliases) : '';
    const item = { skill, importance: gaps.length < 3 ? 'high' : 'medium', jdEvidence, resumeEvidence };
    if (inResume) matches.push({ ...item, status: 'matched' });
    else gaps.push({ ...item, status: 'missing', suggestion: '如有真实实践，请补充具体项目、个人职责和产出' });
  }
  return { matches, gaps };
}

export function findEvidence(text, aliases) {
  const normalized = text.toLowerCase();
  const alias = findAlias(text, aliases);
  if (!alias) return '';
  const index = normalized.indexOf(alias.toLowerCase());
  const start = Math.max(0, text.lastIndexOf('\n', index), text.lastIndexOf('。', index), text.lastIndexOf('；', index));
  const endings = ['\n', '。', '；'].map(mark => text.indexOf(mark, index)).filter(value => value >= 0);
  const end = endings.length ? Math.min(...endings) + 1 : Math.min(text.length, index + 120);
  return text.slice(start < 0 ? 0 : start + 1, end).trim();
}