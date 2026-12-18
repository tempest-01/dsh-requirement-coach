import { randomUUID } from 'node:crypto';
import {
  API_PATH,
  MAX_ANSWER_CHARS,
  MAX_INPUT_CHARS,
  SYSTEM_PROMPT,
  assumptionText,
  buildBlockingRepairPrompt,
  buildRepairPrompt,
  buildUserPrompt,
  extractJsonObject,
  isBlockingAssumption,
  normalizeResult,
} from './logic.js';
import {
  CoachStore,
  DEFAULT_FEATURE_CONFIG,
  DOMAIN_SPEC,
  MAX_QUESTIONS_LIMIT,
  MAX_ROUNDS_LIMIT,
  buildHistoryRecord,
  parseFeatureConfig,
} from './store.js';

const BASE_PATH = '/api/dsh-requirement-coach';
const HEALTH_PATH = `${BASE_PATH}/health`;
const MODELS_PATH = `${BASE_PATH}/models`;
const HISTORY_PATH = `${BASE_PATH}/history`;
const HISTORY_DELETE_PATH = `${BASE_PATH}/history/delete`;
const HISTORY_CLEAR_PATH = `${BASE_PATH}/history/clear`;
const PREFERENCES_PATH = `${BASE_PATH}/preferences`;
const CONFIG_PATH = `${BASE_PATH}/config`;
const PENDING_PATH = `${BASE_PATH}/pending`;
const MAX_BODY_BYTES = 32 * 1024;
const REQUEST_TIMEOUT_MS = 90_000;
const MAX_MODEL_TOKENS = 6000;
const VERSION = '0.6.0';

export const name = 'requirement-coach';
export const inject = ['webServer', 'llm', 'agents'];

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sendJson(res, status, payload) {
  if (!res || res.headersSent || res.writableEnded || res.destroyed) return;
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function failure(status, code, message) {
  return { ok: false, error: { code, message } };
}

function safeGet(ctx, serviceName) {
  try {
    return typeof ctx.get === 'function' ? ctx.get(serviceName) : undefined;
  } catch {
    return undefined;
  }
}

function isLoopbackHost(hostHeader) {
  if (typeof hostHeader !== 'string' || hostHeader.trim() === '') return false;
  let hostUrl;
  try {
    hostUrl = new URL(`http://${hostHeader}`);
  } catch {
    return false;
  }
  return hostUrl.hostname === '127.0.0.1'
    || hostUrl.hostname === 'localhost'
    || hostUrl.hostname === '::1'
    || hostUrl.hostname === '[::1]';
}

/**
 * Local Desktop fetches are loopback and same-origin. Remote clients must be
 * admitted by DSH's own connection trust; a cross-site browser request is
 * refused even when it can reach the loopback port.
 */
function isLoopbackSameOrigin(req) {
  const hostHeader = req?.headers?.host;
  if (!isLoopbackHost(hostHeader)) return false;
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = req.headers.origin;
  if (origin === undefined || origin === null || origin === '') return true;
  try {
    return new URL(origin).host === new URL(`http://${hostHeader}`).host;
  } catch {
    return false;
  }
}

function connectionAdmits(connection, req) {
  if (!connection || typeof connection.admit !== 'function') return false;
  try {
    const admission = connection.admit(req);
    return admission !== undefined
      && admission !== null
      && admission.rejection === undefined
      && admission.peer !== undefined;
  } catch {
    return false;
  }
}

function allowedMethod(req, res, isAuthorized, method) {
  if (!isAuthorized(req)) {
    sendJson(res, 403, failure(403, 'forbidden', '只允许来自 DSH 的已授权同源请求。'));
    return false;
  }
  if (req.method !== method) {
    res.setHeader?.('allow', method);
    sendJson(res, 405, failure(405, 'method_not_allowed', `此接口仅支持 ${method} 请求。`));
    return false;
  }
  return true;
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > MAX_BODY_BYTES) {
      throw new HttpError(413, 'payload_too_large', '请求内容过大。');
    }
    chunks.push(buffer);
  }
  if (total === 0) throw new HttpError(400, 'empty_body', '请求内容不能为空。');
  let parsed;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid_json', '请求内容不是合法的 JSON。');
  }
  if (!isPlainObject(parsed)) {
    throw new HttpError(400, 'invalid_body', '请求内容格式不正确。');
  }
  return parsed;
}

async function readJsonOrSend(req, res) {
  try {
    return await readJsonBody(req);
  } catch (error) {
    if (error instanceof HttpError) {
      sendJson(res, error.status, failure(error.status, error.code, error.message));
      return null;
    }
    throw error;
  }
}

function parseModelRef(value) {
  if (!isPlainObject(value)) throw new HttpError(400, 'invalid_model', '所选模型的格式不正确。');
  const provider = text(value.provider).slice(0, 200);
  const model = text(value.model).slice(0, 300);
  if (!provider || !model) throw new HttpError(400, 'invalid_model', '所选模型缺少提供方或模型标识。');
  return { provider, model };
}

