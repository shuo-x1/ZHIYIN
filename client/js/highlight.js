export const skillAliases = {
  'Node.js': ['Node.js', 'NodeJS', 'Node'], Express: ['Express'], MySQL: ['MySQL'], Redis: ['Redis'],
  Docker: ['Docker'], Kubernetes: ['Kubernetes', 'K8s'], Java: ['Java'], 'Spring Boot': ['Spring Boot', 'SpringBoot'],
  Python: ['Python'], JavaScript: ['JavaScript'], TypeScript: ['TypeScript'], 'HTML/CSS': ['HTML', 'CSS'],
  React: ['React'], Vue: ['Vue'], Linux: ['Linux'], Git: ['Git'], MongoDB: ['MongoDB'],
  '微服务': ['微服务', 'Microservice'], MaaS: ['MaaS', '大模型', 'LLM'], OCR: ['OCR']
};

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function aliasEntries(skills) {
  const entries = skills.flatMap(skill => (skillAliases[skill] || [skill]).map(alias => ({ alias, skill })));
  return [...new Map(entries.map(item => [item.alias, item])).values()].sort((a, b) => b.alias.length - a.alias.length);
}

function replaceOnce(html, entries, renderer) {
  if (!entries.length) return html;
  const patterns = entries.map(item => {
    const alias = escapeRegExp(escapeHtml(item.alias));
    const previousCharacters = item.alias.toLowerCase() === 'js' ? '[a-z0-9.]' : '[a-z0-9]';
    return /^[\x00-\x7F]+$/.test(item.alias) ? `(?<!${previousCharacters})${alias}(?![a-z0-9])` : alias;
  });
  const regex = new RegExp(patterns.join('|'), 'gi');
  return html.replace(regex, value => {
    const entry = entries.find(item => item.alias.toLowerCase() === value.toLowerCase());
    return entry ? renderer(value, entry.skill) : value;
  });
}

function highlightLine(text, matchedSkills, activeSkill) {
  const html = escapeHtml(text);
  if (activeSkill) {
    return replaceOnce(html, aliasEntries([activeSkill]), (value, skill) => `<mark class="active-keyword" data-skill="${escapeHtml(skill)}">${value}</mark>`);
  }
  return replaceOnce(html, aliasEntries(matchedSkills), value => `<mark class="match">${value}</mark>`);
}

export function highlightResume(text, matchedSkills, activeSkill = '', flashTexts = []) {
  const keys = (Array.isArray(flashTexts) ? flashTexts : [flashTexts]).filter(Boolean);
  return String(text || '').split('\n').map(line => {
    const html = highlightLine(line, matchedSkills, activeSkill);
    if (!keys.some(key => line.includes(key))) return html;
    return `<span class="rewrite-flash">${html}</span>`;
  }).join('\n');
}

export function highlightJd(text, diagnosis) {
  const html = escapeHtml(text);
  const items = [...(diagnosis?.matches || []), ...(diagnosis?.gaps || [])];
  const entries = aliasEntries(items.map(item => item.skill));
  return replaceOnce(html, entries, (value, skill) => {
    const item = items.find(entry => entry.skill === skill);
    return `<button class="keyword-button ${item?.status === 'matched' ? 'matched' : ''}" data-keyword="${escapeHtml(skill)}">${value}</button>`;
  });
}