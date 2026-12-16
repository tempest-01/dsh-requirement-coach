import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_QUESTIONS,
  buildBlockingRepairPrompt,
  buildRepairPrompt,
  buildUserPrompt,
  composeSelfContainedPrompt,
  extractJsonObject,
  isBlockingAssumption,
  normalizeResult,
} from '../logic.js';

test('buildUserPrompt includes raw requirement and only supplied answers', () => {
  const first = buildUserPrompt('  帮我整理周报  ');
  assert.match(first, /帮我整理周报/);
  assert.doesNotMatch(first, /补充回答/);

  const second = buildUserPrompt('帮我整理周报', [
    { question: '数据从哪里来？', answer: '从销售表导出' },
  ]);
  assert.match(second, /【用户对澄清问题的补充回答（已确认）】/);
  assert.match(second, /问：数据从哪里来？/);
  assert.match(second, /答：从销售表导出/);
});

test('extractJsonObject handles fenced output, leading prose, braces in strings and escapes', () => {
  const fenced = '```json\n{"title":"测试","prompt":"包含 } 和 { 以及 \\"引号\\""}\n```';
  const parsed = extractJsonObject(fenced);
  assert.equal(parsed.title, '测试');
  assert.match(parsed.prompt, /包含 \} 和 \{/);

  const leading = '说明文字 {不是 JSON} 后接结果：{"title":"结果","prompt":"ok"} 谢谢';
  assert.deepEqual(extractJsonObject(leading), { title: '结果', prompt: 'ok' });
});

test('extractJsonObject returns null for non-object or malformed output', () => {
  assert.equal(extractJsonObject(''), null);
  assert.equal(extractJsonObject('没有 JSON'), null);
  assert.equal(extractJsonObject('{"title": "截断"'), null);
  assert.equal(extractJsonObject('[1,2,3]'), null);
});

test('normalizeResult rejects missing prompt', () => {
  assert.equal(normalizeResult({}, '原始需求', 'model-x'), null);
  assert.equal(normalizeResult(null, '原始需求'), null);
  assert.equal(normalizeResult({ prompt: '   ' }, '原始需求'), null);
});

test('normalizeResult fills optional aliases, bounds arrays and drops empty questions', () => {
  const raw = {
    topic: '销售周报自动化',
    summary: '每周自动整理销售数据。',
    understood: ['- 每周一次', '• 输出周报', '', 42],
    assumptions: '用户使用企业微信',
    questions: [
      '数据源是什么？',
      { question: '发送给谁？', reason: '决定权限与格式' },
      { q: '是否需要图表？', why: '影响交付物' },
      { question: '这题会被截掉吗？' },
      { question: '', why: '' },
      { why: '缺少问题文本' },
    ],
    structuredPrompt: '你是一名数据分析师……\n目标：自动生成周报。',
    plan: [
      '确认数据源',
      { step: '读取销售表', description: '导出本周数据' },
      { title: '生成周报', detail: '按模板输出' },
    ],
    acceptanceCriteria: ['周报包含本周汇总', '数据与源表一致'],
  };
  const result = normalizeResult(raw, '原始需求', 'deepseek-test', { maxQuestions: 3 });
  assert.equal(result.title, '销售周报自动化');
  assert.equal(result.goal, '每周自动整理销售数据。');
  assert.deepEqual(result.understood, ['每周一次', '输出周报']);
  assert.deepEqual(result.assumptions, ['用户使用企业微信']);
  assert.equal(result.questions.length, 3);
  assert.deepEqual(result.questions[1], { question: '发送给谁？', why: '决定权限与格式', options: [] });
  assert.deepEqual(result.questions[2], { question: '是否需要图表？', why: '影响交付物', options: [] });
  assert.equal(result.ready, true);
  assert.match(result.prompt, /你是一名数据分析师/);
  assert.deepEqual(result.plan, [
    { title: '确认数据源', detail: '' },
    { title: '读取销售表', detail: '导出本周数据' },
    { title: '生成周报', detail: '按模板输出' },
  ]);
  assert.deepEqual(result.acceptance, ['周报包含本周汇总', '数据与源表一致']);
  assert.equal(result.model, 'deepseek-test');
});