function validateRequest(body) {
  const rawText = typeof body.rawText === 'string'
    ? body.rawText.replace(/\r\n?/g, '\n').trim()
    : '';
  if (!rawText) throw new HttpError(400, 'empty_requirement', '请先写下你的需求，再开始整理。');
  if (rawText.length > MAX_INPUT_CHARS) {
    throw new HttpError(400, 'requirement_too_long', `原始需求最多 ${MAX_INPUT_CHARS} 字，请精简后重试。`);
  }

  let answers = [];
  if (body.answers !== undefined && body.answers !== null) {
    if (!Array.isArray(body.answers)) {
      throw new HttpError(400, 'invalid_answers', '补充回答的格式不正确。');
    }
    for (const item of body.answers) {
      if (!isPlainObject(item)) continue;
      const question = text(item.question).slice(0, 1000);
      const answer = text(item.answer);
      if (!question || !answer) continue;
      if (answer.length > MAX_ANSWER_CHARS) {
        throw new HttpError(400, 'answer_too_long', `每条补充回答最多 ${MAX_ANSWER_CHARS} 字。`);
      }
      answers.push({ question, answer });
      if (answers.length >= 12) break;
    }
  }

  let askedSoFar = 0;
  if (body.askedSoFar !== undefined && body.askedSoFar !== null) {
    if (!Number.isInteger(body.askedSoFar) || body.askedSoFar < 0 || body.askedSoFar > 100) {
      throw new HttpError(400, 'invalid_budget', '已提问数量格式不正确。');
    }
    askedSoFar = body.askedSoFar;
  }
  let roundsUsed = 0;
  if (body.roundsUsed !== undefined && body.roundsUsed !== null) {
    if (!Number.isInteger(body.roundsUsed) || body.roundsUsed < 0 || body.roundsUsed > 100) {
      throw new HttpError(400, 'invalid_rounds', '已提问轮次格式不正确。');
    }
    roundsUsed = body.roundsUsed;
  }

  const skippedQuestions = [];
  if (body.skippedQuestions !== undefined && body.skippedQuestions !== null) {
    if (!Array.isArray(body.skippedQuestions)) {
      throw new HttpError(400, 'invalid_skipped_questions', '跳过的问题列表格式不正确。');
    }
    for (const item of body.skippedQuestions) {
      const question = text(item).slice(0, 1000);
      if (!question) continue;
      skippedQuestions.push(question);
      if (skippedQuestions.length >= 12) break;
    }
  }

  const correctionText = typeof body.correctionText === 'string'
    ? body.correctionText.replace(/\r\n?/g, '\n').trim().slice(0, 2000)
    : '';
  const rejectedItems = [];
  if (Array.isArray(body.rejectedItems)) {
    for (const item of body.rejectedItems) {
      const value = text(item).slice(0, 500);
      if (!value) continue;
      rejectedItems.push(value);
      if (rejectedItems.length >= 12) break;
    }
  }
  const acceptedDefaults = [];
  if (Array.isArray(body.acceptedDefaults)) {
    for (const item of body.acceptedDefaults) {
      const value = text(item).slice(0, 1000);
      if (!value) continue;
      acceptedDefaults.push(value);
      if (acceptedDefaults.length >= 12) break;
    }
  }
  const unconfirmedAssumptions = [];
  if (Array.isArray(body.unconfirmedAssumptions)) {
    for (const item of body.unconfirmedAssumptions) {
      const value = text(item).slice(0, 1000);
      if (!value) continue;
      unconfirmedAssumptions.push(value);
      if (unconfirmedAssumptions.length >= 12) break;
    }
  }

  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim().slice(0, 200) : '';
  let draftId = '';
  if (body.draftId !== undefined && body.draftId !== null) {
    if (typeof body.draftId !== 'string') throw new HttpError(400, 'invalid_draft_id', '整形草稿标识格式不正确。');
    const candidate = body.draftId.trim();
    if (candidate !== '' && (!/^[A-Za-z0-9_-]{1,100}$/.test(candidate))) {
      throw new HttpError(400, 'invalid_draft_id', '整形草稿标识格式不正确。');
    }
    draftId = candidate;
  }
  const selection = body.selection === undefined || body.selection === null ? null : parseModelRef(body.selection);
  return {
    rawText,
    answers,
    sessionId,
    draftId,
    selection,
    askedSoFar,
    roundsUsed,
    skippedQuestions,
    finishNow: body.finishNow === true,
    discardAll: body.discardAll === true || body.ignoreQuestions === true,
    confirmUnderstanding: body.confirmUnderstanding === true,
    acceptAssumptions: body.acceptAssumptions === true,
    correctionText,
    rejectedItems,
    reclarify: body.reclarify === true,
    forceConfirm: body.forceConfirm === true,
    acceptedDefaults,
    unconfirmedAssumptions,
  };
}

