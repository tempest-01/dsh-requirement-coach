import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { apply } from '../index.js';
import { API_PATH } from '../logic.js';
import { CoachStore, DOMAIN_SPEC, HISTORY_TABLE, PENDING_TABLE } from '../store.js';

const HOST = '127.0.0.1:1977';
const ORIGIN = 'http://127.0.0.1:1977';
const BASE = '/api/dsh-requirement-coach';
const CATALOG = {
  default: { provider: 'p1', model: 'm1' },
  routableProviders: ['p1', 'p2'],
  groups: [
    { id: 'p1', name: 'Provider One', models: [{ id: 'm1', name: 'Model One' }, { id: 'm2', name: 'Model Two' }] },
    { id: 'p2', name: 'Provider Two', models: [{ id: 'm3', name: 'Model Three' }] },
  ],
  failures: [],
};
const DEFAULT_CFG = {
  askOnFirstPass: true,
  questionMode: 'smart',
  maxQuestions: 3,
  maxQuestionsPerRound: 3,
  maxRounds: 2,
  requireClarity: false,
};

class MockRequest extends Readable {
  constructor(payload, options = {}) {
    super();
    this.method = options.method ?? 'GET';
    this.url = options.url ?? '/';
    this.headers = {
      host: HOST,
      origin: ORIGIN,
      'content-type': 'application/json; charset=utf-8',
      ...(options.headers ?? {}),
    };
    this.payload = payload === undefined ? undefined : Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload));
  }
  _read() {
    if (this.payload !== undefined) {
      this.push(this.payload);
      this.payload = undefined;
    }
    this.push(null);
  }
}

class MockResponse extends EventEmitter {
  constructor() {
    super();
    this.statusCode = 0;
    this.headers = {};
    this.writableEnded = false;
    this.headersSent = false;
    this.destroyed = false;
    this.rawBody = '';
  }
  setHeader(name, value) {
    this.headers[name.toLowerCase()] = value;
  }
  end(data) {
    this.headersSent = true;
    this.writableEnded = true;
    this.rawBody = data ?? '';
  }
}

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
    for (const key of keys) if (this.map.delete(key)) count += 1;
    return count;
  }
}

function makeDomain() {
  const table = new FakeTable();
  const pending = new FakeTable();
  let globalValue = { ...DOMAIN_SPEC.global.initial };
  return {
    table(name) {
      if (name === PENDING_TABLE) return pending;
      if (name !== HISTORY_TABLE) throw new Error('unexpected table');
      return table;
    },
    global: {
      get: () => globalValue,
      set: async (value) => { globalValue = value; },
    },
  };
}

function mount(options = {}) {
  const routes = new Map();
  const calls = { llm: [], resolve: [] };
  const domain = options.noStorage ? null : (options.domain || makeDomain());
  const selection = 'sessionSelection' in options
    ? options.sessionSelection
    : { provider: 'p1', model: 'm1' };
  const ctx = {
    webServer: {
      register(route) {
        routes.set(route.path, route);
        return () => routes.delete(route.path);
      },
    },
    storageDomain: domain ? {
      open: async (spec) => {
        assert.equal(spec.name, DOMAIN_SPEC.name);
        return domain;
      },
    } : undefined,
    modelController: options.noCatalog ? undefined : { catalog: async () => CATALOG },
    llm: {
      async resolveModelInfo(provider, model) {
        calls.resolve.push([provider, model]);
        if (options.invalidModels && options.invalidModels.includes(`${provider}/${model}`)) throw new Error('not found');
        return { provider, model };
      },
      stream(request) {
        calls.llm.push(request);
        if (options.stream) return options.stream(request);
        return (async function* () {
          const result = {
            title: `结果-${request.model}`,
            restatement: '这是复述。',
            goal: '这是目标。',
            understood: ['要点'],
            assumptions: [],
            questions: [],
            prompt: `提示词来自 ${request.provider}/${request.model}`,
            plan: [{ title: '步骤', detail: '细节' }],
            acceptance: ['可验收'],
          };
          yield { type: 'text-delta', index: 0, text: JSON.stringify(result) };
          yield { type: 'finish', reason: { kind: 'stop' } };
        })();
      },
    },
    agents: {
      get(id) {
        if (options.noAgent) return undefined;
        return { id, model: { current: () => selection } };
      },
    },
    get(serviceName) {
      if (serviceName === 'agentDefaultModel') return { currentSelection: () => selection };
      if (serviceName === 'storageDomain') return ctx.storageDomain;
      if (serviceName === 'modelController') return ctx.modelController;
      return undefined;
    },
    effect(callback) {
      callback();
      return () => {};
    },
  };
  apply(ctx);
  return { routes, calls, domain };
}

async function invoke(mounted, path, payload, options = {}) {
  const route = mounted.routes.get(`${BASE}${path.split('?')[0]}`);
  assert.ok(route, `route ${path} should be registered`);
  const req = new MockRequest(payload, { ...options, url: path });
  const res = new MockResponse();
  await route.handler(req, res);
  let body = null;
  try {
    body = res.rawBody ? JSON.parse(res.rawBody) : null;
  } catch {
    body = res.rawBody;
  }
  return { status: res.statusCode, headers: res.headers, body };
}

test('models endpoint returns catalog, preference and effective session model', async () => {
  const mounted = mount();
  const response = await invoke(mounted, '/models?sessionId=s1');
  assert.equal(response.status, 200);
  assert.equal(response.body.default.model, 'm1');
  assert.equal(response.body.groups.length, 2);
  assert.equal(response.body.groups[0].models.length, 2);
  assert.equal(response.body.preferredModel, null);
  assert.deepEqual(response.body.sessionSelection, { provider: 'p1', model: 'm1' });
});

test('preferences persist a valid model and reject an unavailable one', async () => {
  const mounted = mount();
  const saved = await invoke(mounted, '/preferences', { preferredModel: { provider: 'p2', model: 'm3' } }, { method: 'PUT' });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.preferredModel, { provider: 'p2', model: 'm3' });
  const models = await invoke(mounted, '/models?sessionId=s1');
  assert.deepEqual(models.body.preferredModel, { provider: 'p2', model: 'm3' });
  const cleared = await invoke(mounted, '/preferences', { preferredModel: null }, { method: 'PUT' });
  assert.equal(cleared.body.preferredModel, null);

  const invalidMount = mount({ invalidModels: ['p2/m3'] });
  const invalid = await invoke(invalidMount, '/preferences', { preferredModel: { provider: 'p2', model: 'm3' } }, { method: 'PUT' });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, 'invalid_model');
  const wrongMethod = await invoke(mounted, '/preferences', { preferredModel: null }, { method: 'POST' });
  assert.equal(wrongMethod.status, 405);
});

test('explicit model selection drives generation and is saved with the history item', async () => {
  const mounted = mount();
  const response = await invoke(mounted, '/refine', {
    rawText: '给我一份发布清单',
    sessionId: 's1',
    selection: { provider: 'p2', model: 'm3' },
  }, { method: 'POST' });
  assert.equal(response.status, 200);
  assert.equal(response.body.result.model, 'm3');
  assert.equal(response.body.meta.provider, 'p2');
  assert.equal(response.body.meta.source, 'selected');
  assert.equal(mounted.calls.llm.length, 1);
  assert.equal(mounted.calls.llm[0].provider, 'p2');
  assert.equal(mounted.calls.llm[0].model, 'm3');
  assert.equal(typeof response.body.historyId, 'string');

  const history = await invoke(mounted, '/history');
  assert.equal(history.status, 200);
  assert.equal(history.body.total, 1);
  assert.equal(history.body.items[0].id, response.body.historyId);
  assert.equal(history.body.items[0].provider, 'p2');
  assert.equal(history.body.items[0].model, 'm3');
  assert.equal(history.body.items[0].rawText, '给我一份发布清单');
  assert.match(history.body.items[0].result.prompt, /p2\/m3/);
});

test('saved preferred model overrides the session model until cleared', async () => {
  const mounted = mount();
  await invoke(mounted, '/preferences', { preferredModel: { provider: 'p2', model: 'm3' } }, { method: 'PUT' });
  const first = await invoke(mounted, '/refine', { rawText: '第一次' }, { method: 'POST' });
  assert.equal(first.body.meta.source, 'preferred');
  assert.equal(first.body.meta.provider, 'p2');
  assert.equal(mounted.calls.llm[0].model, 'm3');

  await invoke(mounted, '/preferences', { preferredModel: null }, { method: 'PUT' });
  const second = await invoke(mounted, '/refine', { rawText: '第二次' }, { method: 'POST' });
  assert.equal(second.body.meta.source, 'session');
  assert.equal(second.body.meta.provider, 'p1');
  assert.equal(second.body.meta.model, 'm1');
  assert.equal(mounted.calls.llm[1].model, 'm1');
});

test('unavailable explicit selection is rejected without calling the model', async () => {
  const mounted = mount({ invalidModels: ['p2/m3'] });
  const response = await invoke(mounted, '/refine', {
    rawText: '测试',
    selection: { provider: 'p2', model: 'm3' },
  }, { method: 'POST' });
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'invalid_model');
  assert.equal(mounted.calls.llm.length, 0);
});

