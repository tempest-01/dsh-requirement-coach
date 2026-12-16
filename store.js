export const STORE_DOMAIN_NAME = 'requirement_coach';
export const STORE_VERSION = 1;
export const HISTORY_VERSION = 2;
export const HISTORY_TABLE = 'history';
export const PENDING_TABLE = 'pending';
export const MAX_HISTORY_ITEMS = 100;
export const MAX_PENDING_ITEMS = 20;
export const MAX_QUESTIONS_LIMIT = 9;
export const MAX_ROUNDS_LIMIT = 9;
export const QUESTION_MODES = Object.freeze(['smart', 'max', 'off']);
export const ROUND_RESOLUTIONS = Object.freeze(['open', 'answered', 'finishNow', 'discardAll', 'regenerated', 'resolved', 'corrected']);

export const DEFAULT_FEATURE_CONFIG = Object.freeze({
  askOnFirstPass: true,
  questionMode: 'smart',
  maxQuestions: 3,
  maxQuestionsPerRound: 3,
  maxRounds: 2,
  requireClarity: false,
});

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeSessionId(value) {
  if (typeof value !== 'string') throw new TypeError('requirement_coach: sessionId must be a string');
  const id = value.trim();
  if (!id || id.length > 200) throw new TypeError('requirement_coach: sessionId must be 1-200 characters');
  return id;
}

/** Validate whichever feature fields are present; absent fields are inherited from `fallback`. */
export function parseFeatureConfig(value, fallback = DEFAULT_FEATURE_CONFIG) {
  if (!isPlainObject(value)) throw new TypeError('requirement_coach: feature config must be an object');
  const config = { ...fallback };
  if (Object.prototype.hasOwnProperty.call(value, 'askOnFirstPass')) {
    if (typeof value.askOnFirstPass !== 'boolean') throw new TypeError('requirement_coach: askOnFirstPass must be a boolean');
    config.askOnFirstPass = value.askOnFirstPass;
  }
  if (Object.prototype.hasOwnProperty.call(value, 'questionMode')) {
    if (!QUESTION_MODES.includes(value.questionMode)) {
      throw new RangeError(`requirement_coach: questionMode must be one of ${QUESTION_MODES.join(', ')}`);
    }
    config.questionMode = value.questionMode;
  }
  if (Object.prototype.hasOwnProperty.call(value, 'requireClarity')) {
    if (typeof value.requireClarity !== 'boolean') throw new TypeError('requirement_coach: requireClarity must be a boolean');
    config.requireClarity = value.requireClarity;
  }
  if (Object.prototype.hasOwnProperty.call(value, 'maxQuestions')) {
    if (!Number.isInteger(value.maxQuestions) || value.maxQuestions < 0 || value.maxQuestions > MAX_QUESTIONS_LIMIT) {
      throw new RangeError(`requirement_coach: maxQuestions must be an integer from 0 to ${MAX_QUESTIONS_LIMIT}`);
    }
    config.maxQuestions = value.maxQuestions;
  }
  if (Object.prototype.hasOwnProperty.call(value, 'maxQuestionsPerRound')) {
    if (!Number.isInteger(value.maxQuestionsPerRound) || value.maxQuestionsPerRound < 1 || value.maxQuestionsPerRound > MAX_QUESTIONS_LIMIT) {
      throw new RangeError(`requirement_coach: maxQuestionsPerRound must be an integer from 1 to ${MAX_QUESTIONS_LIMIT}`);
    }
    config.maxQuestionsPerRound = value.maxQuestionsPerRound;
  }
  if (Object.prototype.hasOwnProperty.call(value, 'maxRounds')) {
    if (!Number.isInteger(value.maxRounds) || value.maxRounds < 0 || value.maxRounds > MAX_ROUNDS_LIMIT) {
      throw new RangeError(`requirement_coach: maxRounds must be an integer from 0 to ${MAX_ROUNDS_LIMIT}`);
    }
    config.maxRounds = value.maxRounds;
  }
  return config;
}

