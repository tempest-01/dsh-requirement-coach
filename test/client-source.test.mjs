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
  ]) {
    assert.ok(source.includes(token), `missing client capability: ${token}`);
  }
});