function normalizeCatalog(raw) {
  const seen = new Set();
  const groups = [];
  for (const group of Array.isArray(raw?.groups) ? raw.groups : []) {
    if (!isPlainObject(group) || typeof group.id !== 'string' || !group.id) continue;
    const models = [];
    for (const model of Array.isArray(group.models) ? group.models : []) {
      if (!isPlainObject(model) || typeof model.id !== 'string' || !model.id) continue;
      const key = `${group.id}\u0000${model.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      models.push({
        id: model.id,
        name: typeof model.name === 'string' && model.name ? model.name : model.id,
        description: typeof model.description === 'string' ? model.description : '',
      });
    }
    if (models.length) {
      groups.push({
        id: group.id,
        name: typeof group.name === 'string' && group.name ? group.name : group.id,
        models,
      });
    }
  }
  const d = raw?.default;
  const fallback = isPlainObject(d) && typeof d.provider === 'string' && typeof d.model === 'string'
    ? { provider: d.provider, model: d.model }
    : null;
  return { default: fallback, groups };
}

async function loadModelCatalog(ctx) {
  const controller = safeGet(ctx, 'modelController');
  if (controller && typeof controller.catalog === 'function') {
    return normalizeCatalog(await controller.catalog());
  }
  const llm = ctx.llm;
  const providers = typeof llm.listProviders === 'function' ? llm.listProviders() : [];
  const groups = [];
  for (const provider of Array.isArray(providers) ? providers : []) {
    if (!isPlainObject(provider) || typeof provider.id !== 'string' || !provider.id) continue;
    let models = [];
    try {
      models = await llm.listModels(provider.id);
    } catch {
      models = [];
    }
    groups.push({
      id: provider.id,
      name: provider.name || provider.id,
      models: (Array.isArray(models) ? models : []).map((model) => ({
        id: model.id,
        name: model.name || model.id,
        description: typeof model.description === 'string' ? model.description : '',
      })),
    });
  }
  return normalizeCatalog({ default: null, groups });
}

function findCatalogModel(catalog, ref) {
  if (!ref) return null;
  for (const group of catalog.groups) {
    if (group.id !== ref.provider) continue;
    const model = group.models.find((item) => item.id === ref.model);
    if (model) return { provider: group.id, providerName: group.name, model: model.id, modelName: model.name };
  }
  return null;
}

function resolveSelection(ctx, sessionId) {
  let agent;
  if (sessionId) {
    try {
      agent = ctx.agents.get(sessionId);
    } catch {
      agent = undefined;
    }
  }
  const valid = (selection) => selection
    && typeof selection.provider === 'string' && selection.provider.trim() !== ''
    && typeof selection.model === 'string' && selection.model.trim() !== '';

  try {
    const current = agent?.model?.current?.();
    if (valid(current)) return { provider: current.provider.trim(), model: current.model.trim() };
  } catch {
    // Fall through to the saved default route.
  }
  try {
    const fallback = safeGet(ctx, 'agentDefaultModel')?.currentSelection?.();
    if (valid(fallback)) return { provider: fallback.provider.trim(), model: fallback.model.trim() };
  } catch {
    // No default route is available.
  }
  return null;
}

async function assertModelRoutable(ctx, ref) {
  try {
    if (typeof ctx.llm.resolveModelInfo === 'function') {
      await ctx.llm.resolveModelInfo(ref.provider, ref.model);
      return true;
    }
    const catalog = await loadModelCatalog(ctx);
    return findCatalogModel(catalog, ref) !== null;
  } catch {
    return false;
  }
}

async function resolveGenerationSelection(ctx, input, store) {
  if (input.selection) {
    if (!await assertModelRoutable(ctx, input.selection)) {
      throw new HttpError(400, 'invalid_model', '所选模型当前不可用，请重新选择。');
    }
    return { provider: input.selection.provider, model: input.selection.model, source: 'selected' };
  }
  let preferred = null;
  try {
    preferred = store ? store.getPreferredModel() : null;
  } catch {
    preferred = null;
  }
  if (preferred && await assertModelRoutable(ctx, preferred)) {
    return { provider: preferred.provider, model: preferred.model, source: 'preferred' };
  }
  const session = resolveSelection(ctx, input.sessionId);
  if (session) return { ...session, source: 'session' };
  return null;
}

function friendlyModelFailure(input) {
  const failure = isPlainObject(input) ? input : {};
  const code = typeof failure.code === 'string' ? failure.code.toUpperCase() : '';
  if (code === 'MISSING_CREDENTIAL') {
    return { code: 'missing_credential', message: '当前模型还没有可用的访问凭据，请先在 DSH 设置中配置模型或 API Key。' };
  }
  if (code === 'INVALID_CREDENTIAL') {
    return { code: 'invalid_credential', message: '当前模型的访问凭据无效，请在 DSH 设置中检查。' };
  }
  const detail = typeof failure.message === 'string' ? failure.message.trim().slice(0, 300) : '';
  return {
    code: code ? code.toLowerCase() : 'model_failed',
    message: detail ? `模型调用失败：${detail}` : '模型调用失败，请稍后重试。',
  };
}

async function callModel(ctx, selection, userPrompt, signal) {
  let output = '';
  let finishKind = 'stop';
  let modelFailure = null;
  for await (const chunk of ctx.llm.stream({
    provider: selection.provider,
    model: selection.model,
    sessionId: 'dsh-requirement-coach',
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: [{ type: 'text', text: userPrompt }] }],
    maxTokens: MAX_MODEL_TOKENS,
    signal,
  })) {
    if (!chunk || typeof chunk !== 'object') continue;
    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
      output += chunk.text;
    } else if (chunk.type === 'finish') {
      finishKind = chunk.reason?.kind ?? 'stop';
      if (finishKind === 'error' || finishKind === 'aborted') {
        modelFailure = chunk.reason?.failure ?? null;
        break;
      }
    } else if (chunk.type === 'error') {
      finishKind = 'error';
      modelFailure = chunk.error ?? chunk.failure ?? null;
      break;
    }
  }
  return { output, finishKind, modelFailure };
}

function copyRoundQuestions(questions, roundNumber) {
  return (Array.isArray(questions) ? questions : []).map((question, index) => ({
    ref: `R${roundNumber}Q${index + 1}`,
    question: String(question?.question ?? ''),
    why: String(question?.why ?? ''),
    options: Array.isArray(question?.options) ? question.options.map((option) => String(option)) : [],
  }));
}

function mapRoundAnswers(round, answers) {
  const questions = Array.isArray(round.questions) ? round.questions : [];
  return answers.map((item) => {
    const index = questions.findIndex((question) => question && question.question === item.question);
    const entry = { question: item.question, answer: item.answer };
    if (index >= 0) entry.ref = `R${round.round}Q${index + 1}`;
    return entry;
  });
}

function updateClarificationTrail(previousRounds, result, input, discardAll, finishNow, isCorrection = false, isReclarify = false) {
  const rounds = Array.isArray(previousRounds) ? JSON.parse(JSON.stringify(previousRounds)) : [];
  let replacedOpenRound = false;
  const userExtra = isCorrection || isReclarify;
  if (rounds.length > 0) {
    const last = rounds[rounds.length - 1];
    if (userExtra) {
      if (last.resolution === 'open') last.resolution = 'corrected';
    } else if (last.resolution === 'open') {
      const submitted = input.answers.length > 0 || input.skippedQuestions.length > 0;
      if (discardAll) {
        last.answers = [];
        last.skippedQuestions = [];
        last.resolution = 'discardAll';
      } else if (finishNow) {
        last.answers = mapRoundAnswers(last, input.answers);
        last.skippedQuestions = input.skippedQuestions.slice();
        last.resolution = 'finishNow';
      } else if (submitted) {
        last.answers = mapRoundAnswers(last, input.answers);
        last.skippedQuestions = input.skippedQuestions.slice();
        last.resolution = 'answered';
      } else if (result.questions.length > 0) {
        last.questions = copyRoundQuestions(result.questions, last.round);
        last.warning = result.questionWarning || '';
        replacedOpenRound = true;
      } else {
        last.resolution = 'regenerated';
      }
    }
  }
  if (userExtra) {
    const roundNumber = rounds.length + 1;
    const entry = {
      round: roundNumber,
      kind: isCorrection ? 'correction' : 'reclarify',
      questions: copyRoundQuestions(result.questions, roundNumber),
      answers: [],
      skippedQuestions: [],
      resolution: result.questions.length > 0 ? 'open' : 'resolved',
      questionMode: result.questionMode,
      warning: result.questionWarning || '',
    };
    if (isCorrection) {
      entry.correction = String(input.correctionText || '');
      entry.rejectedItems = Array.isArray(input.rejectedItems) ? input.rejectedItems.slice() : [];
    }
    rounds.push(entry);
  } else if (result.questions.length > 0 && !replacedOpenRound) {
    const roundNumber = rounds.length + 1;
    rounds.push({
      round: roundNumber,
      kind: 'clarification',
      questions: copyRoundQuestions(result.questions, roundNumber),
      answers: [],
      skippedQuestions: [],
      resolution: 'open',
      questionMode: result.questionMode,
      warning: result.questionWarning || '',
    });
  }
  return rounds;
}

async function handleRefine(ctx, req, res, isAuthorized, getStore) {
  if (!allowedMethod(req, res, isAuthorized, 'POST')) return;
  if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type'] ?? ''))) {
    return sendJson(res, 415, failure(415, 'unsupported_media_type', '请求头 Content-Type 必须是 application/json。'));
  }

  let input;
  try {
    input = validateRequest(await readJsonBody(req));
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    throw error;
  }

  let store = null;
  try {
    store = await getStore();
  } catch {
    store = null;
  }

  const features = store
    ? store.getFeatureConfig(input.sessionId).effective
    : { ...DEFAULT_FEATURE_CONFIG };
  const pendingLookup = store ? store.getPending(input.sessionId) : null;
  let draftId = input.draftId;
  if (!draftId && pendingLookup && pendingLookup.rawText === input.rawText && pendingLookup.draftId) {
    draftId = pendingLookup.draftId;
  }
  if (!draftId) draftId = randomUUID();
  let existingHistory = store ? store.getHistory(draftId) : null;
  if (existingHistory && existingHistory.rawText !== input.rawText) {
    draftId = randomUUID();
    existingHistory = null;
  }
  const existingPending = pendingLookup && pendingLookup.rawText === input.rawText && pendingLookup.draftId === draftId
    ? pendingLookup
    : null;
  const historyRounds = existingHistory && Array.isArray(existingHistory.rounds) ? existingHistory.rounds : [];
  const pendingRounds = existingPending && Array.isArray(existingPending.rounds) ? existingPending.rounds : [];
  const baseRounds = pendingRounds.length >= historyRounds.length ? pendingRounds : historyRounds;

  const confirmWithDefaults = input.confirmUnderstanding && input.acceptedDefaults.length > 0;
  if (input.confirmUnderstanding && !confirmWithDefaults) {
    if (!store || !existingPending || !existingPending.candidate) {
      return sendJson(res, 409, failure(409, 'pending_missing', '当前没有等待确认的澄清草稿，请重新生成或纠正理解。'));
    }
    if (!['confirming', 'blocked'].includes(existingPending.stage)) {
      return sendJson(res, 409, failure(409, 'invalid_confirmation_state', '当前仍有待回答的澄清问题，请先回答问题再确认理解。'));
    }
    if (existingPending.stage === 'blocked' && !input.acceptAssumptions) {
      return sendJson(res, 409, failure(409, 'blocked_assumptions', '还有关键信息没确认，请先修改后确认，或继续澄清一轮。'));
    }
    const now = Date.now();
    const released = {
      ...existingPending.result,
      promptCore: typeof existingPending.candidate.promptCore === 'string'
        ? existingPending.candidate.promptCore
        : (typeof existingPending.result.promptCore === 'string' ? existingPending.result.promptCore : ''),
      prompt: existingPending.candidate.prompt,
      plan: existingPending.candidate.plan,
      acceptance: existingPending.candidate.acceptance,
      ready: true,
      stage: 'ready',
      confirmationRequired: false,
      forceConfirm: false,
    };
    released.draftId = draftId;
    if (existingPending.stage === 'blocked') {
      released.assumptionWarning = '你已选择按当前默认继续，最终提示词可能依赖未确认内容。';
      released.blockingAccepted = true;
    } else {
      delete released.assumptionWarning;
    }
    const rounds = Array.isArray(existingPending.rounds) ? existingPending.rounds : [];
    const provider = existingPending.provider || existingHistory?.provider || '';
    const model = existingPending.model || existingHistory?.model || existingPending.result?.model || '';
    let historyId = null;
    let saveWarning = null;
    try {
      const record = buildHistoryRecord({
        id: draftId,
        createdAt: existingHistory?.createdAt ?? existingPending.createdAt ?? now,
        updatedAt: now,
        rawText: input.rawText,
        clarifications: Array.isArray(existingPending.answers) ? existingPending.answers : [],
        result: released,
        provider,
        model,
        rounds,
      });
      await store.addHistory(record);
      historyId = record.id;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`[requirement-coach] confirmed history save failed: ${reason}`);
      saveWarning = '理解已确认，但写入历史记录失败。';
    }
    try {
      await store.clearPending(input.sessionId);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`[requirement-coach] confirmed pending clear failed: ${reason}`);
    }
    return sendJson(res, 200, {
      ok: true,
      result: released,
      meta: { provider, model, source: 'confirmed' },
      config: features,
      draftId,
      historyId,
      saveWarning,
      questionWarning: null,
      pendingSaved: false,
      confirmed: true,
    });
  }

  if (confirmWithDefaults) {
    if (!store || !existingPending || !existingPending.candidate) {
      return sendJson(res, 409, failure(409, 'pending_missing', '当前没有等待确认的澄清草稿，请重新生成或纠正理解。'));
    }
    if (!['confirming', 'blocked'].includes(existingPending.stage)) {
      return sendJson(res, 409, failure(409, 'invalid_confirmation_state', '当前仍有待回答的澄清问题，请先回答问题再确认理解。'));
    }
    if (existingPending.stage === 'blocked' && !input.acceptAssumptions) {
      return sendJson(res, 409, failure(409, 'blocked_assumptions', '还有关键信息没确认，请先修改后确认，或继续澄清一轮。'));
    }
  }

  const discardAll = input.discardAll;
  const finishNow = !discardAll && input.finishNow;
  const finalizeConfirmedDefaults = confirmWithDefaults;
  const isCorrection = Boolean(input.correctionText || input.rejectedItems.length > 0);
  const isReclarify = !isCorrection && input.reclarify === true;
  const userRequestedClarify = isCorrection || isReclarify;
  const mode = features.questionMode === 'max' || features.questionMode === 'off' ? features.questionMode : 'smart';
  const effectiveMode = userRequestedClarify && mode === 'off' ? 'smart' : mode;
  const remainingTotal = Math.max(0, features.maxQuestions - input.askedSoFar);
  const roundsLeft = Math.max(0, features.maxRounds - input.roundsUsed);
  const firstPass = input.askedSoFar === 0
    && input.roundsUsed === 0
    && input.answers.length === 0
    && input.skippedQuestions.length === 0;
  const budgetAvailable = !discardAll && !finishNow && !finalizeConfirmedDefaults && (userRequestedClarify
    ? features.maxQuestionsPerRound > 0
    : mode !== 'off'
      && remainingTotal > 0
      && roundsLeft > 0
      && !(firstPass && !features.askOnFirstPass));
  const perCallLimit = budgetAvailable
    ? (userRequestedClarify ? features.maxQuestionsPerRound : Math.min(remainingTotal, features.maxQuestionsPerRound))
    : 0;
  const allowQuestions = budgetAvailable && perCallLimit > 0;
  const forceFullQuestions = allowQuestions && effectiveMode === 'max';
  const forceConfirmRound = input.forceConfirm || userRequestedClarify;
  const answersForModel = discardAll ? [] : input.answers;
  const skippedForModel = discardAll ? [] : input.skippedQuestions;
  const previousOpenRound = [...baseRounds].reverse().find((round) => round
    && round.resolution === 'open'
    && Array.isArray(round.questions)
    && round.questions.length > 0);
  const answerItems = answersForModel.map((item) => {
    let sourceRef = '';
    if (previousOpenRound) {
      const index = previousOpenRound.questions.findIndex((question) => question && question.question === item.question);
      if (index >= 0) sourceRef = `answer:R${previousOpenRound.round}Q${index + 1}`;
    }
    return sourceRef ? { ...item, sourceRef } : { ...item };
  });
  const correctionCount = baseRounds.filter((round) => round && round.kind === 'correction').length + 1;
  const correctionRef = isCorrection ? `correction:${correctionCount}` : '';
  const previousUnderstanding = existingPending?.result || existingHistory?.result || null;
  const correction = isCorrection
    ? {
      sourceRef: correctionRef,
      text: input.correctionText,
      rejected: input.rejectedItems,
      previous: previousUnderstanding,
    }
    : null;
  const allowedSources = ['raw', ...answerItems.map((item) => item.sourceRef).filter(Boolean)];
  if (correctionRef) allowedSources.push(correctionRef);
  input.acceptedDefaults.forEach((_, index) => allowedSources.push(`confirm:${index + 1}`));
  const carriedConfirmed = Array.isArray(existingPending?.result?.confirmed)
    ? existingPending.result.confirmed
    : (Array.isArray(existingHistory?.result?.confirmed) ? existingHistory.result.confirmed : []);
  if (carriedConfirmed.length > 0) {
    carriedConfirmed.forEach((item) => {
      if (item && Array.isArray(item.sources)) {
        item.sources.forEach((source) => {
          if (typeof source === 'string' && source) allowedSources.push(source);
        });
      }
    });
  }
  const control = {
    allowQuestions,
    remainingQuestions: perCallLimit,
    requireClarity: features.requireClarity,
    questionMode: effectiveMode,
    finishNow,
    discardAll,
    skippedQuestions: skippedForModel,
    correction,
    reclarify: isReclarify,
    acceptedDefaults: input.acceptedDefaults,
    unconfirmedAssumptions: input.unconfirmedAssumptions,
    finalizeConfirmedDefaults,
    previousConfirmed: carriedConfirmed,
  };

  const selection = await resolveGenerationSelection(ctx, input, store);
  if (!selection) {
    return sendJson(res, 503, failure(503, 'no_model', '当前会话没有可用模型，请先在 DSH 中配置并选择模型。'));
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const onClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on?.('close', onClose);

  try {
    const userPrompt = buildUserPrompt(input.rawText, answerItems, control);
    const outcome = await callModel(ctx, selection, userPrompt, controller.signal);
    if (controller.signal.aborted) {
      if (timedOut) return sendJson(res, 504, failure(504, 'timeout', '模型响应超时，请稍后重试。'));
      return;
    }
    if (outcome.finishKind === 'error' || outcome.finishKind === 'aborted') {
      const mapped = friendlyModelFailure(outcome.modelFailure);
      const status = mapped.code === 'missing_credential' || mapped.code === 'invalid_credential' ? 503 : 502;
      return sendJson(res, status, { ok: false, error: mapped });
    }

    const normalizeOptions = {
      allowQuestions,
      requireClarity: false,
      maxQuestions: perCallLimit,
      composePrompt: true,
      allowedSources,
      allowEmptyPrompt: true,
    };
    const parseOutcome = (source) => {
      const parsed = extractJsonObject(source.output);
      return parsed ? normalizeResult(parsed, input.rawText, selection.model, normalizeOptions) : null;
    };
    let result = parseOutcome(outcome);
    if (!result) {
      const truncated = outcome.finishKind === 'max-tokens';
      return sendJson(res, 502, failure(
        502,
        truncated ? 'model_truncated' : 'invalid_model_output',
        truncated ? '模型输出达到长度上限，结果不完整，请重试。' : '模型返回的内容不是预期的结构化格式，请重试。',
      ));
    }

    let lastModelOutput = outcome.output;
    let questionWarning = null;
    const tryRepair = async (repairPrompt, acceptRepaired) => {
      const repairOutcome = await callModel(ctx, selection, repairPrompt, controller.signal);
      if (controller.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      if (repairOutcome.finishKind === 'error' || repairOutcome.finishKind === 'aborted') return false;
      const repaired = parseOutcome(repairOutcome);
      if (!repaired || !acceptRepaired(repaired)) return false;
      result = repaired;
      lastModelOutput = repairOutcome.output;
      return true;
    };
    if (forceFullQuestions && result.questions.length < perCallLimit) {
      try {
        const repairPrompt = buildRepairPrompt(userPrompt, lastModelOutput, result.questions.length, perCallLimit);
        await tryRepair(repairPrompt, (repaired) => repaired.questions.length >= result.questions.length);
      } catch (error) {
        if (controller.signal.aborted) throw error;
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`[requirement-coach] forced-question repair failed: ${reason}`);
      }
      if (result.questions.length < perCallLimit) {
        questionWarning = `强制用满提问模式要求本轮提出 ${perCallLimit} 个问题，但模型只返回了 ${result.questions.length} 个，已按实际数量继续。`;
      }
    }
    let blockingList = result.assumptions.filter(isBlockingAssumption);
    const requiredBlockingQuestions = Math.min(blockingList.length, perCallLimit);
    if (allowQuestions && requiredBlockingQuestions > 0 && result.questions.length < requiredBlockingQuestions) {
      try {
        const repairPrompt = buildBlockingRepairPrompt(userPrompt, lastModelOutput, blockingList, perCallLimit);
        await tryRepair(
          repairPrompt,
          (repaired) => repaired.questions.length >= Math.max(result.questions.length, requiredBlockingQuestions),
        );
      } catch (error) {
        if (controller.signal.aborted) throw error;
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`[requirement-coach] blocking-assumption repair failed: ${reason}`);
      }
      blockingList = result.assumptions.filter(isBlockingAssumption);
      if (result.questions.length === 0) {
        questionWarning = questionWarning || `仍有 ${blockingList.length} 项关键信息缺少确认问题，模型未能补充提问。`;
      }
    }

    const questionsAsked = allowQuestions ? result.questions.length : 0;
    const askedCount = input.askedSoFar + questionsAsked;
    const roundsUsed = input.roundsUsed + (questionsAsked > 0 ? 1 : 0);
    result.askedCount = askedCount;
    result.maxQuestions = features.maxQuestions;
    result.remainingQuestions = Math.max(0, features.maxQuestions - askedCount);
    result.roundsUsed = roundsUsed;
    result.maxRounds = features.maxRounds;
    result.remainingRounds = Math.max(0, features.maxRounds - roundsUsed);
    result.maxQuestionsPerRound = features.maxQuestionsPerRound;
    result.questionMode = effectiveMode;
    if (questionWarning) result.questionWarning = questionWarning;
    result.draftId = draftId;

    const candidate = result.prompt && result.prompt.trim()
      ? {
        title: result.title,
        promptCore: result.promptCore,
        prompt: result.prompt,
        plan: result.plan,
        acceptance: result.acceptance,
        model: result.model,
      }
      : null;
    const bypassConfirm = discardAll || finishNow || finalizeConfirmedDefaults;
    const requireConfirm = features.requireClarity || forceConfirmRound;
    let stage;
    if (bypassConfirm) stage = 'ready';
    else if (result.questions.length > 0 && (requireConfirm || blockingList.length > 0)) stage = 'clarifying';
    else if (blockingList.length > 0) stage = 'blocked';
    else if (requireConfirm) stage = 'confirming';
    else stage = 'ready';
    if (!store && stage !== 'ready') {
      stage = 'ready';
      result.assumptionWarning = '存储暂不可用，无法保存待确认草稿，已直接返回当前结果。';
    }
    if ((stage === 'confirming' || stage === 'blocked') && !candidate) {
      return sendJson(res, 502, failure(502, 'invalid_model_output', '模型没有返回可用于确认的完整结果，请重试。'));
    }
    if (stage !== 'ready') {
      result.promptCore = '';
      result.prompt = '';
      result.plan = [];
      result.acceptance = [];
    }
    result.ready = stage === 'ready';
    result.stage = stage;
    result.confirmationRequired = stage === 'confirming';
    result.blockingAssumptionCount = blockingList.length;
    result.forceConfirm = forceConfirmRound;
    if (stage === 'blocked') {
      result.assumptionWarning = `还有 ${blockingList.length} 项关键信息没确认，暂未生成最终结果。`;
    } else if (bypassConfirm && blockingList.length > 0) {
      result.assumptionWarning = finalizeConfirmedDefaults
        ? `已按你的确认更新结果；仍有 ${blockingList.length} 条未确认假设按当前默认继续。`
        : `你选择了直接生成，仍有 ${blockingList.length} 项内容按当前默认继续，最终提示词可能依赖它们。`;
    }
    let decisionReason = 'no_key_ambiguity';
    if (finalizeConfirmedDefaults) decisionReason = 'user_confirmed_defaults';
    else if (discardAll) decisionReason = 'user_discard_all';
    else if (finishNow) decisionReason = 'user_finish_now';
    else if (result.questions.length > 0) decisionReason = 'asked';
    else if (blockingList.length > 0) decisionReason = 'blocking_assumptions_unresolved';
    else if (firstPass && !features.askOnFirstPass && !userRequestedClarify) decisionReason = 'first_pass_disabled';
    else if (mode === 'off' && !userRequestedClarify) decisionReason = 'mode_off';
    else if (remainingTotal <= 0 && !userRequestedClarify) decisionReason = 'total_limit';
    else if (roundsLeft <= 0 && !userRequestedClarify) decisionReason = 'round_limit';
    else if (!allowQuestions) decisionReason = 'no_budget';
    result.questionDecision = {
      reason: decisionReason,
      allowed: allowQuestions,
      mode: effectiveMode,
      remainingQuestions: Math.max(0, features.maxQuestions - askedCount),
      remainingRounds: Math.max(0, features.maxRounds - roundsUsed),
      blockingAssumptions: blockingList.length,
      userRequested: userRequestedClarify,
    };

    let historyId = null;
    let saveWarning = null;
    let pendingSaved = false;
    const now = Date.now();
    const createdAt = existingHistory?.createdAt ?? existingPending?.createdAt ?? existingPending?.updatedAt ?? now;
    const rounds = updateClarificationTrail(
      baseRounds,
      result,
      input,
      discardAll,
      finishNow,
      isCorrection,
      isReclarify,
    );

    if (result.ready && store) {
      try {
        const record = buildHistoryRecord({
          id: draftId,
          createdAt,
          updatedAt: now,
          rawText: input.rawText,
          clarifications: discardAll ? [] : answersForModel,
          result,
          provider: selection.provider,
          model: selection.model,
          rounds,
        });
        await store.addHistory(record);
        historyId = record.id;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`[requirement-coach] history save failed: ${reason}`);
        saveWarning = '本次结果已生成，但写入历史记录失败。';
      }
    } else if (result.ready && store === null) {
      saveWarning = '历史存储暂不可用，本次结果未保存到历史记录。';
    }

    if (store && (stage !== 'ready' || result.questions.length > 0)) {
      try {
        await store.savePending(input.sessionId, {
          draftId,
          createdAt,
          updatedAt: now,
          rawText: input.rawText,
          answers: discardAll ? [] : answersForModel,
          skippedQuestions: discardAll ? [] : skippedForModel,
          askedCount,
          roundsUsed,
          provider: selection.provider,
          model: selection.model,
          stage,
          ...(candidate ? { candidate } : {}),
          forceConfirm: forceConfirmRound,
          result,
          rounds,
        });
        pendingSaved = true;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`[requirement-coach] pending clarification save failed: ${reason}`);
        if (!result.ready) saveWarning = '本次澄清进度未能保存，关闭后可能无法继续上次澄清。';
      }
    } else if (store) {
      try {
        await store.clearPending(input.sessionId);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`[requirement-coach] pending clarification clear failed: ${reason}`);
      }
    }

    return sendJson(res, 200, {
      ok: true,
      result,
      meta: { provider: selection.provider, model: selection.model, source: selection.source },
      config: features,
      draftId,
      historyId,
      saveWarning,
      questionWarning,
      pendingSaved,
      stage,
      ...(finalizeConfirmedDefaults ? { confirmed: true } : {}),
    });
  } catch (error) {
    if (timedOut) return sendJson(res, 504, failure(504, 'timeout', '模型响应超时，请稍后重试。'));
    if (controller.signal.aborted) return;
    const mapped = friendlyModelFailure(error);
    const status = mapped.code === 'missing_credential' || mapped.code === 'invalid_credential' ? 503 : 502;
    return sendJson(res, status, { ok: false, error: mapped });
  } finally {
    clearTimeout(timer);
    res.off?.('close', onClose);
  }
}

async function handleModels(ctx, req, res, isAuthorized, getStore) {
  if (!allowedMethod(req, res, isAuthorized, 'GET')) return;
  let catalog;
  try {
    catalog = await loadModelCatalog(ctx);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[requirement-coach] model catalog failed: ${reason}`);
    return sendJson(res, 503, failure(503, 'model_catalog_unavailable', '暂时无法读取可用模型列表。'));
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const sessionId = (url.searchParams.get('sessionId') ?? '').trim().slice(0, 200);
  let preferredModel = null;
  try {
    const store = await getStore();
    const stored = store.getPreferredModel();
    preferredModel = stored && findCatalogModel(catalog, stored) ? stored : null;
  } catch {
    preferredModel = null;
  }
  const sessionSelection = resolveSelection(ctx, sessionId);
  return sendJson(res, 200, {
    ok: true,
    default: catalog.default,
    groups: catalog.groups,
    preferredModel,
    sessionSelection,
  });
}

async function handleHistoryGet(req, res, isAuthorized, getStore) {
  if (!allowedMethod(req, res, isAuthorized, 'GET')) return;
  let store;
  try {
    store = await getStore();
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    throw error;
  }
  const items = store.listHistory();
  return sendJson(res, 200, { ok: true, items, total: items.length });
}

async function handleHistoryDelete(req, res, isAuthorized, getStore) {
  if (!allowedMethod(req, res, isAuthorized, 'POST')) return;
  if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type'] ?? ''))) {
    return sendJson(res, 415, failure(415, 'unsupported_media_type', '请求头 Content-Type 必须是 application/json。'));
  }
  const body = await readJsonOrSend(req, res);
  if (body === null) return;
  const id = text(body.id).slice(0, 200);
  if (!id) return sendJson(res, 400, failure(400, 'invalid_id', '缺少要删除的历史记录标识。'));
  let store;
  try {
    store = await getStore();
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    throw error;
  }
  const deleted = await store.deleteHistory(id);
  return sendJson(res, 200, { ok: true, deleted });
}