export function mergeFeatureConfig(globalConfig, sessionOverride) {
  const base = parseFeatureConfig(globalConfig ?? {}, DEFAULT_FEATURE_CONFIG);
  if (!isPlainObject(sessionOverride)) return base;
  return parseFeatureConfig(sessionOverride, base);
}

export function parseGlobalState(value) {
  if (!isPlainObject(value)) throw new TypeError('requirement_coach: global state must be an object');

  const preferred = value.preferredModel;
  let preferredModel = null;
  if (preferred !== null && preferred !== undefined) {
    if (!isPlainObject(preferred) || typeof preferred.provider !== 'string' || typeof preferred.model !== 'string') {
      throw new TypeError('requirement_coach: preferredModel must be null or {provider, model}');
    }
    const provider = preferred.provider.trim();
    const model = preferred.model.trim();
    if (!provider || !model) throw new TypeError('requirement_coach: preferredModel provider/model must not be empty');
    preferredModel = { provider, model };
  }

  const featureDefaults = value.featureDefaults === undefined
    ? { ...DEFAULT_FEATURE_CONFIG }
    : parseFeatureConfig(value.featureDefaults, DEFAULT_FEATURE_CONFIG);

  const rawSessions = value.sessionFeatures === undefined ? {} : value.sessionFeatures;
  if (!isPlainObject(rawSessions)) throw new TypeError('requirement_coach: sessionFeatures must be an object');
  const sessionFeatures = {};
  for (const [rawId, rawConfig] of Object.entries(rawSessions)) {
    if (!isPlainObject(rawConfig)) throw new TypeError('requirement_coach: session feature override must be an object');
    const id = normalizeSessionId(rawId);
    sessionFeatures[id] = parseFeatureConfig(rawConfig, DEFAULT_FEATURE_CONFIG);
  }

  return { preferredModel, featureDefaults, sessionFeatures };
}

function makeSchema(parse) {
  return {
    parse,
    safeParse(value) {
      try {
        return { success: true, data: parse(value) };
      } catch (error) {
        return { success: false, error };
      }
    },
  };
}

export const globalStateSchema = makeSchema(parseGlobalState);

export function parseHistoryRecord(value) {
  if (!isPlainObject(value)) throw new TypeError('requirement_coach: history record must be an object');
  if (typeof value.id !== 'string' || value.id === '') throw new TypeError('requirement_coach: history record id is required');
  if (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt)) {
    throw new TypeError('requirement_coach: history record createdAt must be a finite number');
  }
  if (typeof value.rawText !== 'string') throw new TypeError('requirement_coach: history record rawText is required');
  if (typeof value.title !== 'string') throw new TypeError('requirement_coach: history record title is required');
  if (!isPlainObject(value.result) || typeof value.result.prompt !== 'string' || value.result.prompt.trim() === '') {
    throw new TypeError('requirement_coach: history record result.prompt is required');
  }
  if (value.updatedAt !== undefined && (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt))) {
    throw new TypeError('requirement_coach: history record updatedAt must be a finite number');
  }
  if (value.rounds !== undefined) {
    if (!Array.isArray(value.rounds)) throw new TypeError('requirement_coach: history record rounds must be an array');
    value.rounds.forEach(parseHistoryRound);
  }
  return value;
}

export const historyRecordSchema = makeSchema(parseHistoryRecord);

export function parseHistoryRound(value) {
  if (!isPlainObject(value)) throw new TypeError('requirement_coach: history round must be an object');
  if (!Number.isInteger(value.round) || value.round < 1) throw new TypeError('requirement_coach: history round number is invalid');
  const kind = value.kind === undefined ? 'clarification' : value.kind;
  if (!['clarification', 'correction', 'reclarify'].includes(kind)) {
    throw new TypeError('requirement_coach: history round kind is invalid');
  }
  if (!Array.isArray(value.questions)) {
    throw new TypeError('requirement_coach: history round questions must be an array');
  }
  if (value.questions.length === 0 && kind === 'clarification') {
    throw new TypeError('requirement_coach: clarification round questions must be a non-empty array');
  }
  for (const question of value.questions) {
    if (!isPlainObject(question) || typeof question.question !== 'string') {
      throw new TypeError('requirement_coach: history round question is invalid');
    }
  }
  if (!Array.isArray(value.answers)) throw new TypeError('requirement_coach: history round answers must be an array');
  for (const answer of value.answers) {
    if (!isPlainObject(answer) || typeof answer.question !== 'string' || typeof answer.answer !== 'string') {
      throw new TypeError('requirement_coach: history round answer is invalid');
    }
  }
  if (!Array.isArray(value.skippedQuestions) || value.skippedQuestions.some((question) => typeof question !== 'string')) {
    throw new TypeError('requirement_coach: history round skippedQuestions must be a string array');
  }
  if (!ROUND_RESOLUTIONS.includes(value.resolution)) {
    throw new TypeError('requirement_coach: history round resolution is invalid');
  }
  return value;
}

