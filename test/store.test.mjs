import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CoachStore,
  DEFAULT_FEATURE_CONFIG,
  DOMAIN_SPEC,
  MAX_QUESTIONS_LIMIT,
  buildHistoryRecord,
  mergeFeatureConfig,
  parseFeatureConfig,
  parseGlobalState,
  parseHistoryRecord,
  parseHistoryRound,
  parsePendingRecord,
} from '../store.js';

class FakeTable {
  constructor() {
    this.map = new Map();
  }
  get size() {
    return this.map.size;
  }
  entries() {
    return this.map.entries();
  }
  keys() {
    return this.map.keys();
  }
  get(key) {
    return this.map.get(key);
  }
  async put(key, value) {
    this.map.set(key, value);
  }
  async delete(key) {
    return this.map.delete(key);
  }
  async deleteMany(keys) {
    let count = 0;
    for (const key of keys) {
      if (this.map.delete(key)) count += 1;
    }
    return count;
  }
}

class FakeDomain {
  constructor() {
    this.tableInstance = new FakeTable();
    this.pendingInstance = new FakeTable();
    this.globalValue = { ...DOMAIN_SPEC.global.initial };
    this.global = {
      get: () => this.globalValue,
      set: async (value) => {
        parseGlobalState(value);
        this.globalValue = value;
      },
    };
  }
  table(name) {
    if (name === 'pending') return this.pendingInstance;
    if (name !== 'history') throw new Error('unexpected table');
    return this.tableInstance;
  }
}

function record(id, createdAt, title) {
  return {
    version: 1,
    id,
    createdAt,
    title,
    rawText: '原始需求',
    clarifications: [],
    provider: 'p1',
    model: 'm1',
    result: {
      title,
      restatement: '',
      goal: '',
      understood: [],
      assumptions: [],
      questions: [],
      prompt: `提示词-${id}`,
      plan: [],
      acceptance: [],
      model: 'm1',
    },
  };
}

test('schemas reject malformed stored values', () => {
  assert.deepEqual(parseGlobalState({ preferredModel: null }), {
    preferredModel: null,
    featureDefaults: { ...DEFAULT_FEATURE_CONFIG },
    sessionFeatures: {},
  });
  assert.deepEqual(parseGlobalState({ preferredModel: { provider: ' p ', model: ' m ' } }).preferredModel, { provider: 'p', model: 'm' });
  assert.throws(() => parseGlobalState(null));
  assert.throws(() => parseGlobalState({ preferredModel: { provider: '', model: 'm' } }));
  assert.throws(() => parseGlobalState({ sessionFeatures: [] }));
  assert.throws(() => parseGlobalState({ featureDefaults: { maxQuestions: MAX_QUESTIONS_LIMIT + 1 } }));
  assert.throws(() => parseGlobalState({ featureDefaults: { questionMode: 'always' } }));
  assert.throws(() => parseGlobalState({ featureDefaults: { maxQuestionsPerRound: 0 } }));
  assert.throws(() => parseGlobalState({ featureDefaults: { maxRounds: 10 } }));
  assert.throws(() => parseGlobalState({ sessionFeatures: { s1: { askOnFirstPass: 'yes' } } }));
  assert.equal(DOMAIN_SPEC.global.schema.safeParse(null).success, false);
  assert.equal(DOMAIN_SPEC.name, 'requirement_coach');
  assert.equal(Object.keys(DOMAIN_SPEC.tables).join(','), 'history,pending');
  assert.throws(() => parseHistoryRecord({ id: 'x', createdAt: 1, rawText: 'r', title: 't', result: {} }));
  assert.doesNotThrow(() => parseHistoryRecord(record('a', 1, 'A')));
});