async function handleHistoryClear(req, res, isAuthorized, getStore) {
  if (!allowedMethod(req, res, isAuthorized, 'POST')) return;
  if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type'] ?? ''))) {
    return sendJson(res, 415, failure(415, 'unsupported_media_type', '请求头 Content-Type 必须是 application/json。'));
  }
  const body = await readJsonOrSend(req, res);
  if (body === null) return;
  let store;
  try {
    store = await getStore();
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    throw error;
  }
  const deleted = await store.clearHistory();
  return sendJson(res, 200, { ok: true, deleted });
}

async function handlePreferences(req, res, isAuthorized, getStore, ctx) {
  if (!allowedMethod(req, res, isAuthorized, 'PUT')) return;
  if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type'] ?? ''))) {
    return sendJson(res, 415, failure(415, 'unsupported_media_type', '请求头 Content-Type 必须是 application/json。'));
  }
  const body = await readJsonOrSend(req, res);
  if (body === null) return;
  if (!Object.prototype.hasOwnProperty.call(body, 'preferredModel')) {
    return sendJson(res, 400, failure(400, 'invalid_preference', '缺少 preferredModel 字段。'));
  }
  let preferredModel;
  try {
    preferredModel = body.preferredModel === null ? null : parseModelRef(body.preferredModel);
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    throw error;
  }
  if (preferredModel !== null && !await assertModelRoutable(ctx, preferredModel)) {
    return sendJson(res, 400, failure(400, 'invalid_model', '所选模型当前不可用，请重新选择。'));
  }
  let store;
  try {
    store = await getStore();
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    throw error;
  }
  const saved = await store.setPreferredModel(preferredModel);
  return sendJson(res, 200, { ok: true, preferredModel: saved.preferredModel });
}

