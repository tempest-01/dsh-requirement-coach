import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CoachStore,
  DOMAIN_SPEC,
  buildHistoryRecord,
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
  assert.deepEqual(parseGlobalState({ preferredModel: null }), { preferredModel: null });
  assert.deepEqual(parseGlobalState({ preferredModel: { provider: ' p ', model: ' m ' } }), { preferredModel: { provider: 'p', model: 'm' } });
  assert.throws(() => parseGlobalState(null));
  assert.throws(() => parseGlobalState({ preferredModel: { provider: '', model: 'm' } }));
  assert.equal(DOMAIN_SPEC.global.schema.safeParse(null).success, false);
  assert.equal(DOMAIN_SPEC.name, 'requirement_coach');
  assert.equal(Object.keys(DOMAIN_SPEC.tables).join(','), 'history');
  assert.throws(() => parseHistoryRecord({ id: 'x', createdAt: 1, rawText: 'r', title: 't', result: {} }));
  assert.doesNotThrow(() => parseHistoryRecord(record('a', 1, 'A')));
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