test('feature config validates fields, supports partial overrides, and inherits defaults', () => {
  assert.deepEqual(parseFeatureConfig({}, DEFAULT_FEATURE_CONFIG), { ...DEFAULT_FEATURE_CONFIG });
  assert.deepEqual(parseFeatureConfig({ maxQuestions: 0, requireClarity: true }), {
    ...DEFAULT_FEATURE_CONFIG,
    maxQuestions: 0,
    requireClarity: true,
  });
  for (const bad of [-1, 1.5, MAX_QUESTIONS_LIMIT + 1, '3', null]) {
    assert.throws(() => parseFeatureConfig({ maxQuestions: bad }), RangeError);
  }
  assert.throws(() => parseFeatureConfig({ askOnFirstPass: 1 }), TypeError);
  assert.throws(() => parseFeatureConfig({ requireClarity: 'false' }), TypeError);
  for (const bad of ['always', '', null, 1]) {
    assert.throws(() => parseFeatureConfig({ questionMode: bad }), RangeError);
  }
  for (const bad of [0, 10, 1.5, '3']) {
    assert.throws(() => parseFeatureConfig({ maxQuestionsPerRound: bad }), RangeError);
  }
  for (const bad of [-1, 10, 1.5, '2']) {
    assert.throws(() => parseFeatureConfig({ maxRounds: bad }), RangeError);
  }
  assert.deepEqual(parseFeatureConfig({ questionMode: 'max', maxQuestionsPerRound: 2, maxRounds: 4 }), {
    ...DEFAULT_FEATURE_CONFIG,
    questionMode: 'max',
    maxQuestionsPerRound: 2,
    maxRounds: 4,
  });
  assert.deepEqual(mergeFeatureConfig(
    { askOnFirstPass: false, maxQuestions: 1, requireClarity: false },
    { requireClarity: true, maxQuestions: 5 },
  ), { ...DEFAULT_FEATURE_CONFIG, askOnFirstPass: false, maxQuestions: 5, requireClarity: true });
  const parsed = parseGlobalState({
    featureDefaults: { askOnFirstPass: false, maxQuestions: 4, requireClarity: true },
    sessionFeatures: { ' s1 ': { maxQuestions: 1, requireClarity: false } },
  });
  assert.equal(parsed.featureDefaults.askOnFirstPass, false);
  assert.deepEqual(parsed.sessionFeatures.s1, { ...DEFAULT_FEATURE_CONFIG, maxQuestions: 1, requireClarity: false });
});

test('CoachStore persists feature defaults, session overrides, inheritance and preserves preferred model', async () => {
  const domain = new FakeDomain();
  const store = new CoachStore(domain);
  await store.setPreferredModel({ provider: 'p1', model: 'm1' });
  const globalConfig = { ...DEFAULT_FEATURE_CONFIG, askOnFirstPass: false, maxQuestions: 5, requireClarity: true };
  await store.setGlobalFeatureConfig({ askOnFirstPass: false, maxQuestions: 5, requireClarity: true });
  assert.equal(store.getPreferredModel().model, 'm1');
  assert.deepEqual(store.getFeatureConfig('s1'), {
    global: globalConfig,
    session: null,
    effective: globalConfig,
  });

  const sessionConfig = { ...DEFAULT_FEATURE_CONFIG, askOnFirstPass: true, maxQuestions: 1, requireClarity: false, questionMode: 'max' };
  await store.setSessionFeatureConfig('s1', { askOnFirstPass: true, maxQuestions: 1, requireClarity: false, questionMode: 'max' });
  assert.deepEqual(store.getFeatureConfig('s1').effective, {
    ...sessionConfig,
  });
  assert.deepEqual(store.getFeatureConfig('s2').effective, globalConfig);

  await store.setPreferredModel(null);
  assert.equal(store.getPreferredModel(), null);
  assert.equal(store.getFeatureConfig('s1').effective.maxQuestions, 1);
  assert.equal(await store.resetSessionFeatureConfig('s1'), true);
  assert.equal(store.getFeatureConfig('s1').session, null);
  assert.equal(store.getFeatureConfig('s1').effective.requireClarity, true);
  assert.equal(await store.resetSessionFeatureConfig('s1'), false);
  await store.setSessionFeatureConfig('s1', { questionMode: 'off', maxQuestionsPerRound: 1, maxRounds: 0 });
  assert.equal(store.getFeatureConfig('s1').effective.questionMode, 'off');
  assert.equal(store.getFeatureConfig('s1').effective.maxQuestionsPerRound, 1);
  assert.equal(store.getFeatureConfig('s1').effective.maxRounds, 0);
  await assert.rejects(() => store.setSessionFeatureConfig('s1', { questionMode: 'invalid' }), RangeError);
  await assert.rejects(() => store.setSessionFeatureConfig('', { maxQuestions: 1 }), TypeError);
  await assert.rejects(() => store.setGlobalFeatureConfig({ maxQuestions: 99 }), RangeError);
});