function validateFeaturePatchOrThrow(values) {
  if (!isPlainObject(values)) {
    throw new HttpError(400, 'invalid_config', '配置项的格式不正确。');
  }
  try {
    parseFeatureConfig(values, DEFAULT_FEATURE_CONFIG);
  } catch (error) {
    if (error instanceof RangeError) {
      const message = String(error.message || '');
      let detail = '配置项包含无效值，请检查后重试。';
      if (message.includes('questionMode')) detail = '提问强度必须是 smart、max 或 off。';
      else if (message.includes('maxQuestionsPerRound')) detail = `每轮最多提问数必须是 1 到 ${MAX_QUESTIONS_LIMIT} 的整数。`;
      else if (message.includes('maxRounds')) detail = `最多提问轮次必须是 0 到 ${MAX_ROUNDS_LIMIT} 的整数。`;
      else if (message.includes('maxQuestions')) detail = `最多提问问题数必须是 0 到 ${MAX_QUESTIONS_LIMIT} 的整数。`;
      throw new HttpError(400, 'invalid_config', detail);
    }
    throw new HttpError(400, 'invalid_config', '配置项包含无效值，请检查后重试。');
  }
}

function sendConfigSnapshot(store, sessionId, res) {
  const featureState = store.getFeatureConfig(sessionId);
  return sendJson(res, 200, {
    ok: true,
    sessionId: sessionId || null,
    global: featureState.global,
    session: featureState.session,
    effective: featureState.effective,
  });
}