test('history supports individual deletion and clearing all', async () => {
  const mounted = mount();
  const a = await invoke(mounted, '/refine', { rawText: '需求 A' }, { method: 'POST' });
  const b = await invoke(mounted, '/refine', { rawText: '需求 B' }, { method: 'POST' });
  assert.equal((await invoke(mounted, '/history')).body.total, 2);

  const removed = await invoke(mounted, '/history/delete', { id: a.body.historyId }, { method: 'POST' });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.deleted, true);
  const afterDelete = await invoke(mounted, '/history');
  assert.deepEqual(afterDelete.body.items.map((item) => item.id), [b.body.historyId]);

  const missing = await invoke(mounted, '/history/delete', { id: 'not-there' }, { method: 'POST' });
  assert.equal(missing.body.deleted, false);
  const emptyId = await invoke(mounted, '/history/delete', { id: ' ' }, { method: 'POST' });
  assert.equal(emptyId.status, 400);
  assert.equal(emptyId.body.error.code, 'invalid_id');

  const cleared = await invoke(mounted, '/history/clear', {}, { method: 'POST' });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.deleted, 1);
  assert.equal((await invoke(mounted, '/history')).body.total, 0);
});

test('history routes enforce auth and methods; missing storage degrades gracefully', async () => {
  const mounted = mount();
  const forbidden = await invoke(mounted, '/history', undefined, { headers: { origin: 'https://evil.example' } });
  assert.equal(forbidden.status, 403);
  const wrongMethod = await invoke(mounted, '/history', {}, { method: 'POST' });
  assert.equal(wrongMethod.status, 405);
  const wrongDeleteMethod = await invoke(mounted, '/history/delete', undefined, { method: 'GET' });
  assert.equal(wrongDeleteMethod.status, 405);

  const noStorage = mount({ noStorage: true });
  const history = await invoke(noStorage, '/history');
  assert.equal(history.status, 503);
  assert.equal(history.body.error.code, 'storage_unavailable');
  const generated = await invoke(noStorage, '/refine', { rawText: '无存储时仍要生成' }, { method: 'POST' });
  assert.equal(generated.status, 200);
  assert.equal(generated.body.historyId, null);
  assert.match(generated.body.saveWarning, /历史/);
});

test('CoachStore facade reads data persisted through the opened domain', async () => {
  const mounted = mount();
  await invoke(mounted, '/refine', { rawText: '持久化检查' }, { method: 'POST' });
  const store = new CoachStore(mounted.domain);
  const items = store.listHistory();
  assert.equal(items.length, 1);
  assert.equal(items[0].rawText, '持久化检查');
});

function promptOf(request) {
  return request.messages[0].content[0].text;
}

function repliesStream(replies) {
  return async function* (request) {
    const reply = replies.shift();
    yield { type: 'text-delta', index: 0, text: JSON.stringify(reply) };
    yield { type: 'finish', reason: { kind: 'stop' } };
  };
}

test('config endpoint reads/writes global defaults and per-session overrides and validates values', async () => {
  const mounted = mount();
  let response = await invoke(mounted, '/config?sessionId=s1');
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.global, DEFAULT_CFG);
  assert.equal(response.body.session, null);
  assert.deepEqual(response.body.effective, response.body.global);

  const globalValues = { ...DEFAULT_CFG, askOnFirstPass: false, maxQuestions: 5, maxQuestionsPerRound: 2, maxRounds: 4, requireClarity: true };
  response = await invoke(mounted, '/config', { scope: 'global', sessionId: 's1', values: globalValues }, { method: 'PUT' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.global, globalValues);
  assert.equal(response.body.session, null);
  assert.deepEqual(response.body.effective, globalValues);

  const sessionValues = { ...DEFAULT_CFG, askOnFirstPass: true, questionMode: 'max', maxQuestions: 1, requireClarity: false };
  response = await invoke(mounted, '/config', { scope: 'session', sessionId: 's1', values: sessionValues }, { method: 'PUT' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.global, globalValues);
  assert.deepEqual(response.body.session, sessionValues);
  assert.deepEqual(response.body.effective, sessionValues);

  const other = await invoke(mounted, '/config?sessionId=s2');
  assert.deepEqual(other.body.effective, globalValues);
  assert.equal(other.body.session, null);

  const inherited = await invoke(mounted, '/config', { scope: 'session', sessionId: 's1', inherit: true }, { method: 'PUT' });
  assert.equal(inherited.status, 200);
  assert.equal(inherited.body.session, null);
  assert.deepEqual(inherited.body.effective, globalValues);

  for (const values of [
    { maxQuestions: 10 }, { maxQuestions: -1 }, { maxQuestions: 1.5 }, { askOnFirstPass: 'yes' }, { requireClarity: 1 },
    { questionMode: 'always' }, { maxQuestionsPerRound: 0 }, { maxQuestionsPerRound: 10 }, { maxRounds: -1 }, { maxRounds: 10 },
  ]) {
    const invalid = await invoke(mounted, '/config', { scope: 'global', values }, { method: 'PUT' });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, 'invalid_config');
  }
  const missingSession = await invoke(mounted, '/config', { scope: 'session', values: globalValues }, { method: 'PUT' });
  assert.equal(missingSession.status, 400);
  assert.equal(missingSession.body.error.code, 'invalid_session');
  const badScope = await invoke(mounted, '/config', { scope: 'team', values: globalValues }, { method: 'PUT' });
  assert.equal(badScope.status, 400);
  assert.equal(badScope.body.error.code, 'invalid_scope');
  const wrongMethod = await invoke(mounted, '/config', {}, { method: 'POST' });
  assert.equal(wrongMethod.status, 405);
  const forbidden = await invoke(mounted, '/config', undefined, { headers: { origin: 'https://evil.example' } });
  assert.equal(forbidden.status, 403);
});