test('buildHistoryRecord keeps the result and selected route metadata', () => {
  const result = {
    title: '测试标题',
    prompt: '提示词',
    restatement: '',
    goal: '',
    understood: [],
    assumptions: [],
    questions: [],
    plan: [],
    acceptance: [],
    model: 'm2',
  };
  const built = buildHistoryRecord({
    id: 'id-1',
    createdAt: 123,
    rawText: '原始需求',
    clarifications: [{ question: '问', answer: '答' }],
    result,
    provider: 'p2',
    model: 'm2',
  });
  assert.equal(built.title, '测试标题');
  assert.equal(built.provider, 'p2');
  assert.equal(built.model, 'm2');
  assert.equal(built.clarifications.length, 1);
  assert.equal(built.result.prompt, '提示词');
  assert.equal(built.version, 2);
  assert.deepEqual(built.rounds, []);
});

test('history rounds validate and same draft upsert keeps one record sorted by update time', async () => {
  const round = {
    round: 1,
    questions: [{ question: 'Q1', why: 'W1', options: ['A', 'B'] }],
    answers: [{ question: 'Q1', answer: 'A' }],
    skippedQuestions: [],
    resolution: 'answered',
  };
  assert.deepEqual(parseHistoryRound(round), round);
  assert.throws(() => parseHistoryRound({ ...round, resolution: 'unknown' }), TypeError);
  assert.throws(() => parseHistoryRound({ ...round, questions: [] }), TypeError);
  assert.throws(() => parseHistoryRound({ ...round, answers: [{ question: 'Q1' }] }), TypeError);
  assert.throws(() => parseHistoryRecord({ ...record('bad', 1, '坏记录'), rounds: [{ ...round, resolution: 'unknown' }] }), TypeError);

  const store = new CoachStore(new FakeDomain());
  const first = buildHistoryRecord({
    id: 'draft-1', createdAt: 100, updatedAt: 100, rawText: '同一需求', clarifications: [],
    result: { title: '初稿', prompt: '第一轮提示词', questions: [round.questions[0]], model: 'm1' },
    provider: 'p1', model: 'm1', rounds: [{ ...round, resolution: 'open', answers: [] }],
  });
  const other = buildHistoryRecord({
    id: 'draft-2', createdAt: 200, updatedAt: 200, rawText: '另一需求', clarifications: [],
    result: { title: '另一条', prompt: '另一条提示词', questions: [], model: 'm1' },
    provider: 'p1', model: 'm1',
  });
  await store.addHistory(other);
  await store.addHistory(first);
  const second = buildHistoryRecord({
    id: 'draft-1', createdAt: 100, updatedAt: 300, rawText: '同一需求', clarifications: round.answers,
    result: { title: '终稿', prompt: '最终采用提示词', questions: [], model: 'm1' },
    provider: 'p1', model: 'm1', rounds: [round],
  });
  await store.addHistory(second);
  assert.equal(store.listHistory().length, 2);
  assert.equal(store.listHistory()[0].id, 'draft-1');
  assert.equal(store.getHistory('draft-1').result.prompt, '最终采用提示词');
  assert.equal(store.getHistory('draft-1').createdAt, 100);
  assert.equal(store.getHistory('draft-1').rounds.length, 1);
  assert.equal(JSON.stringify(store.getHistory('draft-1')).includes('第一轮提示词'), false);
});