async function handleConfigGet(req, res, getStore) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const sessionId = (url.searchParams.get('sessionId') ?? '').trim().slice(0, 200);
  let store;
  try {
    store = await getStore();
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    throw error;
  }
  return sendConfigSnapshot(store, sessionId, res);
}

async function handleConfigPut(req, res, getStore) {
  if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type'] ?? ''))) {
    return sendJson(res, 415, failure(415, 'unsupported_media_type', '请求头 Content-Type 必须是 application/json。'));
  }
  const body = await readJsonOrSend(req, res);
  if (body === null) return;
  const scope = body.scope;
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim().slice(0, 200) : '';
  if (scope !== 'global' && scope !== 'session') {
    return sendJson(res, 400, failure(400, 'invalid_scope', '配置范围必须是 global 或 session。'));
  }
  if (scope === 'session' && !sessionId) {
    return sendJson(res, 400, failure(400, 'invalid_session', '按会话设置配置时必须提供 sessionId。'));
  }

  let store;
  try {
    store = await getStore();
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    throw error;
  }

  try {
    if (scope === 'global') {
      if (body.inherit === true) {
        return sendJson(res, 400, failure(400, 'invalid_scope', '只有会话配置可以恢复跟随全局。'));
      }
      validateFeaturePatchOrThrow(body.values);
      await store.setGlobalFeatureConfig(body.values);
    } else if (body.inherit === true) {
      await store.resetSessionFeatureConfig(sessionId);
    } else {
      validateFeaturePatchOrThrow(body.values);
      await store.setSessionFeatureConfig(sessionId, body.values);
    }
  } catch (error) {
    if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
    if (error instanceof TypeError || error instanceof RangeError) {
      return sendJson(res, 400, failure(400, 'invalid_config', '配置项包含无效值，请检查后重试。'));
    }
    throw error;
  }
  return sendConfigSnapshot(store, sessionId, res);
}

