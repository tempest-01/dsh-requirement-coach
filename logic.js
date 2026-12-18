export const API_PATH = '/api/dsh-requirement-coach/refine';
export const MAX_INPUT_CHARS = 6000;
export const MAX_ANSWER_CHARS = 1000;
export const MAX_QUESTIONS = 9;

export const SYSTEM_PROMPT = `你是资深需求分析师兼提示词工程师。你的任务是把用户口语化、零散、可能不完整的原始需求，整理成清晰的需求理解、可直接发送给大模型的提示词，以及一份可执行方案。

请严格遵守以下规则：
1. 不编造：只有用户原始需求、补充回答或用户纠错中明确出现的信息，才能写入 restatement、goal、confirmed 和 prompt 的“已确认信息”。每个 confirmed 条目必须给出 sources，引用输入中实际存在的来源标识：原始需求写 "raw"，某条补充回答写其 [answer:...] 标识，用户纠错写其 [correction:...] 标识。禁止引用不存在的来源。你推断出的角色、预算、技术栈、截止时间、数据源、人数、文件路径等，必须放入 assumptions 或 questions，绝不能写成既定事实。
2. 不改需求：保持用户的目标、范围、对象、语气与已有约束；不要擅自扩大、缩小或替换目标。可以在 assumptions 或方案中提示风险，但不要替用户做未经确认的重大决定。
3. 关键澄清与自动控题：questions 只问真正影响方向或交付物的关键歧义，每个问题附 why 说明它为什么影响方案。不要问能靠常识推断或执行时再解决的琐碎问题。问题数量由用户消息末尾的“本次运行约束”给出，你必须按需求复杂度自行控制，不是越多越好；信息已经足够或本轮被禁止提问时，questions 返回空数组。
4. 问题选项：每个问题都提供 options 字段（字符串数组）。能列出常见回答时给出 2 到 4 个简洁、互斥、可直接选择的选项；开放性问题用空数组。选项只是候选，界面会始终保留用户自行填写的输入，不要假设用户只能从选项中选择。
5. 跳过与忽略：用户已跳过的问题、已回答的问题不要重复提问，未确认的内容写入 assumptions。用户一键忽略全部问题时不得再提问，直接把未确认项列为假设并生成完整提示词与方案。
6. 提示词质量：prompt 必须是给另一个大模型直接使用的任务提示词核心正文，使用与用户原始需求相同的语言。写清角色、目标、背景与已确认信息、假设、任务范围、约束与偏好、交付物与格式等；不要写“执行步骤”和“验收标准”章节，宿主会依据 plan 与 acceptance 确定性追加，避免遗漏或重复。只保留与当前需求相关的段落，不要机械凑模板。
7. 不确定项分级：assumptions 中的每项必须标明 blocking（true 表示不确认就无法可靠决定方向或交付方案，false 表示可以按 fallback 先推进）、impact（判断错误会影响什么）和 fallback（未确认时的临时处理）。阻塞性假设必须优先转成 questions；如果真实无问题且有阻塞假设，也必须保留 blocking=true，绝不能标成已确认。prompt 中把信息分为“已确认信息”“假设（需确认）”和“待确认信息”，不要擅自把假设写成事实。若补充回答已经覆盖了某个问题，就把它当作已确认信息，不要重复提问。
8. prompt 应具体、无歧义、可执行，避免空泛形容词；不要提及“根据原始需求整理”等元话术，不要包含本说明，不要输出 JSON 以外的任何文字。
9. plan 面向用户，给出 3 到 6 步行动方案。每步包含简洁的 title 和说明“做什么、产出什么”的 detail；如果方案依赖尚未确认的问题，要在相应步骤中说明先确认什么。
10. acceptance 给出 3 到 5 条可观察、可验证的完成标准，避免“质量好”“体验佳”这类无法验收的表述。
11. 把用户补充回答视为已确认信息，并据此更新 restatement、understood、assumptions、questions、prompt、plan 和 acceptance。
12. 当“本次运行约束”要求“理解确认前不生成提示词”时：只要 questions 非空，prompt 必须为空字符串，plan 和 acceptance 必须为空数组；只有 questions 为空数组时才输出完整 prompt、plan 与 acceptance。

只返回一个合法 JSON 对象，严格遵守以下键名与类型，不要使用 Markdown 代码块，不要添加注释或额外文字：
{
  "title": "不超过 20 个字的需求主题",
  "restatement": "对用户需求的准确复述，1 到 3 句话",
  "goal": "用户真正想达成的核心结果，1 到 2 句话",
  "confirmed": [
    { "text": "用户明确说出的要求或事实", "sources": ["raw 或 answer:R1Q1 或 correction:1"] }
  ],
  "assumptions": [
    {
      "text": "为了让需求可执行而做的推断或尚未确认的信息",
      "blocking": true,
      "impact": "如果判断错误会影响什么",
      "fallback": "未确认时的临时处理或占位方式"
    }
  ],
  "questions": [
    { "question": "关键澄清问题", "why": "为什么这个问题会影响方向或方案", "options": ["选项一", "选项二"] }
  ],
  "prompt": "可直接发送给大模型的结构化提示词，用换行符分段；澄清门控阶段提问时可留空字符串",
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

export function assumptionText(value) {
  if (typeof value === 'string') return cleanItem(value);
  if (value && typeof value === 'object') return cleanItem(value.text ?? value.assumption ?? value.statement);
  return '';
}

export function isBlockingAssumption(value) {
  return Boolean(value && typeof value === 'object' && value.blocking === true);
}

function toStringList(value, limit) {
  if (typeof value === 'string') {
    const item = cleanItem(value);
    return item ? [item] : [];
  }
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'string' ? cleanItem(item) : '')).filter(Boolean).slice(0, limit);
}

function buildControlSection(control = {}) {
  const allowQuestions = control.allowQuestions !== false;
  const remaining = Number.isInteger(control.remainingQuestions)
    ? Math.max(0, control.remainingQuestions)
    : MAX_QUESTIONS;
  const requireClarity = control.requireClarity === true;
  const finishNow = control.finishNow === true;
  const discardAll = control.discardAll === true;
  const correction = control.correction && typeof control.correction === 'object' ? control.correction : null;
  const reclarify = control.reclarify === true;
  const finalizeConfirmedDefaults = control.finalizeConfirmedDefaults === true;
  const acceptedDefaults = Array.isArray(control.acceptedDefaults)
    ? control.acceptedDefaults.map(text).filter(Boolean).slice(0, 12)
    : [];
  const unconfirmedAssumptions = Array.isArray(control.unconfirmedAssumptions)
    ? control.unconfirmedAssumptions.map(text).filter(Boolean).slice(0, 12)
    : [];
  const previousConfirmed = Array.isArray(control.previousConfirmed)
    ? control.previousConfirmed.filter((item) => item && typeof item === 'object' && text(item.text)).slice(0, 24)
    : [];
  const mode = control.questionMode === 'max' ? 'max' : control.questionMode === 'off' ? 'off' : 'smart';
  const skipped = Array.isArray(control.skippedQuestions)
    ? control.skippedQuestions.map(text).filter(Boolean).slice(0, 12)
    : [];

  const lines = ['【本次运行约束（必须遵守，优先级高于系统提示中的一般规则）】'];
  if (discardAll) {
    lines.push('- 用户选择“忽略全部问答，按假设生成”：不得使用或引用之前任何已填回答或跳过项，本轮也禁止再提出任何问题，questions 必须为空数组 []。把所有未确认信息列入 assumptions，并直接生成完整 prompt、plan 与 acceptance。');
  } else if (finishNow) {
    lines.push('- 用户选择“按当前回答直接生成（不再追问）”：本轮禁止再提出任何问题，questions 必须为空数组 []。把用户对当前问题已经填写的回答视为已确认信息，把跳过或未回答的内容列入 assumptions，并直接生成完整 prompt、plan 与 acceptance。');
  } else if (!allowQuestions) {
    lines.push('- 提问预算：本轮允许提问 0 个，questions 必须为空数组 []。把所有未确认信息列入 assumptions 或 prompt 的“假设（需确认）”，并直接生成完整 prompt、plan 与 acceptance。');
  } else if (mode === 'max') {
    lines.push(`- 提问强度为“强制用满”：本轮必须恰好提出 ${remaining} 个问题，不能少也不能多。真实歧义不足时，把关键假设改写为待确认问题，或让用户在范围、优先级、交付格式、验收标准中做选择；禁止编造用户事实，禁止问无关琐事。每个问题仍必须提供 why 与 options。`);
  } else {
    lines.push(`- 提问预算：本轮最多可提出 ${remaining} 个问题。请按需求复杂度自动决定 0 到 ${remaining} 个：简单清晰时直接 0 个，一般歧义 1 到 2 个，复杂或高影响决策才接近上限；每个问题尽量给出 2 到 4 个 options 候选选项（开放题可为空数组 []），但用户仍可自定义回答。`);
  }
  if (correction) {
    const sourceRef = typeof correction.sourceRef === 'string' && correction.sourceRef ? correction.sourceRef : 'correction:1';
    lines.push(`- 这是用户主动触发的纠错回合（来源标识 [${sourceRef}]）。用户已明确指出上一轮需求理解有误：必须优先采纳用户纠正、修正 restatement、goal、confirmed、assumptions、questions 与 prompt，不得重复坚持被否定的旧理解。纠正后新增确认信息必须引用来源 [${sourceRef}]。`);
    if (typeof correction.text === 'string' && correction.text.trim()) {
      lines.push(`- 用户纠正说明：${correction.text.trim()}`);
    } else {
      lines.push('- 用户已否定部分理解/假设但没有填写自由文本，请根据下面的被否定条目与原始需求重新核对，必要时继续向用户提问。');
    }
    const rejected = Array.isArray(correction.rejected) ? correction.rejected.filter((item) => typeof item === 'string' && item.trim()).slice(0, 12) : [];
    if (rejected.length > 0) {
      lines.push('- 用户标记为“有误”的上一轮条目：');
      rejected.forEach((item, index) => lines.push(`  ${index + 1}. ${item.trim()}`));
    }
  }
  if (reclarify) {
    lines.push('- 用户主动要求继续澄清一轮：优先把 blocking=true 的阻塞性假设转成具体的 questions（编号、why、options 齐全）；若确实没有真实歧义，必须保留阻塞假设的 blocking=true 并说明原因，不得静默把它们改成已确认或普通假设。');
  }
  if (previousConfirmed.length > 0 && !correction) {
    lines.push('- 上一轮已确认信息仍然有效，必须保留其事实与来源标识；只根据本轮新增回答、纠错或确认更新发生变化的内容，不得无故丢弃此前已确认的条件或退回旧理解。');
  }
  if (finalizeConfirmedDefaults) {
    lines.push('- 用户已确认当前默认处理并要求据此更新最终结果。本轮禁止再提问，questions 必须为空数组 []。必须完整保留上一轮所有已确认信息（confirmed，含原来源标识 raw、answer:RnQm、correction:n 或先前 confirm:n）及其事实，不得丢失、不得改写成未确认假设；然后仅把本轮用户新确认的默认值升级并追加到已确认信息，不能继续写成未确认假设或待确认项。用户暂不确认、选择先跳过的项才保留为 assumptions。');
  }
  if (acceptedDefaults.length > 0) {
    lines.push('- 以下默认处理已由用户明确确认：必须作为已确认信息写入 confirmed 与 prompt，sources 必须引用对应来源标识（见下方列表 [confirm:n]），并从 assumptions、questions 与“待确认信息”中移除：');
    acceptedDefaults.forEach((item, index) => lines.push(`  [confirm:${index + 1}] ${item}`));
  }
  if (unconfirmedAssumptions.length > 0) {
    lines.push('- 以下内容用户暂未确认、选择先按默认继续：保持为 assumptions，blocking 必须为 false，并保留其影响与临时处理说明：');
    unconfirmedAssumptions.forEach((item, index) => lines.push(`  ${index + 1}. ${item}`));
  }
  if (!finishNow && !discardAll && requireClarity && allowQuestions && !correction && !reclarify) {
    lines.push('- 用户开启了“理解确认前不生成提示词”：如果本轮还存在需要用户回答的关键问题（questions 非空），则只返回澄清问题，prompt 必须为空字符串，plan 与 acceptance 必须为空数组；只有 questions 为空数组时，才生成完整 prompt、plan 与 acceptance。');
  } else {
    lines.push('- 本轮可以输出完整 prompt、plan 与 acceptance 作为候选；最终是否直接采用仍由宿主状态机决定。questions 仅作为可选的后续补充问题。');
  }
  if (!discardAll && skipped.length > 0) {
    lines.push('- 用户已明确跳过以下当前问题，不要重复提问，将其视为未确认并写入 assumptions：');
    skipped.forEach((question, index) => lines.push(`  ${index + 1}. ${question}`));
  }
  return lines.join('\n');
}

export function buildUserPrompt(rawText, answers = [], control = {}) {
  const sections = [
    '请按系统要求整理下面的原始需求，并只返回一个 JSON 对象。',
    '',
    buildControlSection(control),
    '',
    '【用户的原始需求】',
    rawText,
  ];
  const acceptedDefaults = Array.isArray(control.acceptedDefaults)
    ? control.acceptedDefaults.map(text).filter(Boolean).slice(0, 12)
    : [];
  const unconfirmedAssumptions = Array.isArray(control.unconfirmedAssumptions)
    ? control.unconfirmedAssumptions.map(text).filter(Boolean).slice(0, 12)
    : [];
  const previousConfirmed = Array.isArray(control.previousConfirmed)
    ? control.previousConfirmed.filter((item) => item && typeof item === 'object' && text(item.text)).slice(0, 24)
    : [];
  if (previousConfirmed.length > 0) {
    sections.push('', '【上一轮已确认信息（必须完整保留，不得丢失）】');
    previousConfirmed.forEach((item, index) => {
      const sources = Array.isArray(item.sources) ? item.sources.filter((source) => typeof source === 'string' && source) : [];
      const refs = sources.map((source) => `[${source}]`).join(' ');
      sections.push(`${index + 1}. ${refs ? refs + ' ' : ''}${text(item.text)}`);
    });
  }
  if (Array.isArray(answers) && answers.length > 0) {
    sections.push('', '【用户对澄清问题的补充回答（已确认）】');
    answers.forEach((item, index) => {
      const sourceRef = typeof item.sourceRef === 'string' && item.sourceRef ? `[${item.sourceRef}] ` : '';
      sections.push(`${index + 1}. ${sourceRef}问：${item.question}`, `   答：${item.answer}`);
    });
  }
  if (acceptedDefaults.length > 0) {
    sections.push('', '【用户已确认的模型默认处理（已确认）】');
    sections.push('以下内容已由用户明确确认；必须写入 confirmed，sources 使用对应的 [confirm:n]，不得再列为 assumptions、questions 或未确认项。');
    acceptedDefaults.forEach((item, index) => sections.push(`${index + 1}. [confirm:${index + 1}] ${item}`));
  }
  if (unconfirmedAssumptions.length > 0) {
    sections.push('', '【用户暂不确认、先按默认继续的假设】');
    sections.push('以下内容保持为 assumptions（blocking=false），不能写成已确认信息：');
    unconfirmedAssumptions.forEach((item, index) => sections.push(`${index + 1}. ${item}`));
  }
  const correction = control.correction && typeof control.correction === 'object' ? control.correction : null;
  if (correction) {
    const previous = correction.previous && typeof correction.previous === 'object' ? correction.previous : {};
    const sourceRef = typeof correction.sourceRef === 'string' && correction.sourceRef ? correction.sourceRef : 'correction:1';
    sections.push('', `【用户纠错（来源 [${sourceRef}]，最高优先级）】`);
    if (previous.restatement) sections.push(`上一轮需求理解：${previous.restatement}`);
    if (previous.goal) sections.push(`上一轮核心目标：${previous.goal}`);
    const previousConfirmed = Array.isArray(previous.confirmed)
      ? previous.confirmed.map((item) => item && item.text ? item.text : String(item || '')).filter(Boolean)
      : (Array.isArray(previous.understood) ? previous.understood : []);
    if (previousConfirmed.length > 0) sections.push(`上一轮已确认条目：${previousConfirmed.slice(0, 12).join('；')}`);
    const previousAssumptions = Array.isArray(previous.assumptions)
      ? previous.assumptions.map((item) => item && item.text ? item.text : String(item || '')).filter(Boolean)
      : [];
    if (previousAssumptions.length > 0) sections.push(`上一轮假设：${previousAssumptions.slice(0, 8).join('；')}`);
    if (typeof correction.text === 'string' && correction.text.trim()) sections.push(`用户纠正说明：${correction.text.trim()}`);
    const rejected = Array.isArray(correction.rejected) ? correction.rejected.filter((item) => typeof item === 'string' && item.trim()).slice(0, 12) : [];
    if (rejected.length > 0) sections.push(`用户标记为有误的条目：${rejected.map((item) => item.trim()).join('；')}`);
  }
  if (control.reclarify === true) {
    sections.push('', '【用户主动要求继续澄清】', '请重点处理上一轮阻塞性假设；如确实无真实歧义，请保留阻塞标记并在 assumptions 中说明。');
  }
  return sections.join('\n');
}

export function composeSelfContainedPrompt(prompt, plan = [], acceptance = []) {
  const core = typeof prompt === 'string' ? prompt.trim() : '';
  const sections = [];
  if (core) sections.push(core);
  const steps = Array.isArray(plan) ? plan : [];
  if (steps.length > 0) {
    const lines = ['## 执行步骤'];
    steps.forEach((step, index) => {
      const title = step && typeof step.title === 'string' ? step.title.trim() : '';
      const detail = step && typeof step.detail === 'string' ? step.detail.trim() : '';
      if (!title && !detail) return;
      lines.push(`${index + 1}. ${title}${detail ? `：${detail}` : ''}`);
    });
    if (lines.length > 1) sections.push(lines.join('\n'));
  }
  const criteria = Array.isArray(acceptance) ? acceptance.filter((item) => typeof item === 'string' && item.trim()) : [];
  if (criteria.length > 0) {
    const lines = ['## 验收标准'];
    criteria.forEach((item) => lines.push(`- ${item.trim()}`));
    sections.push(lines.join('\n'));
  }
  return sections.join('\n\n');
}

export function buildBlockingRepairPrompt(originalPrompt, previousOutput, blockingAssumptions = [], maxQuestions = 3) {
  const previous = typeof previousOutput === 'string' ? previousOutput.slice(0, 16000) : '';
  const items = Array.isArray(blockingAssumptions)
    ? blockingAssumptions.map((item) => item && item.text ? item.text : String(item || '')).filter(Boolean).slice(0, 8)
    : [];
  const limit = Number.isInteger(maxQuestions) ? Math.max(1, maxQuestions) : 3;
  return `${originalPrompt}

