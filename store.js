export const STORE_DOMAIN_NAME = 'requirement_coach';
export const STORE_VERSION = 1;
export const HISTORY_TABLE = 'history';
export const MAX_HISTORY_ITEMS = 100;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseGlobalState(value) {
  if (!isPlainObject(value)) throw new TypeError('requirement_coach: global state must be an object');
  const preferred = value.preferredModel;
  if (preferred === null || preferred === undefined) return { preferredModel: null };
  if (!isPlainObject(preferred) || typeof preferred.provider !== 'string' || typeof preferred.model !== 'string') {
    throw new TypeError('requirement_coach: preferredModel must be null or {provider, model}');
  }
  const provider = preferred.provider.trim();
  const model = preferred.model.trim();
  if (!provider || !model) throw new TypeError('requirement_coach: preferredModel provider/model must not be empty');
  return { preferredModel: { provider, model } };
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
    initial: { preferredModel: null },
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
    const state = { preferredModel: normalized };
    parseGlobalState(state);
    await this.domain.global.set(state);
    return state;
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
