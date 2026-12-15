import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_QUESTIONS,
  buildUserPrompt,
  extractJsonObject,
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
  const result = normalizeResult(raw, '原始需求', 'deepseek-test');
  assert.equal(result.title, '销售周报自动化');
  assert.equal(result.goal, '每周自动整理销售数据。');
  assert.deepEqual(result.understood, ['每周一次', '输出周报']);
  assert.deepEqual(result.assumptions, ['用户使用企业微信']);
  assert.equal(result.questions.length, MAX_QUESTIONS);
  assert.deepEqual(result.questions[1], { question: '发送给谁？', why: '决定权限与格式' });
  assert.deepEqual(result.questions[2], { question: '是否需要图表？', why: '影响交付物' });
  assert.match(result.prompt, /你是一名数据分析师/);
  assert.deepEqual(result.plan, [
    { title: '确认数据源', detail: '' },
    { title: '读取销售表', detail: '导出本周数据' },
    { title: '生成周报', detail: '按模板输出' },
  ]);
  assert.deepEqual(result.acceptance, ['周报包含本周汇总', '数据与源表一致']);
  assert.equal(result.model, 'deepseek-test');
});

test('normalizeResult gives a readable fallback title and passes goal through when restatement is absent', () => {
  const result = normalizeResult({ prompt: 'p', goal: '把需求讲清楚' }, '第一行需求\n第二行细节', 'm');
  assert.equal(result.title, '第一行需求 第二行细节'.slice(0, 20));
  assert.equal(result.restatement, '');
  assert.equal(result.goal, '把需求讲清楚');
  assert.deepEqual(result.plan, []);
  assert.deepEqual(result.acceptance, []);
});
