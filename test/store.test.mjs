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
    featureDefaults: { askOnFirstPass: true, maxQuestions: 3, requireClarity: false },
    sessionFeatures: {},
  });
  assert.deepEqual(parseGlobalState({ preferredModel: { provider: ' p ', model: ' m ' } }).preferredModel, { provider: 'p', model: 'm' });
  assert.throws(() => parseGlobalState(null));
  assert.throws(() => parseGlobalState({ preferredModel: { provider: '', model: 'm' } }));
  assert.throws(() => parseGlobalState({ sessionFeatures: [] }));
  assert.throws(() => parseGlobalState({ featureDefaults: { maxQuestions: MAX_QUESTIONS_LIMIT + 1 } }));
  assert.throws(() => parseGlobalState({ sessionFeatures: { s1: { askOnFirstPass: 'yes' } } }));
  assert.equal(DOMAIN_SPEC.global.schema.safeParse(null).success, false);
  assert.equal(DOMAIN_SPEC.name, 'requirement_coach');
  assert.equal(Object.keys(DOMAIN_SPEC.tables).join(','), 'history');
  assert.throws(() => parseHistoryRecord({ id: 'x', createdAt: 1, rawText: 'r', title: 't', result: {} }));
  assert.doesNotThrow(() => parseHistoryRecord(record('a', 1, 'A')));
});

test('feature config validates fields, supports partial overrides, and inherits defaults', () => {
  assert.deepEqual(parseFeatureConfig({}, DEFAULT_FEATURE_CONFIG), { ...DEFAULT_FEATURE_CONFIG });
  assert.deepEqual(parseFeatureConfig({ maxQuestions: 0, requireClarity: true }), {
    askOnFirstPass: true,
    maxQuestions: 0,
    requireClarity: true,
  });
  for (const bad of [-1, 1.5, MAX_QUESTIONS_LIMIT + 1, '3', null]) {
    assert.throws(() => parseFeatureConfig({ maxQuestions: bad }), RangeError);
  }
  assert.throws(() => parseFeatureConfig({ askOnFirstPass: 1 }), TypeError);
  assert.throws(() => parseFeatureConfig({ requireClarity: 'false' }), TypeError);
  assert.deepEqual(mergeFeatureConfig(
    { askOnFirstPass: false, maxQuestions: 1, requireClarity: false },
    { requireClarity: true, maxQuestions: 5 },
  ), { askOnFirstPass: false, maxQuestions: 5, requireClarity: true });
  const parsed = parseGlobalState({
    featureDefaults: { askOnFirstPass: false, maxQuestions: 4, requireClarity: true },
    sessionFeatures: { ' s1 ': { maxQuestions: 1, requireClarity: false } },
  });
  assert.equal(parsed.featureDefaults.askOnFirstPass, false);
  assert.deepEqual(parsed.sessionFeatures.s1, { askOnFirstPass: true, maxQuestions: 1, requireClarity: false });
});

test('CoachStore persists feature defaults, session overrides, inheritance and preserves preferred model', async () => {
  const domain = new FakeDomain();
  const store = new CoachStore(domain);
  await store.setPreferredModel({ provider: 'p1', model: 'm1' });
  await store.setGlobalFeatureConfig({ askOnFirstPass: false, maxQuestions: 5, requireClarity: true });
  assert.equal(store.getPreferredModel().model, 'm1');
  assert.deepEqual(store.getFeatureConfig('s1'), {
    global: { askOnFirstPass: false, maxQuestions: 5, requireClarity: true },
    session: null,
    effective: { askOnFirstPass: false, maxQuestions: 5, requireClarity: true },
  });

  await store.setSessionFeatureConfig('s1', { askOnFirstPass: true, maxQuestions: 1, requireClarity: false });
  assert.deepEqual(store.getFeatureConfig('s1').effective, {
    askOnFirstPass: true,
    maxQuestions: 1,
    requireClarity: false,
  });
  assert.deepEqual(store.getFeatureConfig('s2').effective, {
    askOnFirstPass: false,
    maxQuestions: 5,
    requireClarity: true,
  });

  await store.setPreferredModel(null);
  assert.equal(store.getPreferredModel(), null);
  assert.equal(store.getFeatureConfig('s1').effective.maxQuestions, 1);
  assert.equal(await store.resetSessionFeatureConfig('s1'), true);
  assert.equal(store.getFeatureConfig('s1').session, null);
  assert.equal(store.getFeatureConfig('s1').effective.requireClarity, true);
  assert.equal(await store.resetSessionFeatureConfig('s1'), false);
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
