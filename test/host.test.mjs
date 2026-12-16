import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { apply } from '../index.js';
import { API_PATH } from '../logic.js';

const LOOPBACK_HOST = '127.0.0.1:1977';
const LOOPBACK_ORIGIN = 'http://127.0.0.1:1977';

class MockRequest extends Readable {
  constructor(payload, options = {}) {
    super();
    this.method = options.method ?? 'POST';
    this.headers = {
      host: LOOPBACK_HOST,
      origin: LOOPBACK_ORIGIN,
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

function mount(options = {}) {
  const routes = new Map();
  const calls = { llm: [] };
  const modelSelection = options.selection === undefined
    ? { provider: 'mock-provider', model: 'mock-model' }
    : options.selection;
  const ctx = {
    webServer: {
      register(route) {
        routes.set(route.path, route);
        return () => routes.delete(route.path);
      },
    },
    llm: {
      stream(request) {
        calls.llm.push(request);
        if (options.stream) return options.stream(request);
        return (async function* () {
          const defaultResult = {
            title: '测试需求',
            restatement: '这是复述。',
            goal: '这是目标。',
            understood: ['原始要点'],
            assumptions: ['假设使用默认设置'],
            questions: [{ question: '数据源是什么？', why: '影响方案。' }],
            prompt: '结构化提示词',
            plan: [{ title: '确认数据', detail: '产出数据清单' }],
            acceptance: ['可以核对'],
          };
          yield { type: 'text-delta', index: 0, text: JSON.stringify(options.result ?? defaultResult) };
          yield { type: 'finish', reason: { kind: 'stop' } };
        })();
      },
    },
    agents: {
      get(id) {
        calls.agentLookup = id;
        return options.agent === undefined
          ? { id, model: { current: () => modelSelection } }
          : options.agent;
      },
    },
    get(serviceName) {
      if (serviceName === 'agentDefaultModel') {
        const defaultSelection = 'defaultSelection' in options
          ? options.defaultSelection
          : { provider: 'fallback-provider', model: 'fallback-model' };
        return { currentSelection: () => defaultSelection };
      }
      return undefined;
    },
    effect(callback) {
      callback();
      return () => {};
    },
  };
  apply(ctx);
  return { routes, calls };
}

async function invoke(mounted, payload, options = {}) {
  const route = mounted.routes.get(options.path ?? API_PATH);
  assert.ok(route, 'route should be registered');
  const req = new MockRequest(payload, options);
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

test('valid request uses the live session model and returns a normalized result', async () => {
  const mounted = mount();
  const response = await invoke(mounted, { rawText: '帮我自动写周报\r\n越省事越好', sessionId: 'session-123' });
  assert.equal(response.status, 200);
  assert.equal(response.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(response.body.ok, true);
  assert.equal(response.body.result.title, '测试需求');
  assert.match(response.body.result.prompt, /^结构化提示词/);
  assert.match(response.body.result.prompt, /## 执行步骤/);
  assert.match(response.body.result.prompt, /1\. 确认数据：产出数据清单/);
  assert.match(response.body.result.prompt, /## 验收标准/);
  assert.match(response.body.result.prompt, /- 可以核对/);
  assert.equal(response.body.result.promptCore, '结构化提示词');
  assert.equal(response.body.result.model, 'mock-model');
  assert.equal(mounted.calls.agentLookup, 'session-123');
  assert.equal(mounted.calls.llm.length, 1);
  const request = mounted.calls.llm[0];
  assert.equal(request.provider, 'mock-provider');
  assert.equal(request.model, 'mock-model');
  assert.match(request.system, /不编造/);
  assert.match(request.messages[0].content[0].text, /帮我自动写周报\n越省事越好/);
});

test('clarification answers are appended to the model input and unknown session falls back to default model', async () => {
  const fallback = mount({ selection: null, defaultSelection: { provider: 'saved-default', model: 'saved-model' } });
  const response = await invoke(fallback, {
    rawText: '做一张海报',
    answers: [
      { question: '用在哪里？', answer: '线下门店' },
      { question: '忽略空白回答', answer: '   ' },
    ],
  });
  assert.equal(response.status, 200);
  assert.equal(fallback.calls.llm[0].provider, 'saved-default');
  const prompt = fallback.calls.llm[0].messages[0].content[0].text;
  assert.match(prompt, /【用户对澄清问题的补充回答（已确认）】/);
  assert.match(prompt, /问：用在哪里？\n   答：线下门店/);
  assert.doesNotMatch(prompt, /忽略空白回答/);
});

test('request validation rejects empty, too long, malformed JSON and wrong content type without calling the model', async () => {
  const mounted = mount();
  const empty = await invoke(mounted, { rawText: '   ' });
  assert.equal(empty.status, 400);
  assert.equal(empty.body.error.code, 'empty_requirement');

  const tooLong = await invoke(mounted, { rawText: 'a'.repeat(6001) });
  assert.equal(tooLong.status, 400);
  assert.equal(tooLong.body.error.code, 'requirement_too_long');

  const badJson = await invoke(mounted, '{bad');
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.error.code, 'invalid_json');

  const wrongType = await invoke(mounted, { rawText: '有效' }, { headers: { 'content-type': 'text/plain' } });
  assert.equal(wrongType.status, 415);
  assert.equal(wrongType.body.error.code, 'unsupported_media_type');

  const tooManyBytes = await invoke(mounted, { rawText: 'x'.repeat(40000) });
  assert.equal(tooManyBytes.status, 413);
  assert.equal(mounted.calls.llm.length, 0);
});

test('only loopback same-origin requests reach the handler', async () => {
  const mounted = mount();
  const crossSite = await invoke(mounted, { rawText: '测试' }, { headers: { origin: 'https://evil.example' } });
  assert.equal(crossSite.status, 403);
  assert.equal(crossSite.body.error.code, 'forbidden');

  const crossSiteFetch = await invoke(mounted, { rawText: '测试' }, { headers: { 'sec-fetch-site': 'cross-site' } });
  assert.equal(crossSiteFetch.status, 403);

  const externalHost = await invoke(mounted, { rawText: '测试' }, { headers: { host: 'example.com' } });
  assert.equal(externalHost.status, 403);

  const wrongMethod = await invoke(mounted, undefined, { method: 'GET' });
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.allow, 'POST');
  assert.equal(mounted.calls.llm.length, 0);
});

test('model finish errors and aborts are mapped to readable failures', async () => {
  const credential = mount({
    stream: async function* () {
      yield { type: 'finish', reason: { kind: 'error', failure: { code: 'MISSING_CREDENTIAL', message: 'no key' } } };
    },
  });
  const missing = await invoke(credential, { rawText: '测试' });
  assert.equal(missing.status, 503);
  assert.equal(missing.body.error.code, 'missing_credential');

  const upstream = mount({
    stream: async function* () {
      yield { type: 'finish', reason: { kind: 'error', failure: { code: 'UPSTREAM_ERROR', message: 'upstream exploded' } } };
    },
  });
  const failed = await invoke(upstream, { rawText: '测试' });
  assert.equal(failed.status, 502);
  assert.equal(failed.body.error.code, 'upstream_error');
  assert.match(failed.body.error.message, /upstream exploded/);
});

test('invalid or truncated model output returns an error and never a partial result', async () => {
  const invalid = mount({
    stream: async function* () {
      yield { type: 'text-delta', index: 0, text: '抱歉，我无法按要求输出 JSON。' };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  });
  const invalidResponse = await invoke(invalid, { rawText: '测试' });
  assert.equal(invalidResponse.status, 502);
  assert.equal(invalidResponse.body.ok, false);
  assert.equal(invalidResponse.body.error.code, 'invalid_model_output');

  const truncated = mount({
    stream: async function* () {
      yield { type: 'text-delta', index: 0, text: '{"title":"截断","prompt":"没有写完' };
      yield { type: 'finish', reason: { kind: 'max-tokens' } };
    },
  });
  const truncatedResponse = await invoke(truncated, { rawText: '测试' });
  assert.equal(truncatedResponse.status, 502);
  assert.equal(truncatedResponse.body.error.code, 'model_truncated');
});

test('missing model route returns 503 and health endpoint reports readiness', async () => {
  const mounted = mount({ agent: null, selection: null, defaultSelection: null });
  const noModel = await invoke(mounted, { rawText: '测试' });
  assert.equal(noModel.status, 503);
  assert.equal(noModel.body.error.code, 'no_model');
  assert.equal(mounted.calls.llm.length, 0);

  const health = await invoke(mounted, undefined, { method: 'GET', path: '/api/dsh-requirement-coach/health' });
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
});