test('buildUserPrompt injects dynamic question budget, complexity, options and screen rules', () => {
  const clarify = buildUserPrompt('原始需求', [], {
    allowQuestions: true,
    remainingQuestions: 2,
    requireClarity: true,
    skippedQuestions: ['是否要自动发送？'],
  });
  assert.match(clarify, /本轮最多可提出 2 个问题/);
  assert.match(clarify, /按需求复杂度自动决定/);
  assert.match(clarify, /options 候选选项/);
  assert.match(clarify, /理解确认前不生成提示词/);
  assert.match(clarify, /不要重复提问/);
  assert.match(clarify, /是否要自动发送/);

  const noQuestions = buildUserPrompt('原始需求', [], { allowQuestions: false });
  assert.match(noQuestions, /本轮允许提问 0 个，questions 必须为空数组/);
  assert.doesNotMatch(noQuestions, /最多可提出/);

  const maxMode = buildUserPrompt('原始需求', [], { allowQuestions: true, remainingQuestions: 2, questionMode: 'max' });
  assert.match(maxMode, /强制用满.*恰好提出 2 个问题/);
  assert.match(maxMode, /禁止编造用户事实/);

  const discard = buildUserPrompt('原始需求', [], { allowQuestions: false, discardAll: true, skippedQuestions: ['旧问题'] });
  assert.match(discard, /忽略全部问答，按假设生成/);
  assert.match(discard, /不得使用或引用之前任何已填回答/);
  assert.doesNotMatch(discard, /用户已明确跳过/);

  const finish = buildUserPrompt('原始需求', [], { allowQuestions: false, finishNow: true, skippedQuestions: ['旧问题'] });
  assert.match(finish, /按当前回答直接生成（不再追问）/);
  assert.match(finish, /用户已明确跳过以下当前问题/);

  const repair = buildRepairPrompt('原始提示词', '{"questions":[{"question":"已有问题"}]}', 1, 3);
  assert.match(repair, /只提出了 1 个问题/);
  assert.match(repair, /恰好提出 3 个问题，还差 2 个/);
  assert.match(repair, /已有问题/);
  assert.match(repair, /重新返回完整合法 JSON/);
});

test('normalizeResult keeps suggested options, drops invalid/duplicate/extra options', () => {
  const raw = {
    prompt: '最终提示词',
    questions: [
      {
        question: '发送到哪里？',
        why: '决定通知方式',
        options: ['企业微信群', '企业微信群', ' 钉钉群 ', '', 42, '飞书群', '邮件', '第五个会被截掉'],
      },
      { question: '开放题', options: 'not-an-array' },
      '字符串问题',
    ],
  };
  const result = normalizeResult(raw, '原始需求', 'm');
  assert.deepEqual(result.questions[0].options, ['企业微信群', '钉钉群', '飞书群', '邮件']);
  assert.deepEqual(result.questions[1].options, []);
  assert.deepEqual(result.questions[2], { question: '字符串问题', why: '', options: [] });
});

test('clarify gate withholds prompt while questions remain, accepts question-only output', () => {
  const raw = {
    restatement: '先确认平台',
    assumptions: ['可能使用在线表格'],
    questions: [{ question: '使用哪个平台？', options: ['企业微信', '钉钉'] }],
    prompt: '即使模型给了提示词也必须被扣留',
    plan: [{ title: '不应出现', detail: '不应出现' }],
    acceptance: ['不应出现'],
  };
  const gated = normalizeResult(raw, '原始需求', 'm', {
    allowQuestions: true,
    requireClarity: true,
    maxQuestions: 3,
  });
  assert.equal(gated.ready, false);
  assert.equal(gated.prompt, '');
  assert.deepEqual(gated.plan, []);
  assert.deepEqual(gated.acceptance, []);
  assert.equal(gated.questions.length, 1);
  assert.deepEqual(gated.questions[0].options, ['企业微信', '钉钉']);

  const questionOnly = normalizeResult({
    questions: [{ question: '交付格式？', options: ['Markdown', 'Word'] }],
  }, '原始需求', 'm', { allowQuestions: true, requireClarity: true, maxQuestions: 3 });
  assert.equal(questionOnly.ready, false);
  assert.equal(questionOnly.prompt, '');

  const ready = normalizeResult({ prompt: '最终提示词', questions: [] }, '原始需求', 'm', {
    allowQuestions: true,
    requireClarity: true,
    maxQuestions: 3,
  });
  assert.equal(ready.ready, true);
  assert.equal(ready.prompt, '最终提示词');
});

test('disabled questions force an empty list and prompt is required unless gated', () => {
  const raw = {
    prompt: '直接生成的提示词',
    questions: [{ question: '不应显示的问题', options: ['A'] }],
  };
  const disabled = normalizeResult(raw, '原始需求', 'm', {
    allowQuestions: false,
    requireClarity: true,
    maxQuestions: 3,
  });
  assert.equal(disabled.ready, true);
  assert.deepEqual(disabled.questions, []);
  assert.equal(disabled.prompt, '直接生成的提示词');

  assert.equal(normalizeResult({ questions: [{ question: '仍然有疑问？' }] }, '原始需求', 'm', {
    allowQuestions: false,
    requireClarity: true,
  }), null);
  assert.equal(normalizeResult({ prompt: '', questions: [] }, '原始需求', 'm', {
    allowQuestions: true,
    requireClarity: true,
  }), null);
});