async function handleConfig(req, res, isAuthorized, getStore) {
  if (!isAuthorized(req)) {
    return sendJson(res, 403, failure(403, 'forbidden', '只允许来自 DSH 的已授权同源请求。'));
  }
  if (req.method === 'GET') return handleConfigGet(req, res, getStore);
  if (req.method === 'PUT') return handleConfigPut(req, res, getStore);
  res.setHeader?.('allow', 'GET, PUT');
  return sendJson(res, 405, failure(405, 'method_not_allowed', '此接口支持 GET 或 PUT 请求。'));
}

async function handlePending(req, res, isAuthorized, getStore) {
  if (!isAuthorized(req)) {
    return sendJson(res, 403, failure(403, 'forbidden', '只允许来自 DSH 的已授权同源请求。'));
  }
  if (req.method === 'GET') {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const sessionId = (url.searchParams.get('sessionId') ?? '').trim().slice(0, 200);
    let store;
    try {
      store = await getStore();
    } catch (error) {
      if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
      throw error;
    }
    return sendJson(res, 200, { ok: true, pending: store.getPending(sessionId) });
  }
  if (req.method === 'POST') {
    if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type'] ?? ''))) {
      return sendJson(res, 415, failure(415, 'unsupported_media_type', '请求头 Content-Type 必须是 application/json。'));
    }
    const body = await readJsonOrSend(req, res);
    if (body === null) return;
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim().slice(0, 200) : '';
    let store;
    try {
      store = await getStore();
    } catch (error) {
      if (error instanceof HttpError) return sendJson(res, error.status, failure(error.status, error.code, error.message));
      throw error;
    }
    const cleared = await store.clearPending(sessionId);
    return sendJson(res, 200, { ok: true, cleared });
  }
  res.setHeader?.('allow', 'GET, POST');
  return sendJson(res, 405, failure(405, 'method_not_allowed', '此接口支持 GET 或 POST 请求。'));
}