test('clarity gate returns options-only questions, withholds history, then generates after answers', async () => {
  const replies = [
    {
      title: '必须先澄清',
      restatement: '用户想自动发送周报。',
      assumptions: ['可能使用在线表格'],
      questions: [
        { question: '数据来自哪里？', why: '决定采集方式', options: ['表格', '聊天记录', '两者都有', '其他', '第五个会被裁掉'] },
        { question: '由谁确认发送？', why: '决定是否需要审批', options: ['完全自动', '人工确认'] },
      ],
      prompt: '模型违反门控多给的提示词应被扣留',
      plan: [{ title: '不应出现', detail: '不应出现' }],
      acceptance: ['不应出现'],
    },
    {
      title: '已理解',
      restatement: '从表格读取并人工确认后发送周报。',
      questions: [],
      prompt: '最终结构化提示词',
      plan: [{ title: '读取表格', detail: '产出周报草稿' }],
      acceptance: ['草稿可人工确认'],
    },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  const configured = await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, maxQuestions: 2, requireClarity: true },
  }, { method: 'PUT' });
  assert.equal(configured.status, 200);

  const first = await invoke(mounted, '/refine', { rawText: '每周自动发周报', sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(first.body.result.ready, false);
  assert.equal(first.body.result.prompt, '');
  assert.deepEqual(first.body.result.plan, []);
  assert.deepEqual(first.body.result.acceptance, []);
  assert.equal(first.body.result.questions.length, 2);
  assert.equal(first.body.result.questions[0].options.length, 4);
  assert.equal(first.body.result.askedCount, 2);
  assert.equal(first.body.result.maxQuestions, 2);
  assert.equal(first.body.result.remainingQuestions, 0);
  assert.equal(first.body.historyId, null);
  assert.equal(first.body.pendingSaved, true);
  assert.equal((await invoke(mounted, '/history')).body.total, 0);
  const pending = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(pending.status, 200);
  assert.ok(pending.body.pending);
  assert.equal(pending.body.pending.rawText, '每周自动发周报');
  assert.equal(pending.body.pending.result.ready, false);
  assert.equal(pending.body.pending.result.questions.length, 2);
  assert.equal(pending.body.pending.askedCount, 2);
  assert.equal(pending.body.pending.roundsUsed, 1);
  const firstPrompt = promptOf(mounted.calls.llm[0]);
  assert.match(firstPrompt, /本轮最多可提出 2 个问题/);
  assert.match(firstPrompt, /理解确认前不生成提示词/);
  assert.match(firstPrompt, /options 候选选项/);

  const second = await invoke(mounted, '/refine', {
    rawText: '每周自动发周报',
    sessionId: 's1',
    askedSoFar: first.body.result.askedCount,
    answers: [
      { question: '数据来自哪里？', answer: '表格' },
      { question: '由谁确认发送？', answer: '人工确认' },
    ],
  }, { method: 'POST' });
  assert.equal(second.status, 200);
  assert.equal(second.body.result.ready, false);
  assert.equal(second.body.result.stage, 'confirming');
  assert.equal(second.body.result.prompt, '');
  assert.deepEqual(second.body.result.plan, []);
  assert.deepEqual(second.body.result.acceptance, []);
  assert.equal(second.body.result.askedCount, 2);
  assert.equal(second.body.result.remainingQuestions, 0);
  assert.equal(second.body.historyId, null);
  assert.equal(second.body.pendingSaved, true);
  assert.equal((await invoke(mounted, '/history')).body.total, 0);
  const secondPrompt = promptOf(mounted.calls.llm[1]);
  assert.match(secondPrompt, /本轮允许提问 0 个，questions 必须为空数组/);
  assert.match(secondPrompt, /答：人工确认/);
  const pendingBeforeConfirm = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(pendingBeforeConfirm.body.pending.stage, 'confirming');
  assert.ok(pendingBeforeConfirm.body.pending.candidate.prompt.includes('最终结构化提示词'));

  const confirmed = await invoke(mounted, '/refine', {
    rawText: '每周自动发周报',
    sessionId: 's1',
    draftId: second.body.draftId,
    confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.confirmed, true);
  assert.equal(confirmed.body.result.ready, true);
  assert.equal(confirmed.body.result.stage, 'ready');
  assert.equal(confirmed.body.result.promptCore, '最终结构化提示词');
  assert.match(confirmed.body.result.prompt, /^最终结构化提示词/);
  assert.match(confirmed.body.result.prompt, /## 执行步骤/);
  assert.match(confirmed.body.result.prompt, /1\. 读取表格：产出周报草稿/);
  assert.match(confirmed.body.result.prompt, /## 验收标准/);
  assert.match(confirmed.body.result.prompt, /- 草稿可人工确认/);
  assert.equal(mounted.calls.llm.length, 2);
  assert.equal((await invoke(mounted, '/history')).body.total, 1);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);
});

test('first-pass question switch is enforced per session; global defaults apply elsewhere', async () => {
  const rawWithQuestion = {
    title: '直接生成',
    questions: [{ question: '模型多问的问题', why: '应被禁止', options: ['A', 'B'] }],
    prompt: '直接生成的提示词',
    plan: [{ title: '一步', detail: '完成' }],
    acceptance: ['可验收'],
  };
  const mounted = mount({ stream: repliesStream([{ ...rawWithQuestion }, { ...rawWithQuestion }, { ...rawWithQuestion }]) });
  await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, maxQuestions: 3, requireClarity: false },
  }, { method: 'PUT' });
  await invoke(mounted, '/config', {
    scope: 'session',
    sessionId: 's1',
    values: { askOnFirstPass: false, maxQuestions: 3, requireClarity: false },
  }, { method: 'PUT' });

  const s1 = await invoke(mounted, '/refine', { rawText: '简单需求', sessionId: 's1' }, { method: 'POST' });
  assert.equal(s1.status, 200);
  assert.equal(s1.body.result.ready, true);
  assert.deepEqual(s1.body.result.questions, []);
  assert.equal(s1.body.result.askedCount, 0);
  assert.match(promptOf(mounted.calls.llm[0]), /本轮允许提问 0 个/);

  const s2 = await invoke(mounted, '/refine', { rawText: '另一个会话', sessionId: 's2' }, { method: 'POST' });
  assert.equal(s2.status, 200);
  assert.equal(s2.body.result.ready, true);
  assert.equal(s2.body.result.questions.length, 1);
  assert.equal(s2.body.result.askedCount, 1);
  assert.equal(s2.body.result.remainingQuestions, 2);
  assert.match(promptOf(mounted.calls.llm[1]), /本轮最多可提出 3 个问题/);

  const globalOff = await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: false, maxQuestions: 3, requireClarity: false },
  }, { method: 'PUT' });
  assert.equal(globalOff.status, 200);
  const s2Again = await invoke(mounted, '/refine', { rawText: '全局关闭后的首轮', sessionId: 's2' }, { method: 'POST' });
  assert.deepEqual(s2Again.body.result.questions, []);
  assert.equal(s2Again.body.result.ready, true);
  assert.match(promptOf(mounted.calls.llm[2]), /本轮允许提问 0 个/);
});

test('discard-all vs finish-now, skipped questions and maxQuestions=0 obey distinct semantics', async () => {
  const replies = [
    { title: '忽略后', prompt: '忽略问题后的最终提示词', questions: [{ question: '不应保留' }], plan: [], acceptance: [] },
    { title: '按回答生成', prompt: '按当前回答生成的最终提示词', questions: [{ question: '不应保留' }], plan: [], acceptance: [] },
    { title: '零预算', prompt: '零预算直接提示词', questions: [{ question: '不应保留' }], plan: [], acceptance: [] },
    { title: '跳过单题', prompt: '跳过后的提示词', questions: [], plan: [], acceptance: [] },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, maxQuestions: 3, requireClarity: true },
  }, { method: 'PUT' });

  const discarded = await invoke(mounted, '/refine', {
    rawText: '忽略测试',
    askedSoFar: 1,
    roundsUsed: 1,
    discardAll: true,
    answers: [{ question: '旧问题', answer: '不应进入提示词的已填回答' }],
    skippedQuestions: ['旧问题'],
  }, { method: 'POST' });
  assert.equal(discarded.status, 200);
  assert.equal(discarded.body.result.ready, true);
  assert.equal(discarded.body.result.prompt, '忽略问题后的最终提示词');
  assert.deepEqual(discarded.body.result.questions, []);
  assert.equal(discarded.body.result.askedCount, 1);
  assert.equal(discarded.body.result.roundsUsed, 1);
  assert.equal(discarded.body.historyId !== null, true);
  const discardedPrompt = promptOf(mounted.calls.llm[0]);
  assert.match(discardedPrompt, /忽略全部问答，按假设生成/);
  assert.doesNotMatch(discardedPrompt, /不应进入提示词的已填回答/);
  assert.doesNotMatch(discardedPrompt, /用户已明确跳过/);
  const discardedRecord = (await invoke(mounted, '/history')).body.items[0];
  assert.deepEqual(discardedRecord.clarifications, []);

  const finished = await invoke(mounted, '/refine', {
    rawText: '按当前回答结束',
    askedSoFar: 1,
    roundsUsed: 1,
    finishNow: true,
    answers: [{ question: '是否自动发送？', answer: '人工确认后发送' }],
    skippedQuestions: ['旧问题'],
  }, { method: 'POST' });
  assert.equal(finished.status, 200);
  assert.equal(finished.body.result.ready, true);
  assert.equal(finished.body.result.prompt, '按当前回答生成的最终提示词');
  assert.deepEqual(finished.body.result.questions, []);
  assert.equal(finished.body.result.askedCount, 1);
  assert.equal(finished.body.result.roundsUsed, 1);
  const finishPrompt = promptOf(mounted.calls.llm[1]);
  assert.match(finishPrompt, /按当前回答直接生成（不再追问）/);
  assert.match(finishPrompt, /人工确认后发送/);
  assert.match(finishPrompt, /用户已明确跳过以下当前问题/);
  const finishedRecord = (await invoke(mounted, '/history')).body.items.find((item) => item.title === '按回答生成');
  assert.ok(finishedRecord);
  assert.equal(finishedRecord.clarifications.length, 1);

  await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, maxQuestions: 0, requireClarity: false },
  }, { method: 'PUT' });
  const zero = await invoke(mounted, '/refine', { rawText: '零问题上限' }, { method: 'POST' });
  assert.equal(zero.status, 200);
  assert.equal(zero.body.result.ready, true);
  assert.deepEqual(zero.body.result.questions, []);
  assert.equal(zero.body.result.askedCount, 0);
  assert.equal(zero.body.result.maxQuestions, 0);
  assert.match(promptOf(mounted.calls.llm[2]), /本轮允许提问 0 个/);

  await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, maxQuestions: 3, requireClarity: false },
  }, { method: 'PUT' });
  const skipped = await invoke(mounted, '/refine', {
    rawText: '跳过单题',
    askedSoFar: 1,
    skippedQuestions: ['是否需要审批？'],
  }, { method: 'POST' });
  assert.equal(skipped.status, 200);
  assert.equal(skipped.body.result.ready, true);
  const skippedPrompt = promptOf(mounted.calls.llm[3]);
  assert.match(skippedPrompt, /用户已明确跳过以下当前问题/);
  assert.match(skippedPrompt, /是否需要审批/);
  assert.match(skippedPrompt, /本轮最多可提出 2 个问题/);
});