export function parsePendingRecord(value) {
  if (!isPlainObject(value)) throw new TypeError('requirement_coach: pending record must be an object');
  if (typeof value.id !== 'string' || value.id === '') throw new TypeError('requirement_coach: pending id is required');
  if (typeof value.sessionId !== 'string') throw new TypeError('requirement_coach: pending sessionId is required');
  if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt)) {
    throw new TypeError('requirement_coach: pending updatedAt must be a finite number');
  }
  if (typeof value.rawText !== 'string') throw new TypeError('requirement_coach: pending rawText is required');
  if (!Number.isInteger(value.askedCount) || value.askedCount < 0) throw new TypeError('requirement_coach: pending askedCount is invalid');
  if (!Number.isInteger(value.roundsUsed) || value.roundsUsed < 0) throw new TypeError('requirement_coach: pending roundsUsed is invalid');
  if (!isPlainObject(value.result) || !Array.isArray(value.result.questions)) {
    throw new TypeError('requirement_coach: pending result.questions must be an array');
  }
  if (value.stage !== undefined && !['clarifying', 'confirming', 'blocked', 'ready'].includes(value.stage)) {
    throw new TypeError('requirement_coach: pending stage is invalid');
  }
  if (value.forceConfirm !== undefined && typeof value.forceConfirm !== 'boolean') {
    throw new TypeError('requirement_coach: pending forceConfirm must be a boolean');
  }
  if (value.candidate !== undefined) {
    if (!isPlainObject(value.candidate) || typeof value.candidate.prompt !== 'string' || value.candidate.prompt.trim() === '') {
      throw new TypeError('requirement_coach: pending candidate.prompt is required');
    }
    if (!Array.isArray(value.candidate.plan) || !Array.isArray(value.candidate.acceptance)) {
      throw new TypeError('requirement_coach: pending candidate plan and acceptance must be arrays');
    }
  }
  if (value.result.questions.length === 0) {
    if (!['confirming', 'blocked'].includes(value.stage)) {
      throw new TypeError('requirement_coach: pending without questions requires confirming or blocked stage');
    }
    if (!isPlainObject(value.candidate)) throw new TypeError('requirement_coach: pending candidate is required');
  }
  if (!Array.isArray(value.answers)) throw new TypeError('requirement_coach: pending answers must be an array');
  if (!Array.isArray(value.skippedQuestions)) throw new TypeError('requirement_coach: pending skippedQuestions must be an array');
  if (value.draftId !== undefined && (typeof value.draftId !== 'string' || value.draftId === '')) {
    throw new TypeError('requirement_coach: pending draftId must be a non-empty string');
  }
  if (value.createdAt !== undefined && (typeof value.createdAt !== 'number' || !Number.isFinite(value.createdAt))) {
    throw new TypeError('requirement_coach: pending createdAt must be a finite number');
  }
  if (value.rounds !== undefined) {
    if (!Array.isArray(value.rounds)) throw new TypeError('requirement_coach: pending rounds must be an array');
    value.rounds.forEach(parseHistoryRound);
  }
  return value;
}

export const pendingRecordSchema = makeSchema(parsePendingRecord);

/** Plain declaration matching DomainSpec; opened through ctx.storageDomain. */
export const DOMAIN_SPEC = {
  name: STORE_DOMAIN_NAME,
  version: STORE_VERSION,
  tables: {
    [HISTORY_TABLE]: { valueSchema: historyRecordSchema },
    [PENDING_TABLE]: { valueSchema: pendingRecordSchema },
  },
  global: {
    schema: globalStateSchema,
    initial: {
      preferredModel: null,
      featureDefaults: { ...DEFAULT_FEATURE_CONFIG },
      sessionFeatures: {},
    },
  },
};