function handleHealth(req, res, isAuthorized) {
  if (!allowedMethod(req, res, isAuthorized, 'GET')) return;
  return sendJson(res, 200, { ok: true, name: '@local/dsh-requirement-coach', version: VERSION });
}

export function apply(ctx) {
  let trustedConnection;
  if (typeof ctx.inject === 'function') {
    try {
      ctx.inject(['connection', 'connection.authentication'], (scoped) => {
        scoped.effect(() => {
          trustedConnection = safeGet(scoped, 'connection');
          return () => {
            trustedConnection = undefined;
          };
        }, 'requirement-coach: connection trust');
      });
    } catch {
      trustedConnection = undefined;
    }
  }

  const isAuthorized = (req) => isLoopbackSameOrigin(req)
    || connectionAdmits(trustedConnection ?? safeGet(ctx, 'connection'), req);

  let storePromise = null;
  let storeInstance = null;
  let openedDomain = null;
  let storeError = null;
  const storageDomain = safeGet(ctx, 'storageDomain');
  if (storageDomain && typeof storageDomain.open === 'function') {
    storePromise = storageDomain.open(DOMAIN_SPEC).then(async (domain) => {
      openedDomain = domain;
      storeInstance = new CoachStore(domain);
      try {
        const removed = await storeInstance.migrateLegacyHistory();
        if (removed > 0) console.log(`[requirement-coach] merged ${removed} duplicate legacy history record(s)`);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        console.error(`[requirement-coach] legacy history migration failed: ${reason}`);
      }
      return storeInstance;
    }).catch((error) => {
      storeError = error;
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`[requirement-coach] storage open failed: ${reason}`);
      return null;
    });
  } else {
    storeError = new Error('storageDomain service is unavailable');
  }

  ctx.effect(() => () => {
    const domain = openedDomain;
    openedDomain = null;
    storeInstance = null;
    if (domain) {
      try {
        const closing = domain.close();
        if (closing && typeof closing.catch === 'function') closing.catch(() => {});
      } catch {
        // The storage facility closes leftovers during teardown.
      }
    }
  }, 'requirement-coach: storage close');

  async function getStore() {
    if (!storePromise) {
      throw new HttpError(503, 'storage_unavailable', '历史存储服务不可用，请确认 DSH 存储已启用。');
    }
    const store = await storePromise;
    if (!store) {
      const detail = storeError instanceof Error ? `：${storeError.message}` : '';
      throw new HttpError(503, 'storage_unavailable', `历史存储暂时不可用${detail}`);
    }
    return store;
  }

  const wrap = (label, handler) => async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(res, error.status, failure(error.status, error.code, error.message));
        return;
      }
      const reason = error instanceof Error ? error.message : String(error);
      console.error(`[requirement-coach] ${label} failed: ${reason}`);
      sendJson(res, 500, failure(500, 'internal_error', '需求整形服务内部出错，请稍后重试。'));
    }
  };

  const routes = [
    { path: API_PATH, method: 'POST', label: 'refine', handler: (req, res) => handleRefine(ctx, req, res, isAuthorized, getStore) },
    { path: HEALTH_PATH, method: 'GET', label: 'health', handler: (req, res) => handleHealth(req, res, isAuthorized) },
    { path: MODELS_PATH, method: 'GET', label: 'models', handler: (req, res) => handleModels(ctx, req, res, isAuthorized, getStore) },
    { path: HISTORY_PATH, method: 'GET', label: 'history list', handler: (req, res) => handleHistoryGet(req, res, isAuthorized, getStore) },
    { path: HISTORY_DELETE_PATH, method: 'POST', label: 'history delete', handler: (req, res) => handleHistoryDelete(req, res, isAuthorized, getStore) },
    { path: HISTORY_CLEAR_PATH, method: 'POST', label: 'history clear', handler: (req, res) => handleHistoryClear(req, res, isAuthorized, getStore) },
    { path: PREFERENCES_PATH, method: 'PUT', label: 'preferences', handler: (req, res) => handlePreferences(req, res, isAuthorized, getStore, ctx) },
    { path: CONFIG_PATH, method: 'GET/PUT', label: 'config', handler: (req, res) => handleConfig(req, res, isAuthorized, getStore) },
    { path: PENDING_PATH, method: 'GET/POST', label: 'pending', handler: (req, res) => handlePending(req, res, isAuthorized, getStore) },
  ];

  ctx.effect(() => {
    const webServer = ctx.webServer;
    const disposers = routes.map((route) => webServer.register({
      kind: 'exact',
      path: route.path,
      handler: wrap(route.label, route.handler),
    }));
    return () => {
      for (const dispose of disposers) {
        if (typeof dispose === 'function') dispose();
      }
    };
  }, 'requirement-coach: http routes');
}
