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
  assert.equal(second.body.result.ready, true);
  assert.equal(second.body.result.prompt, '最终结构化提示词');
  assert.equal(second.body.result.askedCount, 2);
  assert.equal(second.body.result.remainingQuestions, 0);
  assert.equal(typeof second.body.historyId, 'string');
  assert.equal((await invoke(mounted, '/history')).body.total, 1);
  assert.equal((await invoke(mounted, '/pending?sessionId=s1')).body.pending, null);
  const secondPrompt = promptOf(mounted.calls.llm[1]);
  assert.match(secondPrompt, /本轮允许提问 0 个，questions 必须为空数组/);
  assert.match(secondPrompt, /答：人工确认/);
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
  assert.equal(third.body.result.ready, true);
  assert.equal(third.body.result.prompt, '轮次耗尽后的最终提示词');
  assert.deepEqual(third.body.result.questions, []);
  assert.equal(third.body.result.askedCount, 4);
  assert.equal(third.body.result.roundsUsed, 2);
  assert.equal(third.body.result.remainingQuestions, 1);
  assert.match(promptOf(mounted.calls.llm[2]), /本轮允许提问 0 个/);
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
  assert.equal(response.body.result.ready, true);
  assert.equal(response.body.result.prompt, '关闭提问后的直接提示词');
  assert.deepEqual(response.body.result.questions, []);
  assert.equal(response.body.result.askedCount, 0);
  assert.equal(response.body.result.roundsUsed, 0);
  assert.match(promptOf(mounted.calls.llm[0]), /本轮允许提问 0 个/);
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
  assert.equal(final.body.result.ready, true);
  assert.equal(final.body.result.prompt, '补全后的最终提示词');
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
  assert.equal(first.body.result.prompt, '第一轮候选提示词-不应保留');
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
  assert.equal(second.body.result.prompt, '最终采用提示词');
  assert.equal(second.body.draftId, draftId);
  assert.equal(second.body.historyId, draftId);
  assert.equal(mounted.calls.llm.length, 2);
  const history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  const record = history.body.items[0];
  assert.equal(record.id, draftId);
  assert.equal(record.createdAt, firstRecord.createdAt);
  assert.ok(record.updatedAt >= firstRecord.createdAt);
  assert.equal(record.result.prompt, '最终采用提示词');
  assert.equal(record.rounds.length, 1);
  assert.equal(record.rounds[0].resolution, 'finishNow');
  assert.deepEqual(record.rounds[0].answers, [{ question: 'Q1', answer: '选自定义回复' }]);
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
  assert.deepEqual(history.body.items[0].rounds[0].answers, [{ question: 'Q1', answer: '回答1' }]);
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
  assert.equal(third.body.result.prompt, '第三轮最终提示词');
  assert.equal(third.body.result.draftId, draftId);
  history = await invoke(mounted, '/history?sessionId=s1');
  assert.equal(history.body.total, 1);
  const record = history.body.items[0];
  assert.equal(record.result.prompt, '第三轮最终提示词');
  assert.equal(record.rounds.length, 2);
  assert.equal(record.rounds[1].resolution, 'answered');
  assert.deepEqual(record.rounds[1].answers, [{ question: 'Q2', answer: '回答2' }]);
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