test('normalizeResult gives a readable fallback title and passes goal through when restatement is absent', () => {
  const result = normalizeResult({ prompt: 'p', goal: '把需求讲清楚' }, '第一行需求\n第二行细节', 'm');
  assert.equal(result.title, '第一行需求 第二行细节'.slice(0, 20));
  assert.equal(result.restatement, '');
  assert.equal(result.goal, '把需求讲清楚');
  assert.deepEqual(result.plan, []);
  assert.deepEqual(result.acceptance, []);
});

test('normalizeResult validates provenance, keeps blocking assumptions structured and moves invalid sources to assumptions', () => {
  const raw = {
    restatement: '上传周报',
    confirmed: [
      { text: '每周五发送', sources: ['raw'] },
      { text: '附件使用 PDF', sources: ['answer:R1Q1', 'forged:source'] },
      { text: '由张经理审批', sources: ['answer:R9Q9'] },
    ],
    assumptions: [
      { text: '使用企业邮箱', blocking: true, impact: '影响发送通道', fallback: '保留邮件配置占位' },
      { text: '单语言中文', blocking: false, impact: '影响模板', fallback: '只写中文模板' },
      '旧版字符串假设',
    ],
    prompt: '核心提示词',
    plan: [{ title: '确认数据', detail: '产出清单' }],
    acceptance: ['周五前可发送'],
  };
  const result = normalizeResult(raw, '原始需求', 'm', {
    allowedSources: ['raw', 'answer:R1Q1'],
    composePrompt: true,
  });
  assert.deepEqual(result.understood, ['每周五发送', '附件使用 PDF']);
  assert.deepEqual(result.confirmed, [
    { text: '每周五发送', sources: ['raw'] },
    { text: '附件使用 PDF', sources: ['answer:R1Q1'] },
  ]);
  assert.equal(result.assumptions[0].blocking, true);
  assert.equal(isBlockingAssumption(result.assumptions[0]), true);
  assert.equal(isBlockingAssumption(result.assumptions[1]), false);
  assert.equal(result.assumptions[2], '旧版字符串假设');
  assert.equal(result.assumptions[3].text, '由张经理审批');
  assert.equal(result.assumptions[3].blocking, true);
  assert.match(result.assumptions[3].impact, /引用来源不存在/);
  assert.equal(result.promptCore, '核心提示词');
  assert.match(result.prompt, /## 执行步骤/);
  assert.match(result.prompt, /1\. 确认数据：产出清单/);
  assert.match(result.prompt, /## 验收标准/);
  assert.match(result.prompt, /- 周五前可发送/);
});

test('composeSelfContainedPrompt is deterministic and buildBlockingRepairPrompt targets blocking unknowns', () => {
  const composed = composeSelfContainedPrompt('核心正文', [
    { title: '步骤一', detail: '产出 A' },
    { title: '步骤二', detail: '' },
  ], ['标准一', '标准二']);
  assert.equal(composed, '核心正文\n\n## 执行步骤\n1. 步骤一：产出 A\n2. 步骤二\n\n## 验收标准\n- 标准一\n- 标准二');
  assert.equal(composeSelfContainedPrompt('仅正文', [], []), '仅正文');
  const repair = buildBlockingRepairPrompt('原始提示', '{"assumptions":[]}', [
    { text: '预算未知', blocking: true },
    { text: '截止时间未知', blocking: true },
  ], 2);
  assert.match(repair, /存在阻塞性假设但没有提问/);
  assert.match(repair, /1\. 预算未知/);
  assert.match(repair, /2\. 截止时间未知/);
  assert.match(repair, /最多提出 2 个 questions/);
});

test('buildUserPrompt labels answer sources and carries correction and reclarify instructions', () => {
  const withAnswer = buildUserPrompt('原始需求', [
    { question: '谁审批？', answer: '财务', sourceRef: 'answer:R1Q1' },
  ], {});
  assert.match(withAnswer, /\[answer:R1Q1\] 问：谁审批？/);
  const correction = buildUserPrompt('原始需求', [], {
    correction: {
      sourceRef: 'correction:1',
      text: '预算实际是 8 万',
      rejected: ['预算 3 万'],
      previous: {
        restatement: '旧理解',
        confirmed: [{ text: '预算 3 万', sources: ['raw'] }],
        assumptions: [{ text: '可能含移动端', blocking: true }],
      },
    },
  });
  assert.match(correction, /【用户纠错（来源 \[correction:1\]，最高优先级）】/);
  assert.match(correction, /上一轮需求理解：旧理解/);
  assert.match(correction, /上一轮假设：可能含移动端/);
  assert.match(correction, /用户纠正说明：预算实际是 8 万/);
  assert.match(correction, /预算 3 万/);
  const reclarify = buildUserPrompt('原始需求', [], { reclarify: true });
  assert.match(reclarify, /【用户主动要求继续澄清】/);
});