export function buildHistoryRecord(input) {
  const result = input.result;
  return {
    version: HISTORY_VERSION,
    id: input.id,
    createdAt: input.createdAt,
    updatedAt: typeof input.updatedAt === 'number' ? input.updatedAt : input.createdAt,
    title: typeof result.title === 'string' && result.title.trim() ? result.title.trim() : '需求整理',
    rawText: input.rawText,
    clarifications: Array.isArray(input.clarifications) ? input.clarifications : [],
    provider: typeof input.provider === 'string' ? input.provider : '',
    model: typeof input.model === 'string' ? input.model : (typeof result.model === 'string' ? result.model : ''),
    result,
    rounds: Array.isArray(input.rounds) ? input.rounds : [],
  };
}

/** Store facade over one opened storage domain. Reads are synchronous; writes await durability. */
export class CoachStore {
  constructor(domain, options = {}) {
    this.domain = domain;
    this.table = domain.table(HISTORY_TABLE);
    this.pendingTable = domain.table(PENDING_TABLE);
    this.maxItems = Number.isInteger(options.maxItems) && options.maxItems > 0 ? options.maxItems : MAX_HISTORY_ITEMS;
  }

  getPreferences() {
    return parseGlobalState(this.domain.global.get());
  }

  getPreferredModel() {
    return this.getPreferences().preferredModel;
  }

  async setPreferredModel(model) {
    const normalized = model === null || model === undefined
      ? null
      : { provider: String(model.provider ?? '').trim(), model: String(model.model ?? '').trim() };
    if (normalized !== null && (!normalized.provider || !normalized.model)) {
      throw new TypeError('preferredModel requires provider and model');
    }
    const current = this.getPreferences();
    const next = parseGlobalState({ ...current, preferredModel: normalized });
    await this.domain.global.set(next);
    return { preferredModel: next.preferredModel };
  }

  getFeatureConfig(sessionId) {
    const current = this.getPreferences();
    const id = typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : null;
    const session = id ? current.sessionFeatures[id] ?? null : null;
    return { global: current.featureDefaults, session, effective: mergeFeatureConfig(current.featureDefaults, session) };
  }

  getPending(sessionId) {
    const key = typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : '__default__';
    const record = this.pendingTable.get(key);
    return record === undefined ? null : parsePendingRecord(record);
  }

  async savePending(sessionId, record) {
    const trimmed = typeof sessionId === 'string' ? sessionId.trim() : '';
    const key = trimmed || '__default__';
    const validated = parsePendingRecord({ ...record, id: key, sessionId: trimmed });
    await this.pendingTable.put(key, validated);
    if (this.pendingTable.size > MAX_PENDING_ITEMS) {
      const ordered = [...this.pendingTable.entries()].sort((left, right) => left[1].updatedAt - right[1].updatedAt);
      await this.pendingTable.deleteMany(ordered.slice(0, this.pendingTable.size - MAX_PENDING_ITEMS).map(([pendingKey]) => pendingKey));
    }
    return validated;
  }

  async clearPending(sessionId) {
    const key = typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : '__default__';
    return this.pendingTable.delete(key);
  }

  async setGlobalFeatureConfig(patch) {
    const current = this.getPreferences();
    const nextDefaults = parseFeatureConfig(patch, current.featureDefaults);
    const next = parseGlobalState({ ...current, featureDefaults: nextDefaults });
    await this.domain.global.set(next);
    return next.featureDefaults;
  }

  async setSessionFeatureConfig(sessionId, patch) {
    const id = normalizeSessionId(sessionId);
    const current = this.getPreferences();
    const inherited = mergeFeatureConfig(current.featureDefaults, current.sessionFeatures[id] ?? null);
    const merged = parseFeatureConfig(patch, inherited);
    const next = parseGlobalState({
      ...current,
      sessionFeatures: { ...current.sessionFeatures, [id]: merged },
    });
    await this.domain.global.set(next);
    return merged;
  }