test('per-round limit and max rounds cap questions and force final generation when exhausted', async () => {
  const replies = [
    { questions: [{ question: 'Q1' }, { question: 'Q2' }, { question: 'Q3' }] },
    { questions: [{ question: 'Q4' }, { question: 'Q5' }] },
    { prompt: '轮次耗尽后的最终提示词', questions: [{ question: '不应再出现' }], plan: [{ title: '步骤', detail: '细节' }], acceptance: ['可验收'] },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  await invoke(mounted, '/config', {
    scope: 'global',
    values: { questionMode: 'smart', askOnFirstPass: true, maxQuestions: 5, maxQuestionsPerRound: 2, maxRounds: 2, requireClarity: true },
  }, { method: 'PUT' });

  const first = await invoke(mounted, '/refine', { rawText: '复杂需求' }, { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(first.body.result.ready, false);
  assert.equal(first.body.result.questions.length, 2);
  assert.equal(first.body.result.askedCount, 2);
  assert.equal(first.body.result.roundsUsed, 1);
  assert.equal(first.body.result.remainingQuestions, 3);
  assert.equal(first.body.result.remainingRounds, 1);
  assert.match(promptOf(mounted.calls.llm[0]), /本轮最多可提出 2 个问题/);

  const second = await invoke(mounted, '/refine', {
    rawText: '复杂需求', askedSoFar: 2, roundsUsed: 1,
    answers: [{ question: 'Q1', answer: 'A1' }],
  }, { method: 'POST' });
  assert.equal(second.body.result.ready, false);
  assert.equal(second.body.result.questions.length, 2);
  assert.equal(second.body.result.askedCount, 4);
  assert.equal(second.body.result.roundsUsed, 2);
  assert.equal(second.body.result.remainingRounds, 0);

  const third = await invoke(mounted, '/refine', {
    rawText: '复杂需求', askedSoFar: 4, roundsUsed: 2,
    answers: [{ question: 'Q4', answer: 'A4' }],
  }, { method: 'POST' });
  assert.equal(third.status, 200);
  assert.equal(third.body.result.ready, false);
  assert.equal(third.body.result.stage, 'confirming');
  assert.equal(third.body.result.prompt, '');
  assert.deepEqual(third.body.result.questions, []);
  assert.equal(third.body.result.askedCount, 4);
  assert.equal(third.body.result.roundsUsed, 2);
  assert.equal(third.body.result.remainingQuestions, 1);
  assert.match(promptOf(mounted.calls.llm[2]), /本轮允许提问 0 个/);
  assert.equal((await invoke(mounted, '/history')).body.total, 0);
  const confirmed = await invoke(mounted, '/refine', {
    rawText: '复杂需求',
    draftId: third.body.draftId,
    confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.result.ready, true);
  assert.match(confirmed.body.result.prompt, /^轮次耗尽后的最终提示词/);
  assert.match(confirmed.body.result.prompt, /1\. 步骤：细节/);
  assert.match(confirmed.body.result.prompt, /- 可验收/);
  assert.equal(mounted.calls.llm.length, 3);
  assert.equal((await invoke(mounted, '/history')).body.total, 1);
});

test('questionMode off suppresses questions even when other budgets allow them', async () => {
  const mounted = mount({
    stream: repliesStream([{ prompt: '关闭提问后的直接提示词', questions: [{ question: '不应出现', options: ['A'] }] }]),
  });
  const configured = await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, questionMode: 'off', maxQuestions: 5, maxQuestionsPerRound: 3, maxRounds: 3, requireClarity: true },
  }, { method: 'PUT' });
  assert.equal(configured.body.global.questionMode, 'off');
  const response = await invoke(mounted, '/refine', { rawText: '关闭提问测试' }, { method: 'POST' });
  assert.equal(response.status, 200);
  assert.equal(response.body.result.ready, false);
  assert.equal(response.body.result.stage, 'confirming');
  assert.equal(response.body.result.prompt, '');
  assert.deepEqual(response.body.result.questions, []);
  assert.equal(response.body.result.askedCount, 0);
  assert.equal(response.body.result.roundsUsed, 0);
  assert.match(promptOf(mounted.calls.llm[0]), /本轮允许提问 0 个/);
  assert.equal(response.body.result.questionDecision.reason, 'mode_off');
  const confirmed = await invoke(mounted, '/refine', {
    rawText: '关闭提问测试',
    draftId: response.body.draftId,
    confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.result.ready, true);
  assert.equal(confirmed.body.result.prompt, '关闭提问后的直接提示词');
  assert.equal(mounted.calls.llm.length, 1);
});

test('force-full question mode repairs a short response and returns warning when still short', async () => {
  const repairedReplies = [
    { questions: [{ question: '只给出了第一题', why: '测试', options: ['A', 'B'] }] },
    { questions: [
      { question: '第一题', why: '原因一', options: ['A', 'B'] },
      { question: '补足的第二题', why: '原因二', options: ['C', 'D'] },
    ] },
  ];
  const repaired = mount({ stream: repliesStream(repairedReplies) });
  await invoke(repaired, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, questionMode: 'max', maxQuestions: 5, maxQuestionsPerRound: 2, maxRounds: 3, requireClarity: true },
  }, { method: 'PUT' });
  const first = await invoke(repaired, '/refine', { rawText: '强制用满修复测试' }, { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(repaired.calls.llm.length, 2);
  assert.equal(first.body.questionWarning, null);
  assert.equal(first.body.result.ready, false);
  assert.equal(first.body.result.questions.length, 2);
  assert.equal(first.body.result.askedCount, 2);
  assert.equal(first.body.result.roundsUsed, 1);
  assert.equal(first.body.result.questionMode, 'max');
  assert.match(promptOf(repaired.calls.llm[0]), /强制用满.*恰好提出 2 个问题/);
  assert.match(promptOf(repaired.calls.llm[1]), /上一轮输出需要修正/);
  assert.match(promptOf(repaired.calls.llm[1]), /还差 1 个/);

  const shortReplies = [
    { questions: [{ question: '仍然只有一题', why: '测试', options: ['A'] }] },
    { questions: [{ question: '补问后还是只有一题', why: '测试', options: ['B'] }] },
  ];
  const short = mount({ stream: repliesStream(shortReplies) });
  await invoke(short, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, questionMode: 'max', maxQuestions: 5, maxQuestionsPerRound: 3, maxRounds: 2, requireClarity: true },
  }, { method: 'PUT' });
  const second = await invoke(short, '/refine', { rawText: '补问仍不足测试' }, { method: 'POST' });
  assert.equal(second.status, 200);
  assert.equal(short.calls.llm.length, 2);
  assert.equal(second.body.result.questions.length, 1);
  assert.match(second.body.questionWarning, /要求本轮提出 3 个问题，但模型只返回了 1 个/);
  assert.match(second.body.result.questionWarning, /已按实际数量继续/);
  assert.equal(second.body.result.askedCount, 1);
  assert.equal(second.body.result.roundsUsed, 1);
});

test('pending clarification endpoint supports reading, clearing, auth and method checks', async () => {
  const replies = [
    { questions: [{ question: '唯一问题', why: '原因', options: ['A', 'B'] }] },
    { prompt: '补全后的最终提示词', questions: [], plan: [], acceptance: [] },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, questionMode: 'smart', maxQuestions: 3, maxQuestionsPerRound: 3, maxRounds: 2, requireClarity: true },
  }, { method: 'PUT' });
  const first = await invoke(mounted, '/refine', { rawText: '需要继续澄清', sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.body.result.ready, false);
  const loaded = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(loaded.body.pending.result.questions[0].question, '唯一问题');

  const forbidden = await invoke(mounted, '/pending?sessionId=s1', undefined, { headers: { origin: 'https://evil.example' } });
  assert.equal(forbidden.status, 403);
  const wrongMethod = await invoke(mounted, '/pending?sessionId=s1', undefined, { method: 'PUT' });
  assert.equal(wrongMethod.status, 405);
  const cleared = await invoke(mounted, '/pending', { sessionId: 's1' }, { method: 'POST' });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.cleared, true);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);

  const final = await invoke(mounted, '/refine', {
    rawText: '需要继续澄清', sessionId: 's2',
    answers: [{ question: '唯一问题', answer: '选 A' }],
  }, { method: 'POST' });
  assert.equal(final.body.result.ready, false);
  assert.equal(final.body.result.stage, 'confirming');
  assert.equal(final.body.result.prompt, '');
  const confirmedFinal = await invoke(mounted, '/refine', {
    rawText: '需要继续澄清',
    sessionId: 's2',
    draftId: final.body.draftId,
    confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(confirmedFinal.status, 200);
  assert.equal(confirmedFinal.body.result.ready, true);
  assert.equal(confirmedFinal.body.result.prompt, '补全后的最终提示词');
});