test('legacy duplicate history merges question trail into newest record and drops old prompt', async () => {
  const domain = new FakeDomain();
  const store = new CoachStore(domain);
  const first = record('legacy-1', 1000, '评估两个 skill');
  first.result.questions = [{ question: '这两个 skill 怎么提供？', why: '确认输入', options: ['仓库路径', '文件内容'] }];
  const second = record('legacy-2', 1000 + 3 * 60 * 1000, '评估两个 skill');
  second.result.prompt = '最终采用提示词';
  second.clarifications = [{ question: '这两个 skill 怎么提供？', answer: '仓库路径' }];
  const separate = record('legacy-3', 1000 + 5 * 60 * 60 * 1000, '评估两个 skill');
  separate.result.prompt = '相隔数小时的独立结果';
  await domain.tableInstance.put(first.id, first);
  await domain.tableInstance.put(second.id, second);
  await domain.tableInstance.put(separate.id, separate);

  const removed = await store.migrateLegacyHistory();
  assert.equal(removed, 1);
  const items = store.listHistory();
  assert.equal(items.length, 2);
  const merged = items.find((item) => item.id === 'legacy-2');
  assert.equal(merged.version, 2);
  assert.equal(merged.result.prompt, '最终采用提示词');
  assert.equal(merged.createdAt, second.createdAt);
  assert.equal(merged.rounds.length, 1);
  assert.equal(merged.rounds[0].resolution, 'answered');
  assert.equal(merged.rounds[0].questions[0].question, '这两个 skill 怎么提供？');
  assert.deepEqual(merged.rounds[0].answers, [{ question: '这两个 skill 怎么提供？', answer: '仓库路径' }]);
  assert.equal(JSON.stringify(merged).includes('提示词-legacy-1'), false);
  assert.equal(items.find((item) => item.id === 'legacy-3').result.prompt, '相隔数小时的独立结果');
  assert.equal(await store.migrateLegacyHistory(), 0);
});

test('CoachStore persists preferred model and returns null when cleared', async () => {
  const store = new CoachStore(new FakeDomain());
  assert.equal(store.getPreferredModel(), null);
  await store.setPreferredModel({ provider: 'p2', model: 'm2' });
  assert.deepEqual(store.getPreferredModel(), { provider: 'p2', model: 'm2' });
  await store.setPreferredModel(null);
  assert.equal(store.getPreferredModel(), null);
  await assert.rejects(() => store.setPreferredModel({ provider: '', model: 'm' }), TypeError);
});

test('CoachStore lists newest first, deletes, clears and prunes to its limit', async () => {
  const store = new CoachStore(new FakeDomain(), { maxItems: 2 });
  await store.addHistory(record('a', 100, 'A'));
  await store.addHistory(record('b', 300, 'B'));
  await store.addHistory(record('c', 200, 'C'));
  assert.deepEqual(store.listHistory().map((item) => item.id), ['b', 'c']);
  assert.equal(store.listHistory().length, 2);
  assert.equal(await store.deleteHistory('missing'), false);
  assert.equal(await store.deleteHistory('c'), true);
  assert.deepEqual(store.listHistory().map((item) => item.id), ['b']);
  assert.equal(await store.clearHistory(), 1);
  assert.deepEqual(store.listHistory(), []);
  assert.equal(await store.clearHistory(), 0);
});

test('pending clarifications are validated, per-session, clearable and capped', async () => {
  const domain = new FakeDomain();
  const store = new CoachStore(domain);
  const base = {
    updatedAt: 1,
    rawText: '客户反馈周报',
    answers: [{ question: 'Q1', answer: 'A1' }],
    skippedQuestions: ['Q2'],
    askedCount: 2,
    roundsUsed: 1,
    provider: 'p1',
    model: 'm1',
    result: { ready: false, prompt: '', questions: [{ question: 'Q2', why: '原因', options: ['A', 'B'] }] },
  };
  assert.equal(store.getPending('s1'), null);
  const saved = await store.savePending('s1', base);
  assert.equal(saved.id, 's1');
  assert.equal(saved.sessionId, 's1');
  assert.deepEqual(store.getPending('s1'), saved);
  assert.equal(store.getPending('s2'), null);
  assert.throws(() => parsePendingRecord({ ...saved, result: { questions: [] } }), TypeError);
  assert.throws(() => parsePendingRecord({ ...saved, askedCount: -1 }), TypeError);
  await assert.rejects(() => store.savePending('s1', { ...base, result: { questions: [] } }), TypeError);
  assert.equal(await store.clearPending('s1'), true);
  assert.equal(store.getPending('s1'), null);
  assert.equal(await store.clearPending('s1'), false);

  for (let index = 0; index <= 20; index += 1) {
    await store.savePending(`s${index}`, { ...base, updatedAt: index + 1 });
  }
  assert.equal(domain.pendingInstance.size, 20);
  assert.equal(store.getPending('s0'), null);
  assert.ok(store.getPending('s20'));
  const unnamed = await store.savePending('', { ...base, updatedAt: 100 });
  assert.equal(unnamed.id, '__default__');
  assert.equal(store.getPending('').id, '__default__');
});