  async resetSessionFeatureConfig(sessionId) {
    const id = normalizeSessionId(sessionId);
    const current = this.getPreferences();
    if (!Object.prototype.hasOwnProperty.call(current.sessionFeatures, id)) return false;
    const sessionFeatures = { ...current.sessionFeatures };
    delete sessionFeatures[id];
    const next = parseGlobalState({ ...current, sessionFeatures });
    await this.domain.global.set(next);
    return true;
  }

  listHistory() {
    const items = [];
    for (const [, value] of this.table.entries()) {
      items.push(parseHistoryRecord(value));
    }
    items.sort((left, right) => {
      const rightTime = right.updatedAt ?? right.createdAt;
      const leftTime = left.updatedAt ?? left.createdAt;
      if (rightTime !== leftTime) return rightTime - leftTime;
      return right.id.localeCompare(left.id);
    });
    return items;
  }

  getHistory(id) {
    const record = this.table.get(id);
    return record === undefined ? null : parseHistoryRecord(record);
  }

  async addHistory(record) {
    const validated = parseHistoryRecord(record);
    await this.table.put(validated.id, validated);
    await this.prune();
    return validated;
  }

  async prune() {
    if (this.table.size <= this.maxItems) return 0;
    const ordered = [...this.table.entries()].sort((left, right) => {
      const leftTime = left[1].updatedAt ?? left[1].createdAt;
      const rightTime = right[1].updatedAt ?? right[1].createdAt;
      return leftTime - rightTime;
    });
    const overflow = ordered.slice(0, this.table.size - this.maxItems).map(([key]) => key);
    return this.table.deleteMany(overflow);
  }

  async migrateLegacyHistory() {
    const legacy = [...this.table.entries()]
      .map(([key, value]) => ({ key, value }))
      .filter(({ value }) => isPlainObject(value) && value.version !== HISTORY_VERSION && !Array.isArray(value.rounds));
    if (legacy.length === 0) return 0;
    legacy.sort((left, right) => left.value.createdAt - right.value.createdAt);
    const windowMs = 2 * 60 * 60 * 1000;
    const groups = [];
    for (const item of legacy) {
      const current = groups[groups.length - 1];
      const previous = current ? current[current.length - 1] : null;
      if (previous
        && previous.value.rawText === item.value.rawText
        && item.value.createdAt - previous.value.createdAt >= 0
        && item.value.createdAt - previous.value.createdAt <= windowMs) {
        current.push(item);
      } else {
        groups.push([item]);
      }
    }
    let removed = 0;
    for (const group of groups) {
      const baseItem = group[group.length - 1];
      const base = baseItem.value;
      const rounds = [];
      for (let index = 0; index < group.length; index += 1) {
        const current = group[index].value;
        const questions = Array.isArray(current.result?.questions) ? current.result.questions : [];
        if (questions.length === 0) continue;
        if (index < group.length - 1) {
          const next = group[index + 1].value;
          const answers = Array.isArray(next.clarifications) ? next.clarifications : [];
          rounds.push({
            round: rounds.length + 1,
            questions,
            answers,
            skippedQuestions: [],
            resolution: 'answered',
          });
        } else {
          rounds.push({
            round: rounds.length + 1,
            questions,
            answers: [],
            skippedQuestions: [],
            resolution: 'open',
          });
        }
      }
      const migrated = parseHistoryRecord({
        ...base,
        version: HISTORY_VERSION,
        updatedAt: base.updatedAt ?? base.createdAt,
        rounds,
      });
      await this.table.put(baseItem.key, migrated);
      const obsoleteKeys = group.slice(0, -1).map((item) => item.key);
      if (obsoleteKeys.length > 0) {
        await this.table.deleteMany(obsoleteKeys);
        removed += obsoleteKeys.length;
      }
    }
    return removed;
  }

  async deleteHistory(id) {
    return this.table.delete(id);
  }

  async clearHistory() {
    const keys = [...this.table.keys()];
    if (keys.length === 0) return 0;
    return this.table.deleteMany(keys);
  }
}