test('same draft across gate-off rounds updates one history record with only the final prompt and a question trail', async () => {
  const replies = [
    {
      title: '初稿',
      prompt: '第一轮候选提示词-不应保留',
      questions: [
        { question: 'Q1', why: 'W1', options: ['A', 'B'] },
        { question: 'Q2', why: 'W2', options: ['C', 'D'] },
      ],
      plan: [{ title: '旧方案', detail: '旧步骤' }],
      acceptance: ['旧验收'],
    },
    {
      title: '终稿',
      prompt: '最终采用提示词',
      questions: [],
      plan: [{ title: '新方案', detail: '新步骤' }],
      acceptance: ['新验收'],
    },
    { title: '另一需求', prompt: '新需求提示词', questions: [] },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  const first = await invoke(mounted, '/refine', { rawText: '同一需求两轮', sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(first.body.result.ready, true);
  assert.match(first.body.result.prompt, /^第一轮候选提示词-不应保留/);
  assert.match(first.body.result.prompt, /1\. 旧方案：旧步骤/);
  assert.match(first.body.result.prompt, /- 旧验收/);
  assert.equal(typeof first.body.draftId, 'string');
  assert.equal(first.body.historyId, first.body.draftId);
  assert.equal(first.body.pendingSaved, true);
  const draftId = first.body.draftId;
  const firstHistory = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(firstHistory.body.total, 1);
  const firstRecord = firstHistory.body.items[0];
  assert.equal(firstRecord.id, draftId);
  assert.equal(firstRecord.version, 2);
  assert.equal(firstRecord.rounds.length, 1);
  assert.equal(firstRecord.rounds[0].resolution, 'open');
  assert.equal(firstRecord.rounds[0].questions.length, 2);
  const pending = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(pending.body.pending.draftId, draftId);
  assert.equal(pending.body.pending.result.ready, true);

  const second = await invoke(mounted, '/refine', {
    rawText: '同一需求两轮',
    sessionId: 's1',
    draftId,
    askedSoFar: first.body.result.askedCount,
    roundsUsed: first.body.result.roundsUsed,
    finishNow: true,
    answers: [{ question: 'Q1', answer: '选自定义回复' }],
    skippedQuestions: ['Q2'],
  }, { method: 'POST' });
  assert.equal(second.status, 200);
  assert.equal(second.body.result.ready, true);
  assert.match(second.body.result.prompt, /^最终采用提示词/);
  assert.match(second.body.result.prompt, /1\. 新方案：新步骤/);
  assert.match(second.body.result.prompt, /- 新验收/);
  assert.equal(second.body.draftId, draftId);
  assert.equal(second.body.historyId, draftId);
  assert.equal(mounted.calls.llm.length, 2);
  const history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  const record = history.body.items[0];
  assert.equal(record.id, draftId);
  assert.equal(record.createdAt, firstRecord.createdAt);
  assert.ok(record.updatedAt >= firstRecord.createdAt);
  assert.match(record.result.prompt, /^最终采用提示词/);
  assert.match(record.result.prompt, /1\. 新方案：新步骤/);
  assert.match(record.result.prompt, /- 新验收/);
  assert.equal(record.rounds.length, 1);
  assert.equal(record.rounds[0].resolution, 'finishNow');
  assert.deepEqual(record.rounds[0].answers, [{ question: 'Q1', answer: '选自定义回复', ref: 'R1Q1' }]);
  assert.deepEqual(record.rounds[0].skippedQuestions, ['Q2']);
  assert.equal(record.rounds[0].questions[0].question, 'Q1');
  assert.deepEqual(record.rounds[0].questions[0].options, ['A', 'B']);
  const storedText = JSON.stringify(record);
  assert.equal(storedText.includes('第一轮候选提示词-不应保留'), false);
  assert.equal(storedText.includes('旧方案'), false);
  assert.equal(storedText.includes('旧验收'), false);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);

  const fresh = await invoke(mounted, '/refine', { rawText: '另一个新需求', sessionId: 's1' }, { method: 'POST' });
  assert.equal(fresh.body.result.prompt, '新需求提示词');
  assert.notEqual(fresh.body.draftId, draftId);
  assert.equal((await invoke(mounted, '/history?sessionId=s1')).body.total, 2);
});

test('multi-round answers accumulate into one history trail and overwrite earlier prompts', async () => {
  const replies = [
    { title: '一稿', prompt: '候选一稿不应落盘', questions: [{ question: 'Q1', why: '原因1', options: ['A1'] }] },
    { title: '二稿', prompt: '候选二稿不应落盘', questions: [{ question: 'Q2', why: '原因2', options: ['A2'] }] },
    { title: '终稿', prompt: '第三轮最终提示词', questions: [], plan: [{ title: '终方案', detail: '步骤' }], acceptance: ['终验收'] },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  const first = await invoke(mounted, '/refine', { rawText: '多轮澄清需求', sessionId: 's1' }, { method: 'POST' });
  const draftId = first.body.draftId;
  assert.equal(draftId, first.body.historyId);
  const second = await invoke(mounted, '/refine', {
    rawText: '多轮澄清需求', sessionId: 's1', draftId,
    askedSoFar: first.body.result.askedCount, roundsUsed: first.body.result.roundsUsed,
    answers: [{ question: 'Q1', answer: '回答1' }],
  }, { method: 'POST' });
  assert.equal(second.body.result.ready, true);
  assert.equal(second.body.result.prompt, '候选二稿不应落盘');
  let history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  assert.equal(history.body.items[0].rounds.length, 2);
  assert.equal(history.body.items[0].rounds[0].resolution, 'answered');
  assert.deepEqual(history.body.items[0].rounds[0].answers, [{ question: 'Q1', answer: '回答1', ref: 'R1Q1' }]);
  assert.equal(history.body.items[0].rounds[1].resolution, 'open');
  assert.equal(history.body.items[0].rounds[1].questions[0].question, 'Q2');
  const pending = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(pending.body.pending.result.prompt, '候选二稿不应落盘');
  assert.equal(pending.body.pending.rounds.length, 2);

  const third = await invoke(mounted, '/refine', {
    rawText: '多轮澄清需求', sessionId: 's1', draftId,
    askedSoFar: second.body.result.askedCount, roundsUsed: second.body.result.roundsUsed,
    answers: [{ question: 'Q2', answer: '回答2' }],
  }, { method: 'POST' });
  assert.equal(third.body.result.ready, true);
  assert.match(third.body.result.prompt, /^第三轮最终提示词/);
  assert.match(third.body.result.prompt, /1\. 终方案：步骤/);
  assert.match(third.body.result.prompt, /- 终验收/);
  assert.equal(third.body.result.draftId, draftId);
  history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  const record = history.body.items[0];
  assert.match(record.result.prompt, /^第三轮最终提示词/);
  assert.match(record.result.prompt, /1\. 终方案：步骤/);
  assert.match(record.result.prompt, /- 终验收/);
  assert.equal(record.rounds.length, 2);
  assert.equal(record.rounds[1].resolution, 'answered');
  assert.deepEqual(record.rounds[1].answers, [{ question: 'Q2', answer: '回答2', ref: 'R2Q1' }]);
  const storedText = JSON.stringify(record);
  assert.equal(storedText.includes('候选一稿不应落盘'), false);
  assert.equal(storedText.includes('候选二稿不应落盘'), false);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);
});

test('opening storage migrates legacy duplicate history into a single record with latest prompt', async () => {
  const domain = makeDomain();
  const legacyFirst = {
    version: 1, id: 'legacy-a', createdAt: 1000, title: '旧重复标题', rawText: '重复需求', clarifications: [],
    provider: 'p1', model: 'm1',
    result: { title: '旧标题', prompt: '旧的第一轮提示词', questions: [{ question: '旧问题', why: '原因', options: ['A', 'B'] }] },
  };
  const legacySecond = {
    version: 1, id: 'legacy-b', createdAt: 1000 + 60 * 1000, title: '旧重复标题', rawText: '重复需求',
    clarifications: [{ question: '旧问题', answer: 'A' }], provider: 'p1', model: 'm1',
    result: { title: '旧重复标题', prompt: '第二条最终提示词', questions: [], plan: [], acceptance: [] },
  };
  const table = domain.table(HISTORY_TABLE);
  await table.put(legacyFirst.id, legacyFirst);
  await table.put(legacySecond.id, legacySecond);
  const mounted = mount({ domain, stream: repliesStream([]) });
  const history = await invoke(mounted, '/history');
  assert.equal(history.body.total, 1);
  const record = history.body.items[0];
  assert.equal(record.id, 'legacy-b');
  assert.equal(record.version, 2);
  assert.equal(record.result.prompt, '第二条最终提示词');
  assert.equal(record.rounds.length, 1);
  assert.equal(record.rounds[0].questions[0].question, '旧问题');
  assert.equal(record.rounds[0].answers[0].answer, 'A');
  assert.equal(JSON.stringify(record).includes('旧的第一轮提示词'), false);
  assert.equal(table.size, 1);
});

test('confirmation gate stops even with zero questions and confirm releases the stored candidate without another model call', async () => {
  const reply = {
    title: '零问题确认',
    restatement: '用户要生成周报。',
    goal: '每周自动生成周报。',
    confirmed: [{ text: '输出周报', sources: ['raw'] }],
    assumptions: [{ text: '使用中文模板', blocking: false, impact: '影响模板语言', fallback: '默认中文' }],
    questions: [],
    prompt: '零问题候选核心提示词',
    plan: [{ title: '确认数据', detail: '产出数据清单' }],
    acceptance: ['周报可人工确认'],
  };
  const mounted = mount({ stream: repliesStream([reply]) });
  await invoke(mounted, '/config', {
    scope: 'global',
    values: { requireClarity: true, askOnFirstPass: true, questionMode: 'smart', maxQuestions: 3 },
  }, { method: 'PUT' });
  const first = await invoke(mounted, '/refine', { rawText: '每周生成周报', sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(first.body.result.ready, false);
  assert.equal(first.body.result.stage, 'confirming');
  assert.equal(first.body.result.confirmationRequired, true);
  assert.equal(first.body.result.prompt, '');
  assert.deepEqual(first.body.result.plan, []);
  assert.deepEqual(first.body.result.acceptance, []);
  assert.equal(first.body.result.questionDecision.reason, 'no_key_ambiguity');
  assert.equal(first.body.pendingSaved, true);
  assert.equal(first.body.historyId, null);
  assert.equal((await invoke(mounted, '/history')).body.total, 0);
  const pending = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(pending.body.pending.stage, 'confirming');
  assert.equal(pending.body.pending.candidate.prompt.includes('零问题候选核心提示词'), true);

  const confirmed = await invoke(mounted, '/refine', {
    rawText: '每周生成周报',
    sessionId: 's1',
    draftId: first.body.draftId,
    confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.confirmed, true);
  assert.equal(confirmed.body.result.ready, true);
  assert.equal(confirmed.body.result.stage, 'ready');
  assert.match(confirmed.body.result.prompt, /^零问题候选核心提示词/);
  assert.match(confirmed.body.result.prompt, /1\. 确认数据：产出数据清单/);
  assert.match(confirmed.body.result.prompt, /- 周报可人工确认/);
  assert.equal(mounted.calls.llm.length, 1);
  assert.equal((await invoke(mounted, '/history')).body.total, 1);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);
  const duplicate = await invoke(mounted, '/refine', {
    rawText: '每周生成周报',
    sessionId: 's1',
    draftId: first.body.draftId,
    confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'pending_missing');
});

test('blocking assumptions trigger one repair, block release, and require explicit acceptance or another clarification', async () => {
  const blockedReply = {
    title: '阻塞假设',
    restatement: '用户想做部署方案。',
    confirmed: [{ text: '需要部署方案', sources: ['raw'] }],
    assumptions: [{ text: '预算未知会决定选型', blocking: true, impact: '决定自建还是采购', fallback: '保留两套选型' }],
    questions: [],
    prompt: '阻塞候选核心提示词',
    plan: [{ title: '比较选型', detail: '给出两种预算方案' }],
    acceptance: ['方案标明预算条件'],
  };
  const mounted = mount({ stream: repliesStream([blockedReply, blockedReply]) });
  const first = await invoke(mounted, '/refine', { rawText: '部署方案', sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(mounted.calls.llm.length, 2);
  assert.match(promptOf(mounted.calls.llm[1]), /存在阻塞性假设但没有提问/);
  assert.equal(first.body.result.ready, false);
  assert.equal(first.body.result.stage, 'blocked');
  assert.equal(first.body.result.prompt, '');
  assert.equal(first.body.result.blockingAssumptionCount, 1);
  assert.equal(first.body.result.questionDecision.reason, 'blocking_assumptions_unresolved');
  assert.match(first.body.result.assumptionWarning, /关键信息没确认/);
  assert.equal((await invoke(mounted, '/history')).body.total, 0);
  const pending = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(pending.body.pending.stage, 'blocked');
  assert.equal(pending.body.pending.candidate.prompt.includes('阻塞候选核心提示词'), true);
  const rejectedConfirm = await invoke(mounted, '/refine', {
    rawText: '部署方案', sessionId: 's1', draftId: first.body.draftId, confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(rejectedConfirm.status, 409);
  assert.equal(rejectedConfirm.body.error.code, 'blocked_assumptions');

  const accepted = await invoke(mounted, '/refine', {
    rawText: '部署方案',
    sessionId: 's1',
    draftId: first.body.draftId,
    confirmUnderstanding: true,
    acceptAssumptions: true,
  }, { method: 'POST' });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.result.ready, true);
  assert.equal(accepted.body.result.blockingAccepted, true);
  assert.match(accepted.body.result.assumptionWarning, /按当前默认继续/);
  assert.match(accepted.body.result.prompt, /^阻塞候选核心提示词/);
  assert.match(accepted.body.result.prompt, /1\. 比较选型：给出两种预算方案/);
  assert.equal(mounted.calls.llm.length, 2);
  assert.equal((await invoke(mounted, '/history')).body.total, 1);

  const quotaMounted = mount({
    stream: repliesStream([
      blockedReply,
      { prompt: '重新澄清候选', questions: [{ question: '预算大约多少？', why: '决定选型', options: ['3 万', '8 万'] }], plan: [], acceptance: [] },
    ]),
  });
  await invoke(quotaMounted, '/config', {
    scope: 'global',
    values: { questionMode: 'smart', maxQuestions: 0, maxRounds: 0, requireClarity: false, maxQuestionsPerRound: 3 },
  }, { method: 'PUT' });
  const blockedByQuota = await invoke(quotaMounted, '/refine', { rawText: '部署方案', sessionId: 's1' }, { method: 'POST' });
  assert.equal(blockedByQuota.body.result.stage, 'blocked');
  assert.equal(quotaMounted.calls.llm.length, 1);
  const reclarified = await invoke(quotaMounted, '/refine', {
    rawText: '部署方案', sessionId: 's1', draftId: blockedByQuota.body.draftId, reclarify: true,
  }, { method: 'POST' });
  assert.equal(reclarified.status, 200);
  assert.equal(quotaMounted.calls.llm.length, 2);
  assert.match(promptOf(quotaMounted.calls.llm[1]), /【用户主动要求继续澄清】/);
  assert.equal(reclarified.body.result.stage, 'clarifying');
  assert.equal(reclarified.body.result.questions.length, 1);
  assert.equal(reclarified.body.result.askedCount, 1);
  assert.equal((await invoke(quotaMounted, '/history')).body.total, 0);
});

test('correction round uses same draft, preserves previous history until confirm, then records correction and provenance', async () => {
  const replies = [
    {
      title: '旧版预算方案',
      restatement: '用户预算 3 万，仅需 Windows。',
      goal: '完成预算内方案。',
      confirmed: [{ text: '预算 3 万', sources: ['raw'] }],
      assumptions: [],
      questions: [],
      prompt: '旧版核心提示词',
      plan: [{ title: '旧步骤', detail: '旧细节' }],
      acceptance: ['旧验收标准'],
    },
    {
      title: '修正预算方案',
      restatement: '用户预算 8 万，仅需 Windows。',
      goal: '完成 8 万预算内的 Windows 方案。',
      confirmed: [{ text: '预算 8 万，仅需 Windows', sources: ['correction:1'] }],
      assumptions: [{ text: '沿用现有企业邮箱', blocking: false, impact: '影响通知通道', fallback: '保留邮件配置占位' }],
      questions: [],
      prompt: '修正后的核心提示词',
      plan: [{ title: '新步骤', detail: '新细节' }],
      acceptance: ['新验收标准'],
    },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  const first = await invoke(mounted, '/refine', { rawText: '预算 3 万，只要 Windows', sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.body.result.ready, true);
  assert.match(first.body.result.prompt, /^旧版核心提示词/);
  assert.equal(first.body.historyId, first.body.draftId);
  const draftId = first.body.draftId;
  const correction = await invoke(mounted, '/refine', {
    rawText: '预算 3 万，只要 Windows',
    sessionId: 's1',
    draftId,
    correctionText: '预算不是 3 万，实际是 8 万',
    rejectedItems: ['预算 3 万'],
  }, { method: 'POST' });
  assert.equal(correction.status, 200);
  assert.equal(mounted.calls.llm.length, 2);
  assert.match(promptOf(mounted.calls.llm[1]), /【用户纠错（来源 \[correction:1\]，最高优先级）】/);
  assert.match(promptOf(mounted.calls.llm[1]), /上一轮需求理解：用户预算 3 万，仅需 Windows。/);
  assert.match(promptOf(mounted.calls.llm[1]), /用户纠正说明：预算不是 3 万，实际是 8 万/);
  assert.match(promptOf(mounted.calls.llm[1]), /预算 3 万/);
  assert.equal(correction.body.result.ready, false);
  assert.equal(correction.body.result.stage, 'confirming');
  assert.equal(correction.body.result.prompt, '');
  assert.equal(correction.body.pendingSaved, true);
  assert.equal((await invoke(mounted, '/history')).body.total, 1);
  const historyBeforeConfirm = (await invoke(mounted, '/history?sessionId=s1')).body.items[0];
  assert.match(historyBeforeConfirm.result.prompt, /^旧版核心提示词/);
  const pending = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(pending.body.pending.stage, 'confirming');
  assert.equal(pending.body.pending.rounds.length, 1);
  assert.equal(pending.body.pending.rounds[0].kind, 'correction');
  assert.equal(pending.body.pending.rounds[0].correction, '预算不是 3 万，实际是 8 万');
  assert.deepEqual(pending.body.pending.rounds[0].rejectedItems, ['预算 3 万']);
  assert.equal(pending.body.pending.rounds[0].resolution, 'resolved');

  const confirmed = await invoke(mounted, '/refine', {
    rawText: '预算 3 万，只要 Windows',
    sessionId: 's1',
    draftId,
    confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.result.ready, true);
  assert.match(confirmed.body.result.prompt, /^修正后的核心提示词/);
  assert.match(confirmed.body.result.prompt, /1\. 新步骤：新细节/);
  assert.match(confirmed.body.result.prompt, /- 新验收标准/);
  assert.deepEqual(confirmed.body.result.confirmed, [{ text: '预算 8 万，仅需 Windows', sources: ['correction:1'] }]);
  assert.equal(confirmed.body.result.assumptions[0].blocking, false);
  assert.equal(mounted.calls.llm.length, 2);
  const history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  assert.equal(history.body.items[0].id, draftId);
  assert.match(history.body.items[0].result.prompt, /^修正后的核心提示词/);
  assert.equal(history.body.items[0].rounds.length, 1);
  assert.equal(history.body.items[0].rounds[0].kind, 'correction');
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);
});

test('answers are sent with stable source refs and unverifiable confirmed sources are downgraded to blocking assumptions', async () => {
  const replies = [
    {
      title: '数据源确认',
      restatement: '需要自动汇总数据。',
      confirmed: [{ text: '需要自动汇总数据', sources: ['raw'] }],
      questions: [{ question: '数据从哪里来？', why: '决定采集接口', options: ['财务系统导出', '手工表格'] }],
      prompt: '首轮候选核心',
      plan: [],
      acceptance: [],
    },
    {
      title: '数据源确认',
      restatement: '从财务系统导出并生成周报。',
      confirmed: [
        { text: '数据来自财务系统', sources: ['answer:R1Q1'] },
        { text: '需要支持手机端', sources: ['answer:R9Q9'] },
      ],
      assumptions: [{ text: '周报每周一生成', blocking: false, impact: '影响调度', fallback: '默认周一' }],
      questions: [],
      prompt: '最终核心提示词',
      plan: [],
      acceptance: [],
    },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  const first = await invoke(mounted, '/refine', { rawText: '汇总数据发周报', sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.body.result.ready, true);
  assert.equal(first.body.result.questions.length, 1);
  const draftId = first.body.draftId;
  assert.equal(first.body.pendingSaved, true);
  const second = await invoke(mounted, '/refine', {
    rawText: '汇总数据发周报',
    sessionId: 's1',
    draftId,
    askedSoFar: first.body.result.askedCount,
    roundsUsed: first.body.result.roundsUsed,
    answers: [{ question: '数据从哪里来？', answer: '财务系统导出' }],
    finishNow: true,
  }, { method: 'POST' });
  assert.equal(second.status, 200);
  assert.equal(second.body.result.ready, true);
  assert.match(promptOf(mounted.calls.llm[1]), /\[answer:R1Q1\] 问：数据从哪里来？/);
  assert.deepEqual(second.body.result.confirmed, [{ text: '数据来自财务系统', sources: ['answer:R1Q1'] }]);
  assert.deepEqual(second.body.result.understood, ['数据来自财务系统']);
  const downgraded = second.body.result.assumptions.find((item) => item && item.text === '需要支持手机端');
  assert.ok(downgraded);
  assert.equal(downgraded.blocking, true);
  assert.match(downgraded.impact, /引用来源不存在/);
  const history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  assert.equal(history.body.items[0].rounds.length, 1);
  assert.deepEqual(history.body.items[0].rounds[0].answers, [{ question: '数据从哪里来？', answer: '财务系统导出', ref: 'R1Q1' }]);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);
});

test('confirming accepted defaults calls the model, upgrades confirm sources, keeps skipped defaults as assumptions, and updates the same history', async () => {
  const firstReply = {
    title: '默认模板草稿',
    restatement: '用户想要一份清晰的整理结果。',
    goal: '得到可直接使用的结构化提示词。',
    confirmed: [
      { text: '需要一份整理结果', sources: ['raw'] },
      { text: '希望安排得轻松省心', sources: ['raw'] },
    ],
    assumptions: [
      { text: '默认使用中文模板', blocking: false, impact: '决定输出语言', fallback: '中文' },
      { text: '默认保留每周日休息', blocking: false, impact: '影响排期', fallback: '周日不安排' },
    ],
    questions: [],
    prompt: '默认候选核心提示词',
    plan: [{ title: '整理内容', detail: '按模板整理' }],
    acceptance: ['输出完整模板'],
  };
  const secondReply = {
    title: '确认默认后的结果',
    restatement: '使用中文模板，并明确保留每周日休息。',
    goal: '得到可直接使用的结构化提示词。',
    confirmed: [
      { text: '需要一份整理结果', sources: ['raw'] },
      { text: '希望安排得轻松省心', sources: ['raw'] },
      { text: '使用中文模板', sources: ['confirm:1'] },
    ],
    assumptions: [
      { text: '保留每周日休息', blocking: false, impact: '影响排期', fallback: '周日不安排' },
    ],
    questions: [],
    prompt: '确认默认后的核心提示词',
    plan: [{ title: '按中文模板整理', detail: '不安排周日事项' }],
    acceptance: ['输出完整模板且不排周日'],
  };
  const mounted = mount({ stream: repliesStream([firstReply, secondReply]) });
  await invoke(mounted, '/config', {
    scope: 'global',
    values: { questionMode: 'smart', maxQuestions: 3, maxQuestionsPerRound: 3, maxRounds: 2, requireClarity: true },
  }, { method: 'PUT' });
  const first = await invoke(mounted, '/refine', { rawText: '帮我整理一下，平时周日要休息', sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.status, 200);
  assert.equal(first.body.result.stage, 'confirming');
  assert.equal(first.body.result.assumptions.length, 2);
  assert.equal(mounted.calls.llm.length, 1);
  const draftId = first.body.draftId;

  const confirmed = await invoke(mounted, '/refine', {
    rawText: '帮我整理一下，平时周日要休息',
    sessionId: 's1',
    draftId,
    confirmUnderstanding: true,
    acceptedDefaults: ['默认使用中文模板'],
    unconfirmedAssumptions: ['默认保留每周日休息'],
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(mounted.calls.llm.length, 2);
  const prompt = promptOf(mounted.calls.llm[1]);
  assert.match(prompt, /\[confirm:1\] 默认使用中文模板/);
  assert.match(prompt, /【上一轮已确认信息（必须完整保留，不得丢失）】/);
  assert.match(prompt, /需要一份整理结果/);
  assert.match(prompt, /希望安排得轻松省心/);
  assert.match(prompt, /默认保留每周日休息/);
  assert.match(prompt, /本轮禁止再提问/);
  assert.equal(confirmed.body.confirmed, true);
  assert.equal(confirmed.body.result.ready, true);
  assert.match(confirmed.body.result.prompt, /^确认默认后的核心提示词/);
  assert.doesNotMatch(confirmed.body.result.prompt, /默认候选核心提示词/);
  assert.match(confirmed.body.result.promptCore, /^确认默认后的核心提示词/);
  assert.deepEqual(confirmed.body.result.confirmed[2], { text: '使用中文模板', sources: ['confirm:1'] });
  assert.equal(confirmed.body.result.assumptions.length, 1);
  assert.equal(confirmed.body.result.assumptions[0].text, '保留每周日休息');
  assert.equal(confirmed.body.result.assumptions[0].blocking, false);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);
  const history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  assert.equal(history.body.items[0].id, draftId);
  assert.match(history.body.items[0].result.prompt, /^确认默认后的核心提示词/);
  assert.deepEqual(history.body.items[0].result.confirmed[2].sources, ['confirm:1']);
});

test('confirming defaults keeps previously confirmed correction provenance when the model updates the result', async () => {
  const initialReply = {
    title: '旧安排',
    restatement: '先按一般安排处理。',
    confirmed: [{ text: '需要周末活动安排', sources: ['raw'] }],
    assumptions: [{ text: '默认周六出发', blocking: false, impact: '出发日', fallback: '周六' }],
    questions: [],
    prompt: '旧核心提示词',
    plan: [], acceptance: [],
  };
  const correctedReply = {
    title: '改为周日出发',
    restatement: '改为周日出发，具体时间待确认。',
    confirmed: [{ text: '最终改为周日出发', sources: ['correction:1'] }],
    assumptions: [{ text: '默认上午出发', blocking: false, impact: '集合时间', fallback: '上午' }],
    questions: [],
    prompt: '纠错候选核心提示词',
    plan: [], acceptance: [],
  };
  const finalReply = {
    title: '周日周日上午出发安排',
    restatement: '确认周日出发，并在上午出发。',
    confirmed: [
      { text: '最终改为周日出发', sources: ['correction:1'] },
      { text: '上午出发', sources: ['confirm:1'] },
    ],
    assumptions: [],
    questions: [],
    prompt: '最终更新核心提示词',
    plan: [{ title: '按周日上午安排', detail: '确认时间' }],
    acceptance: ['周日出发'],
  };
  const mounted = mount({ stream: repliesStream([initialReply, correctedReply, finalReply]) });
  const rawText = '周末安排一次活动';
  const first = await invoke(mounted, '/refine', { rawText, sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.body.result.ready, true);
  const draftId = first.body.draftId;
  const corrected = await invoke(mounted, '/refine', {
    rawText, sessionId: 's1', draftId, correction: true, correctionText: '不是周六，改为周日出发', rejectedItems: ['默认周六出发'],
  }, { method: 'POST' });
  assert.equal(corrected.body.result.stage, 'confirming');
  assert.deepEqual(corrected.body.result.confirmed, [{ text: '最终改为周日出发', sources: ['correction:1'] }]);
  const confirmed = await invoke(mounted, '/refine', {
    rawText, sessionId: 's1', draftId, confirmUnderstanding: true, acceptedDefaults: ['默认上午出发'],
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(mounted.calls.llm.length, 3);
  const prompt = promptOf(mounted.calls.llm[2]);
  assert.match(prompt, /【上一轮已确认信息（必须完整保留，不得丢失）】/);
  assert.match(prompt, /\[correction:1\] 最终改为周日出发/);
  assert.equal(confirmed.body.result.ready, true);
  assert.deepEqual(confirmed.body.result.confirmed, [
    { text: '最终改为周日出发', sources: ['correction:1'] },
    { text: '上午出发', sources: ['confirm:1'] },
  ]);
  const history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  assert.equal(history.body.items[0].id, draftId);
  assert.match(history.body.items[0].result.promptCore, /^最终更新核心提示词/);
  assert.deepEqual(history.body.items[0].result.confirmed[0].sources, ['correction:1']);
});

test('editing an assumed default uses correction and accepted defaults together, preserving history until confirm', async () => {
  const initialReply = {
    title: '旧默认处理',
    restatement: '用户希望定期收到提醒。',
    confirmed: [{ text: '需要提醒', sources: ['raw'] }],
    assumptions: [
      { text: '默认用中文模板', blocking: false, impact: '输出语言', fallback: '中文' },
      { text: '默认每周一提醒', blocking: false, impact: '决定提醒日期', fallback: '周一' },
    ],
    questions: [],
    prompt: '旧核心提示词',
    plan: [{ title: '发送提醒', detail: '周一发送' }],
    acceptance: ['按时提醒'],
  };
  const correctedReply = {
    title: '修正后的提醒安排',
    restatement: '使用中文模板，并在每周五提醒。',
    confirmed: [
      { text: '使用中文模板', sources: ['confirm:1'] },
      { text: '每周五提醒', sources: ['correction:1'] },
    ],
    assumptions: [],
    questions: [],
    prompt: '更新后的核心提示词',
    plan: [{ title: '周五发送提醒', detail: '按修正后的时间' }],
    acceptance: ['提醒时间为周五'],
  };
  const mounted = mount({ stream: repliesStream([initialReply, correctedReply]) });
  const rawText = '定期提醒我处理事项';
  const first = await invoke(mounted, '/refine', { rawText, sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.body.result.ready, true);
  const draftId = first.body.draftId;
  const corrected = await invoke(mounted, '/refine', {
    rawText,
    sessionId: 's1',
    draftId,
    correction: true,
    correctionText: '原来按「默认每周一提醒」处理，实际应为「每周五提醒」',
    rejectedItems: ['默认每周一提醒'],
    acceptedDefaults: ['默认用中文模板'],
  }, { method: 'POST' });
  assert.equal(corrected.status, 200);
  assert.equal(mounted.calls.llm.length, 2);
  const prompt = promptOf(mounted.calls.llm[1]);
  assert.match(prompt, /【用户纠错（来源 \[correction:1\]，最高优先级）】/);
  assert.match(prompt, /\[confirm:1\] 默认用中文模板/);
  assert.match(prompt, /原来按「默认每周一提醒」处理，实际应为「每周五提醒」/);
  assert.equal(corrected.body.result.stage, 'confirming');
  assert.equal(corrected.body.result.prompt, '');
  assert.equal((await invoke(mounted, '/history?sessionId=s1')).body.items[0].result.promptCore, '旧核心提示词');
  const pendingBefore = await invoke(mounted, '/pending?sessionId=s1');
  assert.equal(pendingBefore.body.pending.stage, 'confirming');
  assert.equal(pendingBefore.body.pending.candidate.prompt.includes('更新后的核心提示词'), true);
  const confirmed = await invoke(mounted, '/refine', {
    rawText, sessionId: 's1', draftId, confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.result.ready, true);
  assert.match(confirmed.body.result.promptCore, /^更新后的核心提示词/);
  assert.deepEqual(confirmed.body.result.confirmed.map((item) => item.sources), [['confirm:1'], ['correction:1']]);
  assert.equal(mounted.calls.llm.length, 2);
  const history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  assert.equal(history.body.items[0].id, draftId);
  assert.match(history.body.items[0].result.prompt, /^更新后的核心提示词/);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);
});

test('follow-up answers after a correction keep prior correction provenance instead of reverting to old facts', async () => {
  const replies = [
    {
      title: '周六出发旧安排',
      restatement: '默认周六出发。',
      confirmed: [{ text: '周末安排一次活动', sources: ['raw'] }],
      assumptions: [{ text: '默认周六出发', blocking: false, impact: '日期', fallback: '周六' }],
      questions: [],
      prompt: '旧核心提示词',
      plan: [], acceptance: [],
    },
    {
      title: '改为周日出发',
      restatement: '改为周日出发，还需确认是否带天幕。',
      confirmed: [{ text: '最终改为周日出发', sources: ['correction:1'] }],
      assumptions: [{ text: '默认安排半天活动', blocking: false, impact: '行程长度', fallback: '半天' }],
      questions: [{ question: '是否需要带天幕？', why: '影响装备清单', options: ['需要', '不需要'] }],
      prompt: '纠错候选核心提示词',
      plan: [], acceptance: [],
    },
    {
      title: '周日出发并带天幕',
      restatement: '周日出发，并需要带天幕。',
      confirmed: [
        { text: '最终改为周日出发', sources: ['correction:1'] },
        { text: '需要带天幕', sources: ['answer:R1Q1'] },
      ],
      assumptions: [],
      questions: [],
      prompt: '最终周日带天幕核心提示词',
      plan: [{ title: '准备天幕', detail: '带好地钉风绳' }],
      acceptance: ['周日出发并携带天幕'],
    },
  ];
  const mounted = mount({ stream: repliesStream([...replies]) });
  const rawText = '周末安排一次活动';
  const first = await invoke(mounted, '/refine', { rawText, sessionId: 's1' }, { method: 'POST' });
  assert.equal(first.body.result.ready, true);
  const draftId = first.body.draftId;
  const corrected = await invoke(mounted, '/refine', {
    rawText, sessionId: 's1', draftId, correction: true, correctionText: '不是周六，改为周日出发', rejectedItems: ['默认周六出发'],
  }, { method: 'POST' });
  assert.equal(corrected.status, 200);
  assert.equal(corrected.body.result.stage, 'clarifying');
  assert.equal(corrected.body.result.questions.length, 1);
  assert.equal(corrected.body.result.forceConfirm, true);
  const followUp = await invoke(mounted, '/refine', {
    rawText, sessionId: 's1', draftId, forceConfirm: true,
    answers: [{ question: '是否需要带天幕？', answer: '需要' }],
  }, { method: 'POST' });
  assert.equal(followUp.status, 200);
  assert.equal(mounted.calls.llm.length, 3);
  const prompt = promptOf(mounted.calls.llm[2]);
  assert.match(prompt, /【上一轮已确认信息（必须完整保留，不得丢失）】/);
  assert.match(prompt, /\[correction:1\] 最终改为周日出发/);
  assert.match(prompt, /上一轮已确认信息仍然有效，必须保留其事实与来源标识/);
  assert.match(prompt, /\[answer:R1Q1\] 问：是否需要带天幕？/);
  assert.equal(followUp.body.result.stage, 'confirming');
  const confirmedItems = followUp.body.result.confirmed;
  assert.ok(confirmedItems.some((item) => item.text === '最终改为周日出发' && item.sources.includes('correction:1')));
  assert.ok(confirmedItems.some((item) => item.text === '需要带天幕' && item.sources.some((source) => source.startsWith('answer:'))));
  // Before confirmation the old history prompt stays untouched.
  assert.equal((await invoke(mounted, '/history?sessionId=s1')).body.items[0].result.promptCore, '旧核心提示词');
  const confirmed = await invoke(mounted, '/refine', {
    rawText, sessionId: 's1', draftId, confirmUnderstanding: true,
  }, { method: 'POST' });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.result.ready, true);
  assert.equal(mounted.calls.llm.length, 3);
  assert.match(confirmed.body.result.promptCore, /^最终周日带天幕核心提示词/);
  assert.ok(confirmed.body.result.confirmed.some((item) => item.sources.includes('correction:1')));
  const history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  assert.equal(history.body.items[0].id, draftId);
  assert.equal(history.body.items[0].rounds.some((round) => round.kind === 'correction'), true);
});