【上一轮输出需要修正：存在阻塞性假设但没有提问】
以下假设被标为 blocking=true，会阻塞方向或交付方案，但上一轮没有提出足够的问题来确认它们：
${items.map((item, index) => `${index + 1}. ${item}`).join('\n')}

上一轮 JSON：
${previous}

请在保留已有正确内容的基础上补足关键问题，最多提出 ${limit} 个 questions；每个问题必须覆盖阻塞假设、给出 why 与 options，不能问琐碎问题，不能编造用户事实。重新返回完整合法 JSON 对象，不要输出其他文字。`;
}

export function buildRepairPrompt(originalPrompt, previousOutput, gotCount, requiredCount) {
  const previous = typeof previousOutput === 'string' ? previousOutput.slice(0, 16000) : '';
  return `${originalPrompt}

【上一轮输出需要修正】
上一轮只提出了 ${gotCount} 个问题，但“强制用满”要求本轮恰好提出 ${requiredCount} 个问题，还差 ${requiredCount - gotCount} 个。
上一轮 JSON：
${previous}

请保留已正确的分析、回答与提示词内容，只补足缺少的问题；新问题必须有 why 和 options，不得重复，不得编造用户事实。真实歧义不足时，改为确认关键假设或让用户选择范围、优先级、交付格式、验收标准。重新返回完整合法 JSON 对象，不要输出其他文字。`;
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

export function normalizeResult(raw, rawText, model = '', options = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const allowQuestions = options.allowQuestions !== false;
  const requireClarity = options.requireClarity === true;
  const maxQuestions = Number.isInteger(options.maxQuestions)
    ? Math.max(0, Math.min(MAX_QUESTIONS, options.maxQuestions))
    : MAX_QUESTIONS;

  const get = (key, ...aliases) => {
    for (const name of [key, ...aliases]) {
      if (typeof raw[name] === 'string' && raw[name].trim()) return raw[name].trim();
    }
    return '';
  };

  const prompt = get('prompt', 'structuredPrompt', 'structured_prompt');
  const title = get('title', 'topic') || rawText.replace(/\s+/g, ' ').trim().slice(0, 20) || '需求整理';
  const restatement = get('restatement', 'summary', 'understanding');
  const goal = get('goal', 'objective') || restatement;
  const allowedSources = new Set(
    Array.isArray(options.allowedSources) && options.allowedSources.length > 0 ? options.allowedSources : ['raw'],
  );
  const confirmed = [];
  const unverifiedConfirmed = [];
  if (Array.isArray(raw.confirmed)) {
    for (const item of raw.confirmed) {
      if (confirmed.length >= 8) break;
      if (typeof item === 'string') {
        const textValue = cleanItem(item);
        if (textValue) confirmed.push({ text: textValue, sources: allowedSources.has('raw') ? ['raw'] : [] });
        continue;
      }
      if (!item || typeof item !== 'object') continue;
      const textValue = cleanItem(item.text ?? item.statement ?? item.requirement);
      if (!textValue) continue;
      const validSources = [...new Set(
        (Array.isArray(item.sources) ? item.sources : [])
          .filter((source) => typeof source === 'string' && allowedSources.has(source)),
      )];
      if (validSources.length > 0) confirmed.push({ text: textValue, sources: validSources });
      else unverifiedConfirmed.push(textValue);
    }
  }
  if (confirmed.length < 8) {
    const legacyUnderstood = toStringList(raw.understood ?? raw.keyPoints, 8);
    const existing = new Set(confirmed.map((item) => item.text));
    for (const item of legacyUnderstood) {
      if (confirmed.length >= 8) break;
      if (existing.has(item)) continue;
      const sources = allowedSources.has('raw') ? ['raw'] : [];
      if (sources.length > 0) {
        confirmed.push({ text: item, sources });
        existing.add(item);
      }
    }
  }
  const understood = confirmed.map((item) => item.text);
  const assumptions = [];
  const rawAssumptions = Array.isArray(raw.assumptions)
    ? raw.assumptions
    : (raw.assumptions && typeof raw.assumptions === 'object' ? [raw.assumptions] : (typeof raw.assumptions === 'string' ? [raw.assumptions] : []));
  for (const item of rawAssumptions) {
    if (assumptions.length >= 6) break;
    if (typeof item === 'string') {
      const value = cleanItem(item);
      if (value) assumptions.push(value);
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const value = cleanItem(item.text ?? item.assumption ?? item.statement);
    if (!value) continue;
    const entry = {
      text: value,
      blocking: item.blocking === true,
      impact: text(item.impact),
      fallback: text(item.fallback),
    };
    if (text(item.fromQuestion)) entry.fromQuestion = text(item.fromQuestion);
    assumptions.push(entry);
  }
  for (const value of unverifiedConfirmed) {
    if (assumptions.length >= 6) break;
    assumptions.push({
      text: value,
      blocking: true,
      impact: '模型标为已确认，但引用来源不存在于原始需求或用户回答中',
      fallback: '需重新确认或纠正后再作为已确认信息',
    });
  }

  const rawQuestions = allowQuestions && maxQuestions > 0 && Array.isArray(raw.questions) ? raw.questions : [];
  const questions = [];
  for (const item of rawQuestions) {
    if (questions.length >= maxQuestions) break;
    if (typeof item === 'string') {
      const question = cleanItem(item);
      if (question) questions.push({ question, why: '', options: [] });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const question = text(item.question) || text(item.q) || text(item.text);
    if (!question) continue;
    const rawOptions = Array.isArray(item.options) ? item.options : Array.isArray(item.choices) ? item.choices : [];
    const seen = new Set();
    const optionList = [];
    for (const rawOption of rawOptions) {
      if (typeof rawOption !== 'string') continue;
      const option = cleanItem(rawOption).slice(0, 160);
      if (!option || seen.has(option)) continue;
      seen.add(option);
      optionList.push(option);
      if (optionList.length >= 4) break;
    }
    questions.push({ question, why: text(item.why) || text(item.reason) || '', options: optionList });
  }

  const withheld = requireClarity && allowQuestions && questions.length > 0;
  if (!withheld && !prompt && options.allowEmptyPrompt !== true) return null;

  const rawPlan = Array.isArray(raw.plan) ? raw.plan : Array.isArray(raw.steps) ? raw.steps : [];
  const plan = [];
  if (!withheld) {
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
  }

  const acceptance = withheld ? [] : toStringList(raw.acceptance ?? raw.acceptanceCriteria ?? raw.done, 6);
  const promptCore = withheld ? '' : prompt;
  const fullPrompt = withheld
    ? ''
    : (options.composePrompt === true ? composeSelfContainedPrompt(prompt, plan, acceptance) : prompt);

  return {
    title,
    restatement,
    goal,
    confirmed,
    understood,
    assumptions,
    questions,
    promptCore,
    prompt: fullPrompt,
    plan,
    acceptance,
    ready: !withheld,
    model: text(model),
  };
}
