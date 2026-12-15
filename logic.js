export const API_PATH = '/api/dsh-requirement-coach/refine';
export const MAX_INPUT_CHARS = 6000;
export const MAX_ANSWER_CHARS = 1000;
export const MAX_QUESTIONS = 3;

export const SYSTEM_PROMPT = `你是资深需求分析师兼提示词工程师。你的任务是把用户口语化、零散、可能不完整的原始需求，整理成清晰的需求理解、可直接发送给大模型的提示词，以及一份可执行方案。

请严格遵守以下规则：
1. 不编造：只有用户原始需求或补充回答中明确出现的信息，才能写入 restatement、goal、understood 和 prompt 的“已确认信息”。你推断出的角色、预算、技术栈、截止时间、数据源、人数、文件路径等，必须放入 assumptions 或 questions，绝不能写成既定事实。
2. 不改需求：保持用户的目标、范围、对象、语气与已有约束；不要擅自扩大、缩小或替换目标。可以在 assumptions 或方案中提示风险，但不要替用户做未经确认的重大决定。
3. 关键澄清：questions 只问真正影响方向或交付物的关键歧义，最多 ${MAX_QUESTIONS} 个，每个问题附 why 说明它为什么影响方案。不要问能靠常识推断或执行时再解决的琐碎问题。信息已经足够时，questions 返回空数组。
4. 提示词质量：prompt 必须是给另一个大模型直接使用的任务提示词，使用与用户原始需求相同的语言。根据需求选用合适的小标题分段，例如：角色、目标、背景与已知信息、任务范围、约束与偏好、交付物与格式、执行步骤、验收标准；只保留与当前需求相关的段落，不要机械凑模板。
5. 不确定项透明：prompt 中把信息分为“已确认信息”和“假设（需确认）”；尚未回答的关键问题写入“待确认信息”，并明确指示目标模型先向用户确认这些事项，不要擅自假设。若补充回答已经覆盖了某个问题，就把它当作已确认信息，不要重复提问。
6. prompt 应具体、无歧义、可执行，避免空泛形容词；不要提及“根据原始需求整理”等元话术，不要包含本说明，不要输出 JSON 以外的任何文字。
7. plan 面向用户，给出 3 到 6 步行动方案。每步包含简洁的 title 和说明“做什么、产出什么”的 detail；如果方案依赖尚未确认的问题，要在相应步骤中说明先确认什么。
8. acceptance 给出 3 到 5 条可观察、可验证的完成标准，避免“质量好”“体验佳”这类无法验收的表述。
9. 把用户补充回答视为已确认信息，并据此更新 restatement、understood、assumptions、questions、prompt、plan 和 acceptance。

只返回一个合法 JSON 对象，严格遵守以下键名与类型，不要使用 Markdown 代码块，不要添加注释或额外文字：
{
  "title": "不超过 20 个字的需求主题",
  "restatement": "对用户需求的准确复述，1 到 3 句话",
  "goal": "用户真正想达成的核心结果，1 到 2 句话",
  "understood": ["用户已明确说出的要点"],
  "assumptions": ["为了让需求可执行而做的推断，尚未经用户确认"],
  "questions": [
    { "question": "关键澄清问题", "why": "为什么这个问题会影响方向或方案" }
  ],
  "prompt": "可直接发送给大模型的结构化提示词，用换行符分段",
  "plan": [
    { "title": "步骤标题", "detail": "具体做什么，以及能得到什么产出" }
  ],
  "acceptance": ["可观察、可验证的验收标准"]
}`;

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function cleanItem(value) {
  return text(value).replace(/^\s*(?:[-*•·]|\d+[.)、])\s*/, '').trim();
}

function toStringList(value, limit) {
  if (typeof value === 'string') {
    const item = cleanItem(value);
    return item ? [item] : [];
  }
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'string' ? cleanItem(item) : '')).filter(Boolean).slice(0, limit);
}

export function buildUserPrompt(rawText, answers = []) {
  const sections = [
    '请按系统要求整理下面的原始需求，并只返回一个 JSON 对象。',
    '',
    '【用户的原始需求】',
    rawText,
  ];
  if (Array.isArray(answers) && answers.length > 0) {
    sections.push('', '【用户对澄清问题的补充回答（已确认）】');
    answers.forEach((item, index) => {
      sections.push(`${index + 1}. 问：${item.question}`, `   答：${item.answer}`);
    });
  }
  return sections.join('\n');
}

function balancedObjectAt(source, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return null;
}

/** Extract the first balanced JSON object that actually parses. */
export function extractJsonObject(rawOutput) {
  if (typeof rawOutput !== 'string') return null;
  const source = rawOutput.replace(/^\uFEFF/, '');
  for (let start = source.indexOf('{'); start !== -1; start = source.indexOf('{', start + 1)) {
    const candidate = balancedObjectAt(source, start);
    if (candidate === null) continue;
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      // Try the next object start; models sometimes prefix an explanation with braces.
    }
  }
  return null;
}

export function normalizeResult(raw, rawText, model = '') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const get = (key, ...aliases) => {
    for (const name of [key, ...aliases]) {
      if (typeof raw[name] === 'string' && raw[name].trim()) return raw[name].trim();
    }
    return '';
  };

  const prompt = get('prompt', 'structuredPrompt', 'structured_prompt');
  if (!prompt) return null;

  const title = get('title', 'topic') || rawText.replace(/\s+/g, ' ').trim().slice(0, 20) || '需求整理';
  const restatement = get('restatement', 'summary', 'understanding');
  const goal = get('goal', 'objective') || restatement;
  const understood = toStringList(raw.understood ?? raw.keyPoints ?? raw.confirmed, 8);
  const assumptions = toStringList(raw.assumptions, 6);

  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  const questions = [];
  for (const item of rawQuestions) {
    if (questions.length >= MAX_QUESTIONS) break;
    if (typeof item === 'string') {
      const question = cleanItem(item);
      if (question) questions.push({ question, why: '' });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const question = text(item.question) || text(item.q) || text(item.text);
    if (!question) continue;
    questions.push({ question, why: text(item.why) || text(item.reason) || '' });
  }

  const rawPlan = Array.isArray(raw.plan) ? raw.plan : Array.isArray(raw.steps) ? raw.steps : [];
  const plan = [];
  for (const item of rawPlan) {
    if (plan.length >= 7) break;
    if (typeof item === 'string') {
      const value = cleanItem(item);
      if (value) plan.push({ title: value.slice(0, 40), detail: '' });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const detail = text(item.detail) || text(item.description) || text(item.action);
    const rawTitle = text(item.title) || text(item.step) || text(item.name);
    const stepTitle = rawTitle || (detail ? detail.slice(0, 32) : '');
    if (stepTitle) plan.push({ title: stepTitle, detail: rawTitle && detail === stepTitle ? '' : detail });
  }

  const acceptance = toStringList(raw.acceptance ?? raw.acceptanceCriteria ?? raw.done, 6);

  return {
    title,
    restatement,
    goal,
    understood,
    assumptions,
    questions,
    prompt,
    plan,
    acceptance,
    model: text(model),
  };
}
