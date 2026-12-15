export const STORE_DOMAIN_NAME = 'requirement_coach';
export const STORE_VERSION = 1;
export const HISTORY_TABLE = 'history';
export const MAX_HISTORY_ITEMS = 100;
export const MAX_QUESTIONS_LIMIT = 9;

export const DEFAULT_FEATURE_CONFIG = Object.freeze({
  askOnFirstPass: true,
  maxQuestions: 3,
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
  return value;
}

export const historyRecordSchema = makeSchema(parseHistoryRecord);

/** Plain declaration matching DomainSpec; opened through ctx.storageDomain. */
export const DOMAIN_SPEC = {
  name: STORE_DOMAIN_NAME,
  version: STORE_VERSION,
  tables: {
    [HISTORY_TABLE]: { valueSchema: historyRecordSchema },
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
    version: STORE_VERSION,
    id: input.id,
    createdAt: input.createdAt,
    title: typeof result.title === 'string' && result.title.trim() ? result.title.trim() : '需求整理',
    rawText: input.rawText,
    clarifications: Array.isArray(input.clarifications) ? input.clarifications : [],
    provider: typeof input.provider === 'string' ? input.provider : '',
    model: typeof input.model === 'string' ? input.model : (typeof result.model === 'string' ? result.model : ''),
    result,
  };
}

/** Store facade over one opened storage domain. Reads are synchronous; writes await durability. */
export class CoachStore {
  constructor(domain, options = {}) {
    this.domain = domain;
    this.table = domain.table(HISTORY_TABLE);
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
      if (right.createdAt !== left.createdAt) return right.createdAt - left.createdAt;
      return right.id.localeCompare(left.id);
    });
    return items;
  }

  async addHistory(record) {
    const validated = parseHistoryRecord(record);
    await this.table.put(validated.id, validated);
    await this.prune();
    return validated;
  }

  async prune() {
    if (this.table.size <= this.maxItems) return 0;
    const ordered = [...this.table.entries()].sort((left, right) => left[1].createdAt - right[1].createdAt);
    const overflow = ordered.slice(0, this.table.size - this.maxItems).map(([key]) => key);
    return this.table.deleteMany(overflow);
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
