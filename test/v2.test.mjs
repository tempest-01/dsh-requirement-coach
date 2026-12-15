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
