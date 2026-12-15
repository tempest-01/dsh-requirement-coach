import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { apply } from '../index.js';
import { API_PATH } from '../logic.js';
import { CoachStore, DOMAIN_SPEC, HISTORY_TABLE } from '../store.js';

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
  let globalValue = { ...DOMAIN_SPEC.global.initial };
  return {
    table(name) {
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
  const domain = options.noStorage ? null : makeDomain();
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
  assert.deepEqual(response.body.global, { askOnFirstPass: true, maxQuestions: 3, requireClarity: false });
  assert.equal(response.body.session, null);
  assert.deepEqual(response.body.effective, response.body.global);

  const globalValues = { askOnFirstPass: false, maxQuestions: 5, requireClarity: true };
  response = await invoke(mounted, '/config', { scope: 'global', sessionId: 's1', values: globalValues }, { method: 'PUT' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.global, globalValues);
  assert.equal(response.body.session, null);
  assert.deepEqual(response.body.effective, globalValues);

  const sessionValues = { askOnFirstPass: true, maxQuestions: 1, requireClarity: false };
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

  for (const values of [{ maxQuestions: 10 }, { maxQuestions: -1 }, { maxQuestions: 1.5 }, { askOnFirstPass: 'yes' }, { requireClarity: 1 }]) {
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
  assert.equal((await invoke(mounted, '/history')).body.total, 0);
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

test('ignore-all, skipped questions and maxQuestions=0 override model output and prompt rules', async () => {
  const replies = [
    { title: '忽略后', prompt: '忽略问题后的最终提示词', questions: [{ question: '不应保留' }], plan: [], acceptance: [] },
    { title: '零预算', prompt: '零预算直接提示词', questions: [{ question: '不应保留' }], plan: [], acceptance: [] },
    { title: '跳过单题', prompt: '跳过后的提示词', questions: [], plan: [], acceptance: [] },
  ];
  const mounted = mount({ stream: repliesStream(replies) });
  await invoke(mounted, '/config', {
    scope: 'global',
    values: { askOnFirstPass: true, maxQuestions: 3, requireClarity: true },
  }, { method: 'PUT' });

  const ignored = await invoke(mounted, '/refine', {
    rawText: '忽略测试',
    askedSoFar: 1,
    ignoreQuestions: true,
    skippedQuestions: ['旧问题'],
  }, { method: 'POST' });
  assert.equal(ignored.status, 200);
  assert.equal(ignored.body.result.ready, true);
  assert.equal(ignored.body.result.prompt, '忽略问题后的最终提示词');
  assert.deepEqual(ignored.body.result.questions, []);
  assert.equal(ignored.body.result.askedCount, 1);
  const ignoredPrompt = promptOf(mounted.calls.llm[0]);
  assert.match(ignoredPrompt, /一键忽略当前全部问题/);
  assert.doesNotMatch(ignoredPrompt, /用户已明确跳过/);
  assert.equal(ignored.body.historyId !== null, true);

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
  assert.match(promptOf(mounted.calls.llm[1]), /本轮允许提问 0 个/);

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
  const skippedPrompt = promptOf(mounted.calls.llm[2]);
  assert.match(skippedPrompt, /用户已明确跳过以下当前问题/);
  assert.match(skippedPrompt, /是否需要审批/);
  assert.match(skippedPrompt, /本轮最多可提出 2 个问题/);
});
