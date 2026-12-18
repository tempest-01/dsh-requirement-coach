import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8');

test('history detail references the declared selectedHistory variable', () => {
  assert.doesNotMatch(source, /\bhistorySelected\b(?!Id)/);
  assert.match(source, /if \(selectedHistory && selectedHistory\.result\) \{\s*const item = selectedHistory;/);
});

test('all visible translation keys used by t() exist in both dictionaries', () => {
  const keys = [...new Set([...source.matchAll(/\bt\('([^']+)'/g)].map((match) => match[1]))];
  const zhBlock = source.slice(source.indexOf('const ZH = {'), source.indexOf('const EN = {'));
  const enBlock = source.slice(source.indexOf('const EN = {'), source.indexOf('const CSS = `'));
  assert.ok(keys.length > 50);
  for (const key of keys) {
    assert.ok(zhBlock.includes(`'${key}':`), `missing zh key ${key}`);
    assert.ok(enBlock.includes(`'${key}':`), `missing en key ${key}`);
  }
});

test('client exposes global/session config controls and question option/skip/ignore interactions', () => {
  for (const token of [
    'function ConfigPanel',
    'askOnFirstPass',
    'questionMode',
    'maxQuestions',
    'maxQuestionsPerRound',
    'maxRounds',
    'requireClarity',
    "t('config.scope.global')",
    "t('config.scope.session')",
    "role: 'switch'",
    "onSkipQuestion",
    "onPickOption",
    "onFinishNow",
    "onDiscardAll",
    "finishNow: true",
    "discardAll: true",
    'onConfirmUnderstanding',
    'confirmUnderstanding: true',
    'acceptAssumptions: acceptAssumptions === true',
    'onReclarify',
    'reclarify: true',
    'onStartCorrection',
    'correctionText',
    'rejectedItems',
    'payload.rejectedItems = rejected',
    'collectRejectedItems',
    'toggleReject',
    'onToggleReject',
    'rc-assumption-blocking',
    'rc-source-badge',
    'rc-correction-card',
    'result.promptCore',
    'rc-secondary-card',
    'rc-fold-summary',
    'result.planFold',
    'result.acceptanceFold',
    'result.promptIncludesExtras',
    'displayPrompt',
    'onCopy: () => copyValue(result.prompt',
    'result.confirmTitle',
    'result.blockedTitle',
    'result.correctTitle',
    'questionDecision.',
    'queueHistoryResume',
    'history.continueCorrect',
    'resumeHistoryItem',
    'payload.forceConfirm = true',
    'pendingNeedsAction',
    'resumePending',
    'discardPending',
    'apiRequest(`pending${query}`',
    'apiRequest(`config${query}`',
    'retainedBy?.mainView',
    'draftId',
    'payload.draftId',
    'function ClarificationRounds',
    'history.rounds',
    'rc-rounds',
    'rc-options-list',
    'assumptionDrafts',
    'skippedAssumptions',
    'onAssumptionChange',
    'onToggleSkipAssumption',
    'rc-assumption-input',
    'rc-confirm-list',
    'onSubmitDecisions',
    'canSubmitDecisions',
    'submitDecisions',
    'confirmDecisions: true',
    'acceptedDefaults',
    'unconfirmedAssumptions',
    'collectAssumptionDecisions',
    'result.sourceConfirm',
    'result.assumptionUnchanged',
    'result.assumptionEdited',
    'result.assumptionSkipped',
    'result.skipAssumption',
    'result.unskipAssumption',
    'result.confirmContinue',
  ]) {
    assert.ok(source.includes(token), `missing client capability: ${token}`);
}

test('assumptions are editable inside the unified confirmation list instead of a separate card', () => {
  const start = source.indexOf('function ResultSections(props)');
  const end = source.indexOf('function HistoryList(props)');
  const resultSource = source.slice(start, end);
  assert.ok(!resultSource.includes("key: 'assumptions'"), 'separate assumptions card must not return');
  assert.ok(resultSource.includes("key: 'assumption-list'"), 'assumptions should live inside the confirmation card');
  assert.ok(resultSource.includes('onAssumptionChange'), 'assumption rows expose an inline edit handler');
  assert.ok(resultSource.includes('onToggleSkipAssumption'), 'assumption rows can be skipped explicitly');
  assert.ok(resultSource.includes('result.needAnswerSection'));
  assert.ok(resultSource.includes('result.defaultSection'));
  const zhBlock = source.slice(source.indexOf('const ZH = {'), source.indexOf('const EN = {'));
  const enBlock = source.slice(source.indexOf('const EN = {'), source.indexOf('const CSS = `'));
  for (const term of ['待核实的假设', '阻塞性假设', '非阻塞', '阻塞：不确认']) {
    assert.ok(!zhBlock.includes(term), `technical jargon leaked into zh UI: ${term}`);
  }
  for (const term of ['Assumptions to verify', 'Blocking assumptions', 'Non-blocking assumptions']) {
    assert.ok(!enBlock.includes(term), `technical jargon leaked into en UI: ${term}`);
  }
});
});

test('result sections keep correction after questions and plan/acceptance before the prompt card', () => {
  const start = source.indexOf('function ResultSections(props)');
  const end = source.indexOf('function HistoryList(props)');
  const resultSource = source.slice(start, end);
  const questionsIdx = resultSource.indexOf("sections.push(h('div', { key: 'questions'");
  const correctionIdx = resultSource.indexOf('if (correctionCard) sections.push(correctionCard);');
  const secondaryPushIdx = resultSource.indexOf('sections.push(secondaryCard);');
  const promptPushIdx = resultSource.indexOf('sections.push(promptCard);');
  const footerIdx = resultSource.indexOf("key: 'correct-footer'");
  const attributionIdx = resultSource.indexOf("key: 'attribution'");
  assert.ok(questionsIdx > 0, 'questions card push missing');
  assert.ok(correctionIdx > questionsIdx, 'correction panel must render after questions card');
  assert.ok(secondaryPushIdx > 0 && promptPushIdx > secondaryPushIdx, 'secondary card must render before prompt card');
  assert.ok(footerIdx > promptPushIdx, 'footer correction action must render after prompt card');
  assert.ok(attributionIdx > footerIdx, 'attribution must remain last');
});
