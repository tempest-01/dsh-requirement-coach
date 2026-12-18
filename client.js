window.__ModuleLoader__.load({
  id: '@local/dsh-requirement-coach',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;

    const NAMESPACE = 'requirementCoach';
    const MAX_INPUT = 6000;
    const MAX_ANSWER = 1000;
    const API_BASE = 'api/dsh-requirement-coach/';
    const JSON_HEADERS = { 'content-type': 'application/json', accept: 'application/json' };

    const ZH = {
      'trigger.label': '需求整形',
      'trigger.title': '把零散想法整理成清晰提示词与执行方案',
      'dialog.title': '需求整形',
      'dialog.subtitle': '把零散的想法整理成模型更容易理解的结构化提示词，同时规划执行步骤。',
      'dialog.close': '关闭',
      'tabs.generate': '生成提示词',
      'tabs.history': '历史记录',
      'input.label': '你的原始需求',
      'input.placeholder': '不用先组织语言，像聊天一样写下你想做什么、卡在哪里、希望得到什么结果……',
      'input.hint': '写得不完整也没关系。没提到的信息会先按默认处理或列为你确认，不会当成你明确说过的事实。',
      'input.hintResult': '修改原始需求会清空当前整理结果，需要重新生成。',
      'input.count': '{count} / {max}',
      'model.label': '生成模型',
      'model.followSession': '跟随当前会话（{model}）',
      'model.followSessionUnknown': '跟随当前会话（默认模型）',
      'model.loading': '正在读取可用模型…',
      'model.loadError': '模型列表读取失败，将使用当前会话模型。',
      'model.hint': '默认跟随当前会话模型；切换后会记住你的选择。',
      'model.saveError': '已切换本次使用的模型，但偏好未能保存。',
      'action.generate': '生成提示词与方案',
      'action.generating': '正在梳理…',
      'action.generateAgain': '重新生成',
      'action.generateWithAnswers': '带入回答，重新生成',
      'action.copy': '复制提示词',
      'action.copied': '已复制',
      'action.fill': '填入输入框',
      'action.retry': '重试',
      'action.refresh': '刷新',
      'loading.title': '正在梳理需求并规划方案…',
      'loading.hint': '需要几秒钟，请保持此窗口打开。',
      'result.understanding': '需求理解',
      'result.goal': '核心目标',
      'result.stated': '你已明确说出的要点',
      'result.assumptions': '模型暂定处理',
      'result.assumptionsHint': '以下内容是模型让需求先继续往下走的默认处理，不是你的原话。',
      'result.assumptionBlocking': '关键默认',
      'result.assumptionNonBlocking': '默认处理',
      'result.assumptionImpact': '影响：{text}',
      'result.assumptionFallback': '临时处理：{text}',
      'result.sourceRaw': '来自原始需求',
      'result.sourceAnswer': '来自第 {round} 轮第 {question} 题回答',
      'result.sourceCorrection': '来自你的纠错',
      'result.sourceConfirm': '来自你确认的默认处理',
      'result.sourceUnknown': '来源不可核对',
      'result.sourceLabel': '来源',
      'result.questions': '需要你确认',
      'result.questionsHint': '直接选择、填写或修改下面的内容；确认后会按你的填写继续。',
      'result.questionsClear': '关键信息已经足够，可以直接使用下方的提示词。',
      'result.needAnswerSection': '需要你补充的信息',
      'result.defaultSection': '模型暂定这样处理',
      'result.assumptionEditAria': '修改这一项的默认处理',
      'result.assumptionEdited': '已修改；确认后按你填写的内容更新',
      'result.assumptionSkipped': '已先跳过；继续时会保留为未确认假设',
      'result.assumptionUnchanged': '模型暂定处理，可直接修改；不改即按此继续',
      'result.skipAssumption': '先跳过',
      'result.unskipAssumption': '恢复按此默认',
      'result.confirmContinue': '确认并继续',
      'result.questionWhy': '为什么问：{why}',
      'result.answerPlaceholder': '写下你的回答（可跳过）',
      'result.answerAria': '第 {index} 个澄清问题的回答',
      'result.prompt': '结构化提示词',
      'result.plan': '初步执行方案',
      'result.planHint': '按步骤推进；遇到待确认事项，先确认再执行。',
      'result.planHintPending': '部分步骤依赖上面尚未确认的问题；建议先确认再执行。',
      'result.planEmpty': '暂时没有可执行的步骤，请先确认上面的问题后重新生成。',
      'result.acceptance': '验收标准',
      'result.planFold': '初步执行方案（{count} 步）',
      'result.acceptanceFold': '验收标准（{count} 条）',
      'result.promptIncludesExtras': '复制与填入已包含：执行步骤 {plan} 步、验收标准 {acceptance} 条',
      'result.generatedBy': '由 {model} 生成，请核对事实与假设后再使用。',
      'result.generatedByUnknown': '内容由模型生成，请核对事实与假设后再使用。',
      'history.title': '历史提示词',
      'history.subtitle': '查看、复制或删除之前生成的提示词与方案。',
      'history.searchPlaceholder': '搜索标题、原始需求、提示词或模型…',
      'history.loading': '正在读取历史记录…',
      'history.emptyTitle': '还没有历史记录',
      'history.empty': '在对话输入框左侧点击「需求整形」生成第一条提示词后，会自动保存在这里。',
      'history.searchEmpty': '没有匹配的历史记录。',
      'history.count': '共 {count} 条',
      'history.back': '返回列表',
      'history.delete': '删除',
      'history.deleteTitle': '删除这条提示词？',
      'history.deleteConfirm': '确认删除',
      'history.deleteCancel': '取消',
      'history.deleted': '已删除该条历史记录。',
      'history.clear': '清空历史',
      'history.clearConfirmTitle': '清空全部历史记录？',
      'history.clearConfirmBody': '此操作不可撤销，将删除全部 {count} 条历史记录。',
      'history.clearConfirm': '确认清空',
      'history.cleared': '历史记录已清空。',
      'history.original': '原始需求',
      'history.rounds': '澄清过程（{count} 轮）',
      'history.round': '第 {round} 轮',
      'history.roundAnswered': '回答',
      'history.roundSkipped': '已跳过',
      'history.roundUnanswered': '未回答',
      'history.roundWhy': '提问原因',
      'history.roundResolution.open': '待回答',
      'history.roundResolution.answered': '已按回答继续',
      'history.roundResolution.finishNow': '按当前回答直接生成',
      'history.roundResolution.discardAll': '忽略全部问答',
      'history.roundResolution.regenerated': '重新生成',
      'history.roundResolution.resolved': '已解决',
      'history.roundResolution.corrected': '已被纠错替代',
      'history.roundKind.clarification': '自动澄清',
      'history.roundKind.correction': '你的纠错',
      'history.roundKind.reclarify': '继续澄清',
      'history.roundCorrection': '你的纠正：{text}',
      'history.roundRejected': '标记有误：{text}',
      'history.continueCorrect': '纠正理解，继续澄清',
      'history.open': '查看提示词与方案',
      'history.loadError': '无法读取历史记录：{message}',
      'history.actionFailed': '操作失败：{message}',
      'history.countBadge': '{count}',
      'page.title': '需求整形',
      'page.subtitle': '历史提示词与方案管理',
      'page.backToChat': '返回对话',
      'page.noSelection': '从左侧选择一条记录，查看完整提示词与方案。',
      'page.footNote': '历史记录保存在本机 DSH 存储中。生成新的提示词后会自动出现在这里。',
      'error.empty': '请先写下你的需求，再开始整理。',
      'error.tooLong': '原始需求最多 {max} 字，请精简后重试。',
      'error.network': '无法连接到需求整形服务，请确认插件已启用后重试。',
      'error.http': '请求失败（HTTP {status}）。',
      'error.invalidResponse': '服务返回了不完整的结果，请重试。',
      'error.fillUnavailable': '当前输入框不支持写入，请先复制提示词，再手动粘贴。',
      'error.copyFailed': '复制失败，请手动选中提示词复制。',
      'notice.filled': '已填入输入框，请检查后发送。',
      'footer.tip': '提示词只会在你点击“填入输入框”后进入草稿，不会自动发送。',
      'tabs.config': '配置',
      'result.clarifyTitle': '还差一点信息，暂未生成提示词',
      'result.clarifyHint': '请在下面的确认单里选择、填写或修改；填完点「确认并继续」，也可以跳过单项或直接按当前填写完成。',
      'result.optionsLabel': '可选回答',
      'result.optionsHint': '点选一个选项，或直接在下方输入自己的回答。',
      'result.skipQuestion': '跳过此题',
      'result.skippedQuestion': '已跳过（点击恢复）',
      'result.finishNow': '按当前填写直接完成（不再追问）',
      'result.discardAll': '忽略全部问答，按当前默认继续',
      'result.confirmTitle': '请确认模型的理解',
      'result.confirmHint': '请检查下面的确认项，可直接修改；确认后才会采用最终提示词、方案与验收标准。',
      'result.confirmYes': '确认并继续',
      'result.confirmNo': '理解有误，纠正并重新澄清',
      'result.blockedTitle': '还有关键信息没确认',
      'result.blockedHint': '还有 {count} 项关键信息暂未确认，现在生成可能偏掉。可以在下方直接修改后确认，或先继续澄清一轮。',
      'result.reclarify': '继续澄清一轮',
      'result.acceptAssumptions': '按当前默认确认并继续',
      'result.correctTitle': '纠正模型的理解',
      'result.correctHint': '说明哪里理解错了或补充真实情况；也可以先点已确认条目上的「有误」。默认处理可直接在上方确认单里修改。提交后会用同一草稿重新梳理。',
      'result.correctPlaceholder': '例如：预算不是 3 万而是 8 万；实际只需要 Windows，不需要移动端……',
      'result.correctSubmit': '提交纠正并重新澄清',
      'result.correctCancel': '取消',
      'result.rejectItem': '有误',
      'result.rejectSelected': '已标记有误',
      'result.questionDecision': '本轮未提问：{reason}',
      'questionDecision.user_discard_all': '你选择了忽略全部问答直接生成',
      'questionDecision.user_finish_now': '你选择了按当前回答直接生成',
      'questionDecision.blocking_assumptions_unresolved': '仍有重要信息需要确认',
      'questionDecision.user_confirmed_defaults': '你已确认当前默认处理',
      'questionDecision.first_pass_disabled': '首次整形不允许提问（配置覆盖）',
      'questionDecision.mode_off': '提问强度已关闭',
      'questionDecision.total_limit': '累计提问题数已用完',
      'questionDecision.round_limit': '提问轮次已用完',
      'questionDecision.no_budget': '当前没有可用提问预算',
      'questionDecision.no_key_ambiguity': '模型判断没有需要澄清的关键歧义',
      'pending.title': '有上次未完成的澄清',
      'pending.desc': '「{text}」还有 {count} 个问题待回答，可继续上次澄清。',
      'pending.confirmDesc': '「{text}」还有需要你确认或修改的内容，可继续上次流程。',
      'pending.resume': '继续上次澄清',
      'pending.discard': '丢弃',
      'result.questionProgress': '已提问 {asked} / {max} 个 · 已用 {rounds} / {maxRounds} 轮 · 本轮最多 {perRound} 个',
      'result.budgetRemaining': '还可追问 {remaining} 个',
      'result.clarifyStage': '澄清阶段',
      'action.continueClarify': '带入回答，继续梳理',
      'action.continueSkip': '跳过已选问题，继续梳理',
      'action.regenerateClarify': '继续梳理',
      'action.confirming': '正在确认…',
      'toast.confirmed': '已确认理解并采用最终结果。',
      'config.title': '生成与提问配置',
      'config.subtitle': '控制模型能否提问、问题选项、题量上限与生成提示词的时机。',
      'config.scope.label': '配置范围',
      'config.scope.global': '全局默认',
      'config.scope.session': '当前会话',
      'config.scope.noSession': '当前未识别到会话，仅显示全局配置。',
      'config.scope.sessionInherited': '当前会话正在跟随全局默认。修改任一项后会创建会话覆盖。',
      'config.scope.sessionOverride': '当前会话已使用独立覆盖配置。',
      'config.inherit': '恢复跟随全局',
      'config.saved': '配置已保存并立即生效。',
      'config.saving': '正在保存…',
      'config.loading': '正在读取配置…',
      'config.loadError': '无法读取配置：{message}',
      'config.saveError': '保存配置失败：{message}',
      'config.askFirst.label': '首次整形允许提问',
      'config.askFirst.desc': '关闭后，首次整形强制不提问并直接输出结果（覆盖提问强度）；仍可在结果页点「纠正理解」重新澄清。',
      'config.questionMode.label': '提问强度',
      'config.questionMode.desc': '对自动澄清生效。智能：按复杂度自行决定题数；强制用满：每轮必须问满额度；关闭：不再自动提问。「纠正理解／继续澄清」由用户主动触发，单轮仍受每轮题数上限。',
      'config.questionMode.smart': '智能控题（默认）',
      'config.questionMode.max': '强制用满提问额度',
      'config.questionMode.off': '关闭提问',
      'config.maxQuestions.label': '最多提问问题数（累计）',
      'config.maxQuestions.desc': '模型按需求复杂度在 0 到上限之间自动决定；简单需求可以一题不问。设为 0 表示完全不提问。',
      'config.maxQuestions.unit': '{count} 个',
      'config.maxPerRound.label': '每轮最多提问数',
      'config.maxPerRound.desc': '限制单轮问题数量，避免一次抛出太多问题。',
      'config.maxRounds.label': '最多提问轮次',
      'config.maxRounds.desc': '模型最多在几轮生成中提问；达到后不再追问，只生成最终内容。',
      'config.maxRounds.unit': '{count} 轮',
      'config.requireClarity.label': '理解确认前不生成提示词',
      'config.requireClarity.desc': '开启后，有需要确认的内容时先停在确认单；即使没有提问也等你确认。只有你点「确认并继续」或选择直接生成／忽略后才输出最终提示词与方案。',
      'config.scopeNote': '全局默认作用于所有未设置会话覆盖的会话；会话覆盖只影响当前会话，保存后立即生效。',
      'config.globalSummary': '全局默认：首次提问 {ask} · 强度 {mode} · 累计 {max} 题 / 每轮 {perRound} 题 / 最多 {rounds} 轮 · 确认前不生成 {gate}',
      'config.sessionSummary': '当前会话：{summary}',
      'config.inheritedState': '跟随全局',
      'config.overrideState': '会话覆盖中',
      'common.on': '开',
      'common.off': '关',
    };

    const EN = {
      'trigger.label': 'Shape request',
      'trigger.title': 'Turn rough thoughts into a clear prompt and an actionable plan',
      'dialog.title': 'Shape your request',
      'dialog.subtitle': 'Turn rough thoughts into a structured prompt a model can follow, and map out the steps to get there.',
      'dialog.close': 'Close',
      'tabs.generate': 'Generate',
      'tabs.history': 'History',
      'input.label': 'Your rough request',
      'input.placeholder': 'Write it the way you would explain it to a colleague: what you want, where you are stuck, and what a good result looks like…',
      'input.hint': 'It does not need to be complete. Missing details become items for you to confirm or model defaults, never facts you explicitly stated.',
      'input.hintResult': 'Editing the rough request clears the current result; generate again afterwards.',
      'input.count': '{count} / {max}',
      'model.label': 'Generation model',
      'model.followSession': 'Follow current session ({model})',
      'model.followSessionUnknown': 'Follow current session (default model)',
      'model.loading': 'Loading available models…',
      'model.loadError': 'Could not load the model list; the current session model will be used.',
      'model.hint': 'Follows the current session by default; your choice is remembered.',
      'model.saveError': 'Switched the model for this use, but the preference could not be saved.',
      'action.generate': 'Generate prompt and plan',
      'action.generating': 'Shaping…',
      'action.generateAgain': 'Generate again',
      'action.generateWithAnswers': 'Regenerate with answers',
      'action.copy': 'Copy prompt',
      'action.copied': 'Copied',
      'action.fill': 'Insert into composer',
      'action.retry': 'Retry',
      'action.refresh': 'Refresh',
      'loading.title': 'Clarifying the request and drafting a plan…',
      'loading.hint': 'This takes a few seconds. Keep this window open.',
      'result.understanding': 'What I understood',
      'result.goal': 'Core goal',
      'result.stated': 'What you explicitly said',
      'result.assumptions': 'Model defaults',
      'result.assumptionsHint': 'The model chose these defaults to keep your request moving. They are not your words.',
      'result.assumptionBlocking': 'Key default',
      'result.assumptionNonBlocking': 'Default',
      'result.assumptionImpact': 'Impact: {text}',
      'result.assumptionFallback': 'Temporary handling: {text}',
      'result.sourceRaw': 'From original request',
      'result.sourceAnswer': 'From round {round}, answer {question}',
      'result.sourceCorrection': 'From your correction',
      'result.sourceConfirm': 'From a default you confirmed',
      'result.sourceUnknown': 'Unverifiable source',
      'result.sourceLabel': 'Source',
      'result.questions': 'Needs your confirmation',
      'result.questionsHint': 'Choose, fill in or edit the items below. Continue will use your entries.',
      'result.questionsClear': 'There is enough to work with. Use the prompt below.',
      'result.needAnswerSection': 'Information we still need from you',
      'result.defaultSection': 'How the model plans to proceed',
      'result.assumptionEditAria': 'Edit this default',
      'result.assumptionEdited': 'Edited; confirming will update the result with your value',
      'result.assumptionSkipped': 'Skipped for now; it stays an unconfirmed assumption',
      'result.assumptionUnchanged': 'Model default. You can edit it; leaving it unchanged accepts this value.',
      'result.skipAssumption': 'Skip for now',
      'result.unskipAssumption': 'Restore this default',
      'result.confirmContinue': 'Confirm and continue',
      'result.questionWhy': 'Why it matters: {why}',
      'result.answerPlaceholder': 'Type your answer (optional)',
      'result.answerAria': 'Answer to clarification question {index}',
      'result.prompt': 'Structured prompt',
      'result.plan': 'Suggested plan',
      'result.planHint': 'Work through the steps; confirm open questions before acting on them.',
      'result.planHintPending': 'Some steps depend on unanswered questions above. Confirm those first.',
      'result.planEmpty': 'No actionable steps yet. Confirm the questions above and generate again.',
      'result.acceptance': 'Acceptance criteria',
      'result.planFold': 'Suggested plan ({count} steps)',
      'result.acceptanceFold': 'Acceptance criteria ({count})',
      'result.promptIncludesExtras': 'Copy and insert include {plan} execution steps and {acceptance} acceptance criteria',
      'result.generatedBy': 'Generated by {model}. Check facts and assumptions before use.',
      'result.generatedByUnknown': 'Generated by a model. Check facts and assumptions before use.',
      'history.title': 'Prompt history',
      'history.subtitle': 'Review, copy, or remove prompts and plans you generated earlier.',
      'history.searchPlaceholder': 'Search titles, requests, prompts, or models…',
      'history.loading': 'Loading history…',
      'history.emptyTitle': 'No history yet',
      'history.empty': 'Generate your first prompt from “Shape request” in the conversation composer, and it will be saved here automatically.',
      'history.searchEmpty': 'No matching history entries.',
      'history.count': '{count} saved',
      'history.back': 'Back to list',
      'history.delete': 'Delete',
      'history.deleteTitle': 'Delete this prompt?',
      'history.deleteConfirm': 'Delete',
      'history.deleteCancel': 'Cancel',
      'history.deleted': 'History entry deleted.',
      'history.clear': 'Clear history',
      'history.clearConfirmTitle': 'Clear all history?',
      'history.clearConfirmBody': 'This cannot be undone. All {count} saved entries will be removed.',
      'history.clearConfirm': 'Clear all',
      'history.cleared': 'History cleared.',
      'history.original': 'Original request',
      'history.rounds': 'Clarification trail ({count} rounds)',
      'history.round': 'Round {round}',
      'history.roundAnswered': 'Answer',
      'history.roundSkipped': 'Skipped',
      'history.roundUnanswered': 'Unanswered',
      'history.roundWhy': 'Why asked',
      'history.roundResolution.open': 'Awaiting answer',
      'history.roundResolution.answered': 'Continued with answers',
      'history.roundResolution.finishNow': 'Generated from current answers',
      'history.roundResolution.discardAll': 'Ignored all answers',
      'history.roundResolution.regenerated': 'Regenerated',
      'history.roundResolution.resolved': 'Resolved',
      'history.roundResolution.corrected': 'Replaced by a correction',
      'history.roundKind.clarification': 'Auto clarification',
      'history.roundKind.correction': 'Your correction',
      'history.roundKind.reclarify': 'Continue clarifying',
      'history.roundCorrection': 'Your correction: {text}',
      'history.roundRejected': 'Marked wrong: {text}',
      'history.continueCorrect': 'Correct understanding and continue',
      'history.open': 'View prompt and plan',
      'history.loadError': 'Could not load history: {message}',
      'history.actionFailed': 'Action failed: {message}',
      'history.countBadge': '{count}',
      'page.title': 'Requirement coach',
      'page.subtitle': 'Saved prompts and plans',
      'page.backToChat': 'Back to chat',
      'page.noSelection': 'Choose an entry on the left to view its prompt and plan.',
      'page.footNote': 'History is stored in local DSH storage. New prompts appear here automatically.',
      'error.empty': 'Write your request first.',
      'error.tooLong': 'Keep the rough request under {max} characters.',
      'error.network': 'Could not reach the requirement coach service. Check that the plugin is enabled and retry.',
      'error.http': 'Request failed (HTTP {status}).',
      'error.invalidResponse': 'The service returned an incomplete result. Please retry.',
      'error.fillUnavailable': 'This composer does not accept a programmatic draft. Copy the prompt and paste it manually.',
      'error.copyFailed': 'Copy failed. Select the prompt and copy it manually.',
      'notice.filled': 'Inserted into the composer. Review before sending.',
      'footer.tip': 'The prompt enters your draft only after you click “Insert into composer”. It is never sent automatically.',
      'tabs.config': 'Config',
      'result.clarifyTitle': 'A few details are still unclear — no prompt yet',
      'result.clarifyHint': 'Choose, fill in or edit the items below, then click “Confirm and continue”. You can also skip an item or finish from the current entries.',
      'result.optionsLabel': 'Suggested answers',
      'result.optionsHint': 'Pick an option, or type your own answer below.',
      'result.skipQuestion': 'Skip this question',
      'result.skippedQuestion': 'Skipped (click to restore)',
      'result.finishNow': 'Finish with current entries (no more questions)',
      'result.discardAll': 'Ignore all answers and use current defaults',
      'result.confirmTitle': 'Confirm what the model understood',
      'result.confirmHint': 'Review the items below and edit anything that is wrong. The final result is released after you confirm.',
      'result.confirmYes': 'Confirm and continue',
      'result.confirmNo': 'Something is wrong — correct and clarify',
      'result.blockedTitle': 'Some key details still need your confirmation',
      'result.blockedHint': '{count} key item(s) are not settled yet, so generating now may drift. Edit them below and confirm, or continue clarifying one more round.',
      'result.reclarify': 'Clarify one more round',
      'result.acceptAssumptions': 'Confirm current defaults and continue',
      'result.correctTitle': 'Correct the model’s understanding',
      'result.correctHint': 'Explain what is wrong or add the real facts, or mark confirmed items “wrong” above. Edit model defaults directly in the confirmation list. The same draft will be re-shaped.',
      'result.correctPlaceholder': 'For example: the budget is 80k, not 30k; only Windows is needed, not mobile…',
      'result.correctSubmit': 'Submit correction and clarify again',
      'result.correctCancel': 'Cancel',
      'result.rejectItem': 'Wrong',
      'result.rejectSelected': 'Marked wrong',
      'result.questionDecision': 'No questions this round: {reason}',
      'questionDecision.user_discard_all': 'You chose to ignore all answers and generate',
      'questionDecision.user_finish_now': 'You chose to generate with current answers',
      'questionDecision.blocking_assumptions_unresolved': 'Some important details still need confirmation',
      'questionDecision.user_confirmed_defaults': 'You confirmed the current defaults',
      'questionDecision.first_pass_disabled': 'First-pass questions are disabled in settings',
      'questionDecision.mode_off': 'Question intensity is off',
      'questionDecision.total_limit': 'The cumulative question limit is exhausted',
      'questionDecision.round_limit': 'The question round limit is exhausted',
      'questionDecision.no_budget': 'No question budget is available',
      'questionDecision.no_key_ambiguity': 'The model found no key ambiguity to clarify',
      'pending.title': 'Unfinished clarification from last time',
      'pending.desc': '“{text}” still has {count} unanswered questions. Continue where you left off.',
      'pending.confirmDesc': '“{text}” still has items for you to confirm or edit. Continue where you left off.',
      'pending.resume': 'Continue last clarification',
      'pending.discard': 'Discard',
      'result.questionProgress': '{asked} of {max} questions · {rounds} of {maxRounds} rounds · up to {perRound} this round',
      'result.budgetRemaining': '{remaining} remaining',
      'result.clarifyStage': 'Clarification stage',
      'action.continueClarify': 'Continue with answers',
      'action.continueSkip': 'Continue with skipped questions',
      'action.regenerateClarify': 'Continue shaping',
      'action.confirming': 'Confirming…',
      'toast.confirmed': 'Understanding confirmed; final result adopted.',
      'config.title': 'Generation and questioning',
      'config.subtitle': 'Control whether the model may ask, question options, question limits, and when a prompt is generated.',
      'config.scope.label': 'Scope',
      'config.scope.global': 'Global defaults',
      'config.scope.session': 'This session',
      'config.scope.noSession': 'No active session detected; showing global settings only.',
      'config.scope.sessionInherited': 'This session follows the global defaults. Changing any value creates a session override.',
      'config.scope.sessionOverride': 'This session uses its own overrides.',
      'config.inherit': 'Follow global defaults again',
      'config.saved': 'Settings saved and applied immediately.',
      'config.saving': 'Saving…',
      'config.loading': 'Loading settings…',
      'config.loadError': 'Could not load settings: {message}',
      'config.saveError': 'Could not save settings: {message}',
      'config.askFirst.label': 'Allow questions on first pass',
      'config.askFirst.desc': 'When off, the first shaping pass forces zero questions and outputs a result directly (overrides intensity). You can still use “Correct understanding” to clarify again.',
      'config.questionMode.label': 'Question intensity',
      'config.questionMode.desc': 'Applies to automatic clarification. Smart chooses by complexity; Force full requires the round budget to be used; Off disables automatic questions. User-triggered correction or extra clarification still uses one round capped by the per-round limit.',
      'config.questionMode.smart': 'Smart (default)',
      'config.questionMode.max': 'Force full question budget',
      'config.questionMode.off': 'Disable questions',
      'config.maxQuestions.label': 'Maximum questions (cumulative)',
      'config.maxQuestions.desc': 'The model chooses 0 to this limit based on complexity; simple requests may ask nothing. 0 disables questions.',
      'config.maxQuestions.unit': '{count}',
      'config.maxPerRound.label': 'Maximum questions per round',
      'config.maxPerRound.desc': 'Caps how many questions one round may ask so the model does not dump too many at once.',
      'config.maxRounds.label': 'Maximum question rounds',
      'config.maxRounds.desc': 'How many generation rounds may ask questions; once reached the model only produces the final content.',
      'config.maxRounds.unit': '{count}',
      'config.requireClarity.label': 'No prompt until doubts are resolved',
      'config.requireClarity.desc': 'When on, the flow stops at the confirmation list whenever anything still needs your input, even with zero questions. The final prompt and plan are released only after you click “Confirm and continue” or explicitly choose generate/ignore now.',
      'config.scopeNote': 'Global defaults apply to sessions without overrides; session overrides affect only that session and apply immediately.',
      'config.globalSummary': 'Global: first-pass questions {ask} · mode {mode} · total {max} / per round {perRound} / rounds {rounds} · clarify gate {gate}',
      'config.sessionSummary': 'This session: {summary}',
      'config.inheritedState': 'Following global',
      'config.overrideState': 'Session override active',
      'common.on': 'On',
      'common.off': 'Off',
    };

    const CSS = `
.rc-trigger{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 8px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;line-height:1;cursor:pointer;white-space:nowrap;transition:background-color .12s ease;}
.rc-trigger:hover{background:var(--dsw-alias-interactive-bg-hover);}
.rc-trigger:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
.rc-trigger svg{color:var(--dsw-alias-brand-primary);flex:none;}
.rc-overlay{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--dsw-alias-bg-mask-1);}
.rc-dialog{box-sizing:border-box;display:flex;flex-direction:column;width:min(800px,100%);max-height:min(88dvh,840px);border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 20px 60px var(--dsw-alias-bg-mask-drop);overflow:hidden;outline:none;}
.rc-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:18px 22px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);}
.rc-title{margin:0;font-size:17px;font-weight:600;line-height:1.4;}
.rc-subtitle{margin:4px 0 0;font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);}
.rc-close{flex:none;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;}
.rc-close:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}
.rc-close:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
.rc-body{padding:14px 22px 22px;overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:14px;}
.rc-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l1);padding-bottom:2px;}
.rc-tab{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border:0;border-radius:8px 8px 0 0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;font-weight:500;cursor:pointer;position:relative;}
.rc-tab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}
.rc-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;}
.rc-tab-active{color:var(--dsw-alias-label-primary);}
.rc-tab-active::after{content:"";position:absolute;left:10px;right:10px;bottom:-3px;height:2px;border-radius:2px;background:var(--dsw-alias-brand-primary);}
.rc-tab-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--dsw-alias-button-ghost-active-fill);color:var(--dsw-alias-brand-primary);font-size:11px;line-height:1;font-variant-numeric:tabular-nums;box-sizing:border-box;}
.rc-label{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 6px;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary);}
.rc-count{font-size:11.5px;font-weight:400;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap;}
.rc-textarea{box-sizing:border-box;display:block;width:100%;min-height:96px;max-height:220px;resize:vertical;padding:11px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13.5px;line-height:1.65;outline:none;}
.rc-textarea::placeholder{color:var(--dsw-alias-label-tertiary);}
.rc-textarea:focus{border-color:var(--dsw-alias-brand-primary);outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px;}
.rc-textarea:disabled{opacity:.65;cursor:not-allowed;}
.rc-hint{margin:6px 0 0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-model-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);}
.rc-model-label{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);flex:none;}
.rc-select{height:32px;max-width:100%;padding:0 28px 0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.2;cursor:pointer;outline:none;}
.rc-select:focus-visible{border-color:var(--dsw-alias-brand-primary);outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px;}
.rc-select:disabled{opacity:.6;cursor:not-allowed;}
.rc-model-status,.rc-model-hint{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary);}
.rc-model-error{font-size:12px;line-height:1.5;color:var(--dsw-alias-state-error-primary);}
.rc-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px;}
.rc-head-actions{margin-top:0;}
.rc-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;font-weight:500;line-height:1;cursor:pointer;white-space:nowrap;}
.rc-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);}
.rc-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
.rc-btn:disabled{opacity:.5;cursor:not-allowed;}
.rc-btn-primary{background:var(--dsw-alias-button-primary-fill);border-color:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-inverted);}
.rc-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover);border-color:var(--dsw-alias-button-primary-hover);}
.rc-btn-small{height:29px;padding:0 10px;font-size:12px;border-radius:8px;}
.rc-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);background:transparent;}
.rc-btn-danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger);}
.rc-status{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font-size:13px;line-height:1.6;}
.rc-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);}
.rc-error-text{flex:1;min-width:0;overflow-wrap:anywhere;}
.rc-loading-title{font-weight:600;}
.rc-loading-hint{margin-top:2px;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-spinner{flex:none;width:16px;height:16px;margin-top:2px;border-radius:50%;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);animation:rc-spin .8s linear infinite;}
@keyframes rc-spin{to{transform:rotate(360deg);}}
@media (prefers-reduced-motion:reduce){.rc-spinner{animation:none;}}
.rc-result{display:flex;flex-direction:column;gap:14px;}
.rc-card{padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2);}
.rc-card h3,.rc-section-title{margin:0 0 8px;font-size:13.5px;font-weight:600;line-height:1.5;}
.rc-subhint{margin:-2px 0 8px;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-p{margin:0;font-size:13.5px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;}
.rc-goal{display:flex;gap:8px;margin-top:8px;font-size:13px;line-height:1.65;}
.rc-goal b{flex:none;color:var(--dsw-alias-label-secondary);font-weight:500;}
.rc-mini-label{margin-bottom:4px;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);}
.rc-list{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:4px;font-size:13px;line-height:1.65;}
.rc-list li::marker{color:var(--dsw-alias-label-tertiary);}
.rc-assumptions{background:var(--dsw-alias-bg-base);border-left:3px solid var(--dsw-alias-brand-primary);}
.rc-section-head-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
.rc-confirmed-list,.rc-assumption-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;}
.rc-confirmed-item,.rc-assumption-item{display:flex;flex-direction:column;gap:3px;padding:8px 9px;border-radius:8px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);}
.rc-item-main{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;font-size:13px;line-height:1.65;}
.rc-item-text{min-width:0;flex:1;overflow-wrap:anywhere;}
.rc-source-badges{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;}
.rc-source-badge{font-size:11px;line-height:1.45;padding:1px 6px;border-radius:5px;background:var(--dsw-alias-bg-elevated,rgba(127,127,127,.1));color:var(--dsw-alias-label-secondary);}
.rc-assumption-blocking{border-left:3px solid var(--dsw-alias-state-warning-primary,#d97706);}
.rc-assumption-ok{border-left:3px solid var(--dsw-alias-state-business-primary);}
.rc-badge{display:inline-block;font-size:11px;font-weight:600;line-height:1.5;padding:1px 6px;border-radius:5px;margin-right:6px;vertical-align:1px;}
.rc-badge-blocking{background:var(--dsw-alias-state-warning-primary,#d97706);color:#fff;}
.rc-badge-muted{background:var(--dsw-alias-bg-elevated,rgba(127,127,127,.14));color:var(--dsw-alias-label-secondary);}
.rc-assumption-meta{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
.rc-section-label{margin-top:12px;margin-bottom:4px;font-weight:600;color:var(--dsw-alias-label-primary);}
.rc-assumption-input{box-sizing:border-box;width:100%;min-height:48px;margin-top:5px;padding:7px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.55;resize:vertical;}
.rc-assumption-input:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
.rc-assumption-input:disabled{opacity:.68;cursor:not-allowed;}
.rc-assumption-skipped{opacity:.76;}
.rc-assumption-status{margin-top:1px;}
.rc-confirm-actions{padding-top:12px;margin-top:4px;}
.rc-confirm-actions>.rc-btn-primary{margin-left:auto;min-height:32px;padding-left:14px;padding-right:14px;}
.rc-reject-btn{flex:none;font-size:11px;line-height:1.5;padding:2px 7px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;}
.rc-reject-btn:hover{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);}
.rc-reject-active{border-color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-state-error-primary);color:#fff;}
.rc-inline-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;}
.rc-correction-card{margin:0;border-color:var(--dsw-alias-state-business-primary);}
.rc-correction-textarea{width:100%;box-sizing:border-box;margin-top:8px;min-height:88px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.65;resize:vertical;}
.rc-correction-textarea:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
.rc-decision-note{margin:8px 0 0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);}
.rc-blocked-card{border-left:3px solid var(--dsw-alias-state-warning-primary,#d97706);background:var(--dsw-alias-bg-base);}
.rc-question{display:flex;flex-direction:column;gap:6px;padding:10px 0;border-top:1px solid var(--dsw-alias-border-l1);}
.rc-question:first-of-type{border-top:0;padding-top:0;}
.rc-question-title{font-size:13px;font-weight:500;line-height:1.6;}
.rc-question-why{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);}
.rc-question-list{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px;font-size:13px;line-height:1.65;}
.rc-question-list li::marker{color:var(--dsw-alias-label-tertiary);}
.rc-question-list .rc-question-title{font-weight:500;}
.rc-question-list .rc-question-why{margin-top:2px;}
.rc-answer{min-height:56px;max-height:140px;font-size:13px;}
.rc-ok{margin:0;font-size:13px;line-height:1.6;color:var(--dsw-alias-label-secondary);}
.rc-section-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;}
.rc-section-head h3{margin:0;}
.rc-prompt{margin:0;padding:12px 14px;max-height:300px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:12.5px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;}
.rc-prompt:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px;}
.rc-included-hint{margin:8px 0 0;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-secondary-card{padding:0;overflow:hidden;}
.rc-fold-item + .rc-fold-item{border-top:1px solid var(--dsw-alias-border-l1);}
.rc-fold-summary{cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;font-size:13px;font-weight:600;line-height:1.55;color:var(--dsw-alias-label-primary);user-select:none;}
.rc-fold-summary::-webkit-details-marker{display:none;}
.rc-fold-summary::after{content:'▸';flex:none;font-size:12px;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease;}
.rc-fold-item[open] > .rc-fold-summary::after{transform:rotate(90deg);}
.rc-fold-summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;border-radius:8px;}
.rc-fold-body{padding:0 14px 13px;}
.rc-plan{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px;}
.rc-plan-item{display:flex;gap:10px;align-items:flex-start;}
.rc-step-no{flex:none;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;margin-top:1px;border-radius:50%;background:var(--dsw-alias-button-ghost-active-fill);color:var(--dsw-alias-brand-primary);font-size:12px;font-weight:600;}
.rc-step-body{min-width:0;display:flex;flex-direction:column;gap:2px;}
.rc-step-title{font-size:13px;font-weight:600;line-height:1.6;}
.rc-step-detail{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere;}
.rc-check-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;}
.rc-check-item{display:flex;gap:8px;font-size:13px;line-height:1.65;}
.rc-check-mark{flex:none;color:var(--dsw-alias-state-success-primary);font-weight:700;}
.rc-footer-note{margin:0;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:10001;box-sizing:border-box;padding:9px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.5;box-shadow:0 8px 24px var(--dsw-alias-bg-mask-drop);pointer-events:none;max-width:calc(100vw - 32px);text-align:center;}
.rc-input{box-sizing:border-box;height:34px;padding:0 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.4;outline:none;}
.rc-input::placeholder{color:var(--dsw-alias-label-tertiary);}
.rc-input:focus{border-color:var(--dsw-alias-brand-primary);outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-1px;}
.rc-search-wrap{flex:1;min-width:180px;display:flex;}
.rc-search-input{flex:1;min-width:0;}
.rc-history{display:flex;flex-direction:column;gap:10px;}
.rc-history-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.rc-history-list{display:flex;flex-direction:column;gap:8px;}
.rc-history-item{display:flex;align-items:stretch;gap:6px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);overflow:hidden;}
.rc-history-item:hover{border-color:var(--dsw-alias-border-l2);}
.rc-history-open{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;padding:10px 12px;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;text-align:left;cursor:pointer;line-height:1.45;}
.rc-history-open:hover{background:var(--dsw-alias-interactive-bg-hover);}
.rc-history-open:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;}
.rc-history-open.rc-selected{background:var(--dsw-alias-button-ghost-active-fill);}
.rc-history-item-title{font-size:13px;font-weight:600;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.rc-history-item-meta{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.rc-history-item-snippet{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;}
.rc-icon-btn{flex:none;align-self:center;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin-right:6px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;}
.rc-icon-btn:hover{background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary);}
.rc-icon-btn:focus-visible{outline:2px solid var(--dsw-alias-state-error-primary);outline-offset:1px;}
.rc-history-item-confirm{flex-direction:column;gap:8px;padding:11px 12px;background:var(--dsw-alias-bg-base);border-color:var(--dsw-alias-state-error-primary);}
.rc-confirm-text{font-size:13px;font-weight:600;line-height:1.55;}
.rc-confirm-sub{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);}
.rc-confirm-box{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:10px;background:var(--dsw-alias-bg-layer-2);}
.rc-history-detail{display:flex;flex-direction:column;gap:12px;}
.rc-history-detail-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
.rc-history-meta{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere;}
.rc-empty{display:flex;flex-direction:column;align-items:center;gap:6px;padding:34px 20px;border:1px dashed var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2);text-align:center;}
.rc-empty-title{margin:0;font-size:14px;font-weight:600;line-height:1.5;}
.rc-empty-text{margin:0;max-width:460px;font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);}
.rc-page{box-sizing:border-box;height:100%;overflow:auto;padding:26px 32px 48px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);}
.rc-page-inner{max-width:1180px;margin:0 auto;display:flex;flex-direction:column;gap:16px;}
.rc-page-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;}
.rc-page-title-wrap{display:flex;align-items:center;gap:12px;min-width:0;}
.rc-page-mark{flex:none;width:40px;height:40px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;background:var(--dsw-alias-button-ghost-active-fill);color:var(--dsw-alias-brand-primary);}
.rc-page-title{margin:0;font-size:20px;font-weight:600;line-height:1.35;letter-spacing:.01em;}
.rc-page-subtitle{margin:3px 0 0;font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);}
.rc-page-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.rc-history-layout{display:grid;grid-template-columns:minmax(250px,330px) minmax(0,1fr);gap:16px;align-items:start;}
.rc-history-pane{display:flex;flex-direction:column;gap:10px;min-width:0;}
.rc-history-pane-list{max-height:calc(100dvh - 290px);overflow:auto;padding-right:2px;}
.rc-history-pane-detail{min-width:0;padding:16px 18px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);max-height:calc(100dvh - 235px);overflow:auto;overscroll-behavior:contain;}
.rc-page-foot{margin:2px 0 0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-config{display:flex;flex-direction:column;gap:12px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2);}
.rc-config-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.rc-config-title{margin:0;font-size:14px;font-weight:600;line-height:1.5;}
.rc-config-subtitle{margin:2px 0 0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-scope-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.rc-scope-label{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-secondary);}
.rc-scope-tabs{display:inline-flex;gap:4px;padding:3px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);}
.rc-scope-btn{height:27px;padding:0 12px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;}
.rc-scope-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}
.rc-scope-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
.rc-scope-btn:disabled{opacity:.45;cursor:not-allowed;}
.rc-scope-btn.rc-scope-active{background:var(--dsw-alias-button-ghost-active-fill);color:var(--dsw-alias-brand-primary);font-weight:600;}
.rc-config-note{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);}
.rc-config-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:11px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);}
.rc-config-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;}
.rc-config-label{font-size:13px;font-weight:600;line-height:1.5;}
.rc-config-desc{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-config-number-wrap{display:flex;align-items:center;gap:8px;flex:none;}
.rc-config-number{width:88px;}
.rc-config-mode{width:auto;min-width:170px;max-width:240px;}
.rc-switch{position:relative;flex:none;width:40px;height:22px;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-1);cursor:pointer;}
.rc-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
.rc-switch:disabled{opacity:.55;cursor:not-allowed;}
.rc-switch-thumb{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-tertiary);transition:transform .12s ease,background-color .12s ease;}
.rc-switch-on{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);}
.rc-switch-on .rc-switch-thumb{transform:translateX(18px);background:var(--dsw-alias-bg-base);}
.rc-config-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.rc-config-status{font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary);}
.rc-config-error{font-size:12px;line-height:1.5;color:var(--dsw-alias-state-error-primary);}
.rc-config-summary{margin:0;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-gate-card{border-left:3px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-base);}
.rc-pending-card{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:11px 13px;border:1px solid var(--dsw-alias-state-business-primary);border-radius:10px;background:var(--dsw-alias-button-ghost-active-fill);}
.rc-pending-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px;}
.rc-pending-title{font-size:13px;font-weight:600;line-height:1.5;color:var(--dsw-alias-label-primary);}
.rc-pending-text{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
.rc-rounds{padding:0;overflow:hidden;}
.rc-rounds-summary{cursor:pointer;padding:12px 14px;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary);user-select:none;}
.rc-round-list{display:flex;flex-direction:column;gap:10px;padding:0 14px 13px;}
.rc-round{border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));padding-top:9px;display:flex;flex-direction:column;gap:6px;}
.rc-round-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);}
.rc-round-resolution{font-weight:500;color:var(--dsw-alias-label-secondary);}
.rc-round-question{display:flex;flex-direction:column;gap:4px;padding:7px 9px;border-radius:8px;background:var(--dsw-alias-bg-elevated,rgba(127,127,127,.08));font-size:12px;line-height:1.6;}
.rc-round-question-title{font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
.rc-round-why{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
.rc-round-answer{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
.rc-round-skipped{color:var(--dsw-alias-label-secondary);}
.rc-round-options{display:flex;flex-wrap:wrap;gap:5px;margin-top:2px;}
.rc-round-option{font-size:11px;line-height:1.5;padding:2px 7px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));color:var(--dsw-alias-label-secondary);}
.rc-round-option-picked{border-color:var(--dsw-alias-label-primary);color:var(--dsw-alias-label-primary);font-weight:600;}
.rc-options{display:flex;flex-direction:column;gap:5px;}
.rc-options-label{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary);}
.rc-options-list{display:flex;flex-wrap:wrap;gap:6px;}
.rc-option{box-sizing:border-box;min-height:30px;padding:5px 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.4;text-align:left;cursor:pointer;white-space:normal;overflow-wrap:anywhere;}
.rc-option:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);}
.rc-option:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
.rc-option:disabled{opacity:.55;cursor:not-allowed;}
.rc-option.rc-option-selected{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-button-ghost-active-fill);color:var(--dsw-alias-brand-primary);font-weight:600;}
.rc-options-hint{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary);}
.rc-option-chip{display:inline-flex;align-items:center;padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-base);font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary);}
.rc-question-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;}
.rc-question-head .rc-question-title{min-width:0;flex:1;}
.rc-question.rc-question-skipped{opacity:.72;}
.rc-budget{margin:0;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-tertiary);}
.rc-question-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1);}
@media (max-width:860px){
  .rc-history-layout{grid-template-columns:minmax(0,1fr);}
  .rc-history-pane-list{max-height:300px;}
  .rc-history-pane-detail{max-height:none;}
}
  @media (max-width:680px){
  .rc-trigger{padding:0 7px;}
  .rc-trigger-label{display:none;}
  .rc-header{padding:14px 16px 12px;}
  .rc-body{padding:12px 16px 18px;}
  .rc-subtitle{display:none;}
  .rc-page{padding:18px 14px 36px;}
  .rc-header .rc-actions{flex-wrap:nowrap;}
  .rc-config-row{align-items:flex-start;}
  .rc-config-number-wrap{padding-top:2px;}
}
`;

    function IconSparkle() {
      return h(
        'svg',
        { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M6.4 1.6l1.2 3.15L10.75 5.9 7.6 7.05 6.4 10.2 5.2 7.05 2.05 5.9 5.2 4.75 6.4 1.6z',
          fill: 'currentColor',
        }),
        h('path', {
          d: 'M11.9 9.4l.68 1.72 1.72.68-1.72.68-.68 1.72-.68-1.72-1.72-.68 1.72-.68.68-1.72z',
          fill: 'currentColor',
          opacity: 0.62,
        }),
      );
    }

    function IconClose() {
      return h(
        'svg',
        { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M4 4l8 8M12 4l-8 8',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
        }),
      );
    }

    function IconTrash() {
      return h(
        'svg',
        { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M2.5 4.2h11M6 4.2V2.8h4v1.4M4.2 4.2l.55 8.5h6.5l.55-8.5M6.6 6.6v3.9M9.4 6.6v3.9',
          stroke: 'currentColor',
          strokeWidth: 1.35,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }

    function CoachGlyph(props) {
      const size = props && Number.isFinite(props.size) ? props.size : 18;
      const active = props && props.active === true;
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M9.2 5.5H26.8A4.7 4.7 0 0 1 31.5 10.2V22A4.7 4.7 0 0 1 26.8 26.7H17.1L10.1 31.2V26.7H9.2A4.7 4.7 0 0 1 4.5 22V10.2A4.7 4.7 0 0 1 9.2 5.5Z',
          stroke: 'currentColor',
          strokeWidth: active ? 2.3 : 2.1,
          strokeLinejoin: 'round',
        }),
        h('path', { d: 'M10.8 11.7H17.6', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }),
        h('path', { d: 'M10.8 16.6H17.2', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }),
        h('path', { d: 'M10.8 21.5H14.6', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }),
        h('path', {
          d: 'M23.1 11.4L24.6 15.2L28.3 16.6L24.6 18.1L23.1 21.8L21.7 18.1L18 16.6L21.7 15.2L23.1 11.4Z',
          fill: 'currentColor',
          fillOpacity: 0.82,
        }),
      );
    }

    function encodeModelKey(ref) {
      return JSON.stringify([ref.provider, ref.model]);
    }

    function parseModelKey(key) {
      if (typeof key !== 'string' || !key) return null;
      try {
        const parsed = JSON.parse(key);
        if (Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === 'string' && typeof parsed[1] === 'string' && parsed[0] && parsed[1]) {
          return { provider: parsed[0], model: parsed[1] };
        }
      } catch {
        // Invalid option value.
      }
      return null;
    }

    function formatTimestamp(timestamp, locale) {
      try {
        const date = new Date(timestamp);
        if (Number.isNaN(date.getTime())) return '';
        const tag = typeof locale === 'string' && locale.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN';
        return new Intl.DateTimeFormat(tag, {
          year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
        }).format(date);
      } catch {
        return '';
      }
    }

    function apiUrl(path) {
      try {
        return new URL(`${API_BASE}${path}`, document.baseURI).href;
      } catch {
        return `/api/dsh-requirement-coach/${path}`;
      }
    }

    async function apiRequest(path, options = {}) {
      let response;
      try {
        response = await fetch(apiUrl(path), options);
      } catch {
        throw new Error('无法连接到需求整形服务，请确认插件已启用后重试。');
      }
      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      if (!response.ok || !data || data.ok !== true) {
        const reason = data && data.error && typeof data.error.message === 'string'
          ? data.error.message
          : `请求失败（HTTP ${response.status}）`;
        const error = new Error(reason);
        error.status = response.status;
        error.code = data && data.error ? data.error.code : undefined;
        throw error;
      }
      return data;
    }

    async function writeClipboard(value) {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('clipboard unavailable');
      }
      await navigator.clipboard.writeText(value);
    }

    let lastKnownSessionId = '';
    let queuedHistoryResume = null;
    const historyResumeListeners = new Set();
    function queueHistoryResume(payload) {
      queuedHistoryResume = payload;
      for (const listener of [...historyResumeListeners]) {
        try {
          listener();
        } catch {
          // Ignore closed slots; a remount will consume the queued request.
        }
      }
    }
    function takeQueuedHistoryResume() {
      const value = queuedHistoryResume;
      queuedHistoryResume = null;
      return value;
    }
    const configListeners = new Set();
    let configRevision = 0;
    function notifyConfigChanged() {
      configRevision += 1;
      for (const listener of [...configListeners]) {
        try {
          listener();
        } catch {
          // A closed component cannot refresh.
        }
      }
    }

    function useConfigTick() {
      const [, force] = React.useReducer((value) => value + 1, 0);
      useEffect(() => {
        const listener = () => force();
        configListeners.add(listener);
        return () => configListeners.delete(listener);
      }, []);
      return configRevision;
    }

    const historyListeners = new Set();
    let historyRevision = 0;
    function notifyHistoryChanged() {
      historyRevision += 1;
      for (const listener of [...historyListeners]) {
        try {
          listener();
        } catch {
          // A closed component cannot refresh.
        }
      }
    }

    function useHistoryTick() {
      const [, force] = React.useReducer((value) => value + 1, 0);
      useEffect(() => {
        const listener = () => force();
        historyListeners.add(listener);
        return () => historyListeners.delete(listener);
      }, []);
      return historyRevision;
    }

    function useHistoryList(active) {
      const tick = useHistoryTick();
      const [items, setItems] = useState([]);
      const [loading, setLoading] = useState(false);
      const [loaded, setLoaded] = useState(false);
      const [error, setError] = useState('');
      const requestRef = useRef(0);

      const refresh = async () => {
        const id = ++requestRef.current;
        setLoading(true);
        setError('');
        try {
          const data = await apiRequest('history', { headers: { accept: 'application/json' } });
          if (id !== requestRef.current) return;
          setItems(Array.isArray(data.items) ? data.items : []);
          setLoaded(true);
        } catch (failure) {
          if (id !== requestRef.current) return;
          setError(failure && failure.message ? failure.message : String(failure));
        } finally {
          if (id === requestRef.current) setLoading(false);
        }
      };

      useEffect(() => {
        if (active) refresh();
      }, [active, tick]);

      return { items, setItems, loading, loaded, error, refresh };
    }

    async function removeHistoryEntry(id) {
      await apiRequest('history/delete', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ id }),
      });
      notifyHistoryChanged();
    }

    async function clearAllHistoryEntries() {
      await apiRequest('history/clear', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: '{}',
      });
      notifyHistoryChanged();
    }

    function filterHistory(items, query) {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return items;
      return items.filter((item) => {
        const result = item && item.result && typeof item.result === 'object' ? item.result : {};
        return [item.title, item.rawText, item.model, item.provider, result.prompt, result.restatement, result.goal]
          .some((value) => typeof value === 'string' && value.toLowerCase().includes(q));
      });
    }

    function renderList(items) {
      return h(
        'ul',
        { className: 'rc-list' },
        items.map((item, index) => h('li', { key: index }, item)),
      );
    }

    function ConfigToggle(props) {
      const { label, description, checked, onChange, disabled, idPrefix } = props;
      const labelId = `${idPrefix}-label`;
      const descId = `${idPrefix}-desc`;
      return h(
        'div',
        { className: 'rc-config-row' },
        h(
          'div',
          { className: 'rc-config-copy' },
          h('div', { id: labelId, className: 'rc-config-label' }, label),
          h('div', { id: descId, className: 'rc-config-desc' }, description),
        ),
        h('button', {
          type: 'button',
          role: 'switch',
          className: `rc-switch${checked ? ' rc-switch-on' : ''}`,
          'aria-checked': checked ? 'true' : 'false',
          'aria-labelledby': labelId,
          'aria-describedby': descId,
          disabled,
          onClick: () => onChange(!checked),
        }, h('span', { className: 'rc-switch-thumb', 'aria-hidden': true })),
      );
    }

    function ConfigPanel(props) {
      const { t, sessionId } = props;
      const tick = useConfigTick();
      const hasSession = typeof sessionId === 'string' && sessionId.trim() !== '';
      const [state, setState] = useState({ loading: true, error: '', global: null, session: null, effective: null });
      const [scope, setScope] = useState('global');
      const [saving, setSaving] = useState(false);
      const [notice, setNotice] = useState('');
      const [reloadNonce, setReloadNonce] = useState(0);
      const requestRef = useRef(0);
      const idPrefix = React.useId();

      useEffect(() => {
        const requestId = ++requestRef.current;
        let alive = true;
        setState((previous) => ({ ...previous, loading: previous.global === null, error: '' }));
        const query = hasSession ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
        apiRequest(`config${query}`, { headers: { accept: 'application/json' } }).then((data) => {
          if (!alive || requestId !== requestRef.current) return;
          setState({
            loading: false,
            error: '',
            global: data.global || {},
            session: data.session || null,
            effective: data.effective || {},
          });
        }).catch((failure) => {
          if (!alive || requestId !== requestRef.current) return;
          setState((previous) => ({
            ...previous,
            loading: false,
            error: t('config.loadError', { message: failure && failure.message ? failure.message : String(failure) }),
          }));
        });
        return () => { alive = false; };
      }, [hasSession, sessionId, tick, reloadNonce]);

      useEffect(() => {
        if (!hasSession && scope === 'session') setScope('global');
      }, [hasSession, scope]);

      const current = state.global
        ? (scope === 'session' && hasSession ? state.effective : state.global)
        : null;
      const savingOrLoading = saving || state.loading;

      const save = async (next, inherit = false) => {
        if ((!inherit && !current) || saving) return;
        setSaving(true);
        setNotice('');
        try {
          const body = inherit
            ? { scope: 'session', sessionId, inherit: true }
            : { scope, values: next };
          if (hasSession) body.sessionId = sessionId;
          const data = await apiRequest('config', {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify(body),
          });
          setState({
            loading: false,
            error: '',
            global: data.global || {},
            session: data.session || null,
            effective: data.effective || {},
          });
          notifyConfigChanged();
          setNotice(t('config.saved'));
        } catch (failure) {
          setState((previous) => ({
            ...previous,
            error: t('config.saveError', { message: failure && failure.message ? failure.message : String(failure) }),
          }));
        } finally {
          setSaving(false);
        }
      };

      let content = null;
      if (state.loading && !state.global) {
        content = h(
          'div',
          { className: 'rc-status', role: 'status' },
          h('span', { className: 'rc-spinner', 'aria-hidden': true }),
          h('span', null, t('config.loading')),
        );
      } else if (!state.global) {
        content = h(
          'div',
          { className: 'rc-status rc-error', role: 'alert' },
          h('span', { className: 'rc-error-text' }, state.error || t('config.loadError', { message: '' })),
          h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => { setState({ loading: true, error: '', global: null, session: null, effective: null }); setNotice(''); setReloadNonce((value) => value + 1); } }, t('action.retry')),
        );
      } else if (current) {
        const globalSummary = t('config.globalSummary', {
          ask: state.global.askOnFirstPass ? t('common.on') : t('common.off'),
          mode: t(`config.questionMode.${state.global.questionMode || 'smart'}`),
          max: state.global.maxQuestions,
          perRound: state.global.maxQuestionsPerRound ?? 3,
          rounds: state.global.maxRounds ?? 2,
          gate: state.global.requireClarity ? t('common.on') : t('common.off'),
        });
        const sessionSummary = state.session
          ? t('config.sessionSummary', {
            summary: `${state.session.askOnFirstPass ? t('common.on') : t('common.off')} · ${t(`config.questionMode.${state.session.questionMode || 'smart'}`)} · ${state.session.maxQuestions}/${state.session.maxQuestionsPerRound ?? 3}/${state.session.maxRounds ?? 2} · ${state.session.requireClarity ? t('common.on') : t('common.off')}`,
          })
          : null;
        const countRows = [
          { key: 'maxQuestions', label: 'config.maxQuestions.label', desc: 'config.maxQuestions.desc', unit: 'config.maxQuestions.unit', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
          { key: 'maxQuestionsPerRound', label: 'config.maxPerRound.label', desc: 'config.maxPerRound.desc', unit: 'config.maxQuestions.unit', values: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
          { key: 'maxRounds', label: 'config.maxRounds.label', desc: 'config.maxRounds.desc', unit: 'config.maxRounds.unit', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
        ];
        const scopeNote = !hasSession
          ? t('config.scope.noSession')
          : scope === 'session'
            ? (state.session ? t('config.scope.sessionOverride') : t('config.scope.sessionInherited'))
            : t('config.scopeNote');

        content = h(
          React.Fragment,
          null,
          state.error ? h('div', { className: 'rc-config-error', role: 'alert' }, state.error) : null,
          h(
            'div',
            { className: 'rc-scope-row' },
            h('span', { className: 'rc-scope-label' }, t('config.scope.label')),
            h(
              'div',
              { className: 'rc-scope-tabs', role: 'group', 'aria-label': t('config.scope.label') },
              h('button', {
                type: 'button',
                className: `rc-scope-btn${scope === 'global' ? ' rc-scope-active' : ''}`,
                'aria-pressed': scope === 'global' ? 'true' : 'false',
                disabled: savingOrLoading,
                onClick: () => { setScope('global'); setNotice(''); },
              }, t('config.scope.global')),
              hasSession ? h('button', {
                type: 'button',
                className: `rc-scope-btn${scope === 'session' ? ' rc-scope-active' : ''}`,
                'aria-pressed': scope === 'session' ? 'true' : 'false',
                disabled: savingOrLoading,
                onClick: () => { setScope('session'); setNotice(''); },
              }, t('config.scope.session')) : null,
            ),
            hasSession && scope === 'session' && state.session
              ? h('button', {
                type: 'button',
                className: 'rc-btn rc-btn-small',
                disabled: savingOrLoading,
                onClick: () => save(null, true),
              }, t('config.inherit'))
              : null,
          ),
          h('p', { className: 'rc-config-note' }, scopeNote),
          h(ConfigToggle, {
            idPrefix: `${idPrefix}-ask-first`,
            label: t('config.askFirst.label'),
            description: t('config.askFirst.desc'),
            checked: current.askOnFirstPass === true,
            disabled: savingOrLoading,
            onChange: (value) => save({ ...current, askOnFirstPass: value }),
          }),
          h(
            'div',
            { className: 'rc-config-row' },
            h(
              'div',
              { className: 'rc-config-copy' },
              h('label', { id: `${idPrefix}-mode-label`, className: 'rc-config-label', htmlFor: `${idPrefix}-mode` }, t('config.questionMode.label')),
              h('div', { id: `${idPrefix}-mode-desc`, className: 'rc-config-desc' }, t('config.questionMode.desc')),
            ),
            h(
              'div',
              { className: 'rc-config-number-wrap' },
              h(
                'select',
                {
                  id: `${idPrefix}-mode`,
                  className: 'rc-select rc-config-mode',
                  value: current.questionMode || 'smart',
                  disabled: savingOrLoading,
                  'aria-describedby': `${idPrefix}-mode-desc`,
                  onChange: (event) => save({ ...current, questionMode: event.target.value }),
                },
                ['smart', 'max', 'off'].map((mode) => h(
                  'option',
                  { key: mode, value: mode },
                  t(`config.questionMode.${mode}`),
                )),
              ),
            ),
          ),
          ...countRows.map((row) => h(
            'div',
            { key: row.key, className: 'rc-config-row' },
            h(
              'div',
              { className: 'rc-config-copy' },
              h('label', { id: `${idPrefix}-${row.key}-label`, className: 'rc-config-label', htmlFor: `${idPrefix}-${row.key}` }, t(row.label)),
              h('div', { id: `${idPrefix}-${row.key}-desc`, className: 'rc-config-desc' }, t(row.desc)),
            ),
            h(
              'div',
              { className: 'rc-config-number-wrap' },
              h(
                'select',
                {
                  id: `${idPrefix}-${row.key}`,
                  className: 'rc-select rc-config-number',
                  value: String(current[row.key] ?? (row.key === 'maxQuestions' ? 3 : row.key === 'maxQuestionsPerRound' ? 3 : 2)),
                  disabled: savingOrLoading,
                  'aria-describedby': `${idPrefix}-${row.key}-desc`,
                  onChange: (event) => save({ ...current, [row.key]: Number(event.target.value) }),
                },
                row.values.map((count) => h(
                  'option',
                  { key: count, value: String(count) },
                  t(row.unit, { count }),
                )),
              ),
            ),
          )),
          h(ConfigToggle, {
            idPrefix: `${idPrefix}-clarity`,
            label: t('config.requireClarity.label'),
            description: t('config.requireClarity.desc'),
            checked: current.requireClarity === true,
            disabled: savingOrLoading,
            onChange: (value) => save({ ...current, requireClarity: value }),
          }),
          h('p', { className: 'rc-config-summary' }, sessionSummary ? `${globalSummary} · ${sessionSummary}` : globalSummary),
        );
      }

      return h(
        'section',
        { className: 'rc-config', 'aria-label': t('config.title') },
        h(
          'div',
          { className: 'rc-config-head' },
          h(
            'div',
            null,
            h('h3', { className: 'rc-config-title' }, t('config.title')),
            h('p', { className: 'rc-config-subtitle' }, t('config.subtitle')),
          ),
          saving ? h('span', { className: 'rc-config-status', role: 'status' }, t('config.saving'))
            : notice ? h('span', { className: 'rc-config-status', role: 'status' }, notice) : null,
        ),
        content,
      );
    }

    function ClarificationRounds({ t, rounds }) {
      if (!Array.isArray(rounds) || rounds.length === 0) return null;
      return h(
        'details',
        { className: 'rc-card rc-rounds' },
        h('summary', { className: 'rc-rounds-summary' }, t('history.rounds', { count: rounds.length })),
        h(
          'div',
          { className: 'rc-round-list' },
          rounds.map((round, roundIndex) => {
            const questions = Array.isArray(round && round.questions) ? round.questions : [];
            const answers = Array.isArray(round && round.answers) ? round.answers : [];
            const skippedQuestions = Array.isArray(round && round.skippedQuestions) ? round.skippedQuestions : [];
            const roundNumber = round && Number.isInteger(round.round) ? round.round : roundIndex + 1;
            const kind = round && typeof round.kind === 'string' ? round.kind : 'clarification';
            const kindKey = `history.roundKind.${kind}`;
            const kindLabel = t(kindKey);
            const resolutionKey = round && round.resolution ? `history.roundResolution.${round.resolution}` : 'history.roundResolution.open';
            const resolutionLabel = t(resolutionKey);
            return h(
              'div',
              { key: `round-${roundNumber}`, className: 'rc-round' },
              h(
                'div',
                { className: 'rc-round-head' },
                h('span', null, `${t('history.round', { round: roundNumber })}${kind !== 'clarification' && kindLabel !== kindKey ? ` · ${kindLabel}` : ''}`),
                h('span', { className: 'rc-round-resolution' }, resolutionLabel === resolutionKey ? resolutionLabel : t(resolutionKey)),
              ),
              round && typeof round.correction === 'string' && round.correction.trim()
                ? h('div', { className: 'rc-round-answer' }, t('history.roundCorrection', { text: round.correction.trim() }))
                : null,
              round && Array.isArray(round.rejectedItems) && round.rejectedItems.length > 0
                ? h('div', { className: 'rc-round-why' }, t('history.roundRejected', { text: round.rejectedItems.join('；') }))
                : null,
              questions.map((question, questionIndex) => {
                const text = String(question && question.question !== undefined ? question.question : question);
                const why = question && typeof question.why === 'string' ? question.why : '';
                const options = question && Array.isArray(question.options) ? question.options : [];
                const answerItem = answers.find((item) => item && item.question === text);
                const answer = answerItem ? String(answerItem.answer || '') : '';
                const skipped = skippedQuestions.includes(text);
                return h(
                  'div',
                  { key: `q-${questionIndex}`, className: 'rc-round-question' },
                  h('div', { className: 'rc-round-question-title' }, `${questionIndex + 1}. ${text}`),
                  why ? h('div', { className: 'rc-round-why' }, `${t('history.roundWhy')}: ${why}`) : null,
                  options.length > 0 ? h(
                    'div',
                    { className: 'rc-round-options' },
                    options.map((option, optionIndex) => h(
                      'span',
                      { key: `opt-${optionIndex}`, className: `rc-round-option${answer === option ? ' rc-round-option-picked' : ''}` },
                      String(option),
                    )),
                  ) : null,
                  answer
                    ? h('div', { className: 'rc-round-answer' }, `${t('history.roundAnswered')}: ${answer}`)
                    : skipped
                      ? h('div', { className: 'rc-round-skipped' }, t('history.roundSkipped'))
                      : h('div', { className: 'rc-round-skipped' }, t('history.roundUnanswered')),
                );
              }),
            );
          }),
        ),
      );
    }

    function ResultSections(props) {
      const {
        t, result, mode, questions, answers, onAnswerChange, onPickOption, onSkipQuestion, skipped,
        onFinishNow, onDiscardAll, finishNowDisabled, ignoreDisabled, onCopy, copied, onFill, allowFill, idPrefix,
        onConfirmUnderstanding, onAcceptAssumptions, onReclarify, onStartCorrection, correcting,
        correctionText, onCorrectionTextChange, onSubmitCorrection, onCancelCorrection, canSubmitCorrection,
        rejectedKeys, onToggleReject, assumptionDrafts, skippedAssumptions, onAssumptionChange,
        onToggleSkipAssumption, onSubmitDecisions, canSubmitDecisions,
      } = props;
      const interactive = mode === 'live';
      const qs = Array.isArray(questions) ? questions : (Array.isArray(result.questions) ? result.questions : []);
      const assumptionItems = Array.isArray(result.assumptions) ? result.assumptions : [];
      const draftMap = assumptionDrafts && typeof assumptionDrafts === 'object' ? assumptionDrafts : {};
      const skipMap = skippedAssumptions && typeof skippedAssumptions === 'object' ? skippedAssumptions : {};
      const isReady = result.ready !== false;
      const stage = result.stage || (!isReady ? (qs.length > 0 ? 'clarifying' : 'confirming') : 'ready');
      const sections = [];
      const rejectedMap = rejectedKeys && typeof rejectedKeys === 'object' ? rejectedKeys : {};
      const canCorrect = interactive && typeof onStartCorrection === 'function';
      const sourceLabel = (source) => {
        if (source === 'raw') return t('result.sourceRaw');
        const answerMatch = /^answer:R(\d+)Q(\d+)$/.exec(String(source || ''));
        if (answerMatch) return t('result.sourceAnswer', { round: answerMatch[1], question: answerMatch[2] });
        if (/^correction:/.test(String(source || ''))) return t('result.sourceCorrection');
        if (/^confirm:/.test(String(source || ''))) return t('result.sourceConfirm');
        return t('result.sourceUnknown');
      };
      const rejectButton = (key, text) => {
        if (!interactive || typeof onToggleReject !== 'function') return null;
        const active = rejectedMap[key] === true;
        return h('button', {
          type: 'button',
          className: `rc-reject-btn${active ? ' rc-reject-active' : ''}`,
          'aria-pressed': active ? 'true' : 'false',
          disabled: ignoreDisabled,
          onClick: () => onToggleReject(key, text),
        }, active ? t('result.rejectSelected') : t('result.rejectItem'));
      };

      const confirmedList = Array.isArray(result.confirmed) && result.confirmed.length > 0 ? result.confirmed : null;
      if (result.restatement || result.goal || confirmedList || (result.understood && result.understood.length > 0)) {
        const children = [h(
          'div',
          { key: 'head', className: 'rc-section-head-actions' },
          h('h3', null, t('result.understanding')),
          canCorrect
            ? h('button', { type: 'button', className: 'rc-btn rc-btn-small', disabled: ignoreDisabled, onClick: onStartCorrection }, t('result.confirmNo'))
            : null,
        )];
        if (result.restatement) children.push(h('p', { key: 'restatement', className: 'rc-p' }, result.restatement));
        if (result.goal && result.goal !== result.restatement) {
          children.push(h('div', { key: 'goal', className: 'rc-goal' }, h('b', null, t('result.goal')), h('span', null, result.goal)));
        }
        if (confirmedList) {
          children.push(h(
            'div',
            { key: 'stated', style: { marginTop: '10px' } },
            h('div', { className: 'rc-mini-label' }, t('result.stated')),
            h(
              'ul',
              { className: 'rc-confirmed-list' },
              confirmedList.map((item, index) => {
                const textValue = item && typeof item.text === 'string' ? item.text : String(item || '');
                const sources = item && Array.isArray(item.sources) ? item.sources : [];
                return h(
                  'li',
                  { key: `confirmed-${index}`, className: 'rc-confirmed-item' },
                  h(
                    'div',
                    { className: 'rc-item-main' },
                    h('span', { className: 'rc-item-text' }, textValue),
                    rejectButton(`confirmed:${index}`, textValue),
                  ),
                  sources.length > 0
                    ? h(
                      'div',
                      { className: 'rc-source-badges' },
                      sources.map((source, sourceIndex) => h('span', { key: sourceIndex, className: 'rc-source-badge' }, sourceLabel(source))),
                    )
                    : null,
                );
              }),
            ),
          ));
        } else if (result.understood && result.understood.length > 0) {
          children.push(h(
            'div',
            { key: 'stated', style: { marginTop: '10px' } },
            h('div', { className: 'rc-mini-label' }, t('result.stated')),
            renderList(result.understood),
          ));
        }
        sections.push(h('div', { key: 'understanding', className: 'rc-card' }, children));
      }

      const correctionCard = correcting && interactive
        ? h(
          'div',
          { key: 'correction', className: 'rc-card rc-correction-card' },
          h('h3', null, t('result.correctTitle')),
          h('p', { className: 'rc-subhint' }, t('result.correctHint')),
          h('textarea', {
            className: 'rc-correction-textarea',
            value: correctionText || '',
            maxLength: MAX_ANSWER,
            disabled: ignoreDisabled,
            placeholder: t('result.correctPlaceholder'),
            'aria-label': t('result.correctTitle'),
            onChange: (event) => onCorrectionTextChange && onCorrectionTextChange(event.target.value),
          }),
          h(
            'div',
            { className: 'rc-inline-actions' },
            h('button', {
              type: 'button',
              className: 'rc-btn rc-btn-small rc-btn-primary',
              disabled: ignoreDisabled || !canSubmitCorrection,
              onClick: onSubmitCorrection,
            }, ignoreDisabled ? t('action.generating') : t('result.correctSubmit')),
            h('button', {
              type: 'button',
              className: 'rc-btn rc-btn-small',
              disabled: ignoreDisabled,
              onClick: onCancelCorrection,
            }, t('result.correctCancel')),
          ),
        )
        : null;

      if (!isReady) {
        if (stage === 'confirming') {
          const confirmingChildren = [
            h('h3', { key: 'title' }, t('result.confirmTitle')),
            h('p', { key: 'hint', className: 'rc-p' }, t('result.confirmHint')),
          ];
          if (assumptionItems.length === 0) confirmingChildren.push(h(
            'div',
            { key: 'actions', className: 'rc-inline-actions' },
            typeof onConfirmUnderstanding === 'function'
              ? h('button', {
                type: 'button',
                className: 'rc-btn rc-btn-small rc-btn-primary',
                disabled: ignoreDisabled,
                onClick: onConfirmUnderstanding,
              }, ignoreDisabled ? t('action.confirming') : t('result.confirmYes'))
              : null,
            canCorrect && !correcting
              ? h('button', { type: 'button', className: 'rc-btn rc-btn-small', disabled: ignoreDisabled, onClick: onStartCorrection }, t('result.confirmNo'))
              : null,
          ));
          sections.push(h('div', { key: 'gate', className: 'rc-card rc-gate-card', role: 'status' }, confirmingChildren));
        } else if (stage === 'blocked') {
          sections.push(h(
            'div',
            { key: 'gate', className: 'rc-card rc-blocked-card', role: 'status' },
            h('h3', null, t('result.blockedTitle')),
            h('p', { className: 'rc-p' }, t('result.blockedHint', {
              count: result.blockingAssumptionCount ?? (result.questionDecision && result.questionDecision.blockingAssumptions) ?? 0,
            })),
            h(
              'div',
              { className: 'rc-inline-actions' },
              typeof onReclarify === 'function'
                ? h('button', {
                  type: 'button',
                  className: 'rc-btn rc-btn-small',
                  disabled: ignoreDisabled,
                  onClick: onReclarify,
                }, t('result.reclarify'))
                : null,
              canCorrect && !correcting
                ? h('button', { type: 'button', className: 'rc-btn rc-btn-small', disabled: ignoreDisabled, onClick: onStartCorrection }, t('result.confirmNo'))
                : null,
            ),
          ));
        } else {
          sections.push(h(
            'div',
            { key: 'gate', className: 'rc-card rc-gate-card', role: 'status' },
            h('h3', null, t('result.clarifyTitle')),
            h('p', { className: 'rc-p' }, t('result.clarifyHint')),
            canCorrect && !correcting
              ? h('div', { className: 'rc-inline-actions' }, h('button', { type: 'button', className: 'rc-btn rc-btn-small', disabled: ignoreDisabled, onClick: onStartCorrection }, t('result.confirmNo')))
              : null,
          ));
        }
      }

      const questionChildren = [h('h3', { key: 'title' }, t('result.questions'))];
      if (qs.length > 0) {
        if (interactive) {
          questionChildren.push(h('p', { key: 'hint', className: 'rc-subhint' }, t('result.questionsHint')));
          questionChildren.push(h('div', { key: 'need-label', className: 'rc-mini-label rc-section-label' }, t('result.needAnswerSection')));
          if (typeof result.askedCount === 'number' && typeof result.maxQuestions === 'number') {
            const budgetText = t('result.questionProgress', {
              asked: result.askedCount,
              max: result.maxQuestions,
              rounds: result.roundsUsed ?? 0,
              maxRounds: result.maxRounds ?? 0,
              perRound: result.maxQuestionsPerRound ?? 0,
            })
              + (typeof result.remainingQuestions === 'number' && result.remainingQuestions > 0
                ? ` · ${t('result.budgetRemaining', { remaining: result.remainingQuestions })}`
                : '');
            questionChildren.push(h('p', { key: 'budget', className: 'rc-budget' }, budgetText));
          }
          if (result.questionWarning) {
            questionChildren.push(h('p', { key: 'warning', className: 'rc-budget', role: 'status' }, result.questionWarning));
          }
          qs.forEach((question, index) => {
            const q = question && typeof question === 'object' ? question : { question: String(question || '') };
            const options = Array.isArray(q.options) ? q.options.filter((option) => typeof option === 'string' && option) : [];
            const answerValue = String(answers[index] || '');
            const isSkipped = !!(skipped && skipped[index]);
            const questionBody = [
              h(
                'div',
                { key: 'head', className: 'rc-question-head' },
                h('label', { className: 'rc-question-title', htmlFor: `${idPrefix}-q-${index}` }, `${index + 1}. ${q.question}`),
                typeof onSkipQuestion === 'function'
                  ? h('button', {
                    type: 'button',
                    className: `rc-btn rc-btn-small${isSkipped ? ' rc-skip-active' : ''}`,
                    'aria-pressed': isSkipped ? 'true' : 'false',
                    disabled: ignoreDisabled,
                    onClick: () => onSkipQuestion(index),
                  }, isSkipped ? t('result.skippedQuestion') : t('result.skipQuestion'))
                  : null,
              ),
              q.why ? h('div', { key: 'why', className: 'rc-question-why' }, t('result.questionWhy', { why: q.why })) : null,
            ];
            if (options.length > 0) {
              questionBody.push(h(
                'div',
                { key: 'options', className: 'rc-options' },
                h('div', { className: 'rc-options-label' }, t('result.optionsLabel')),
                h(
                  'div',
                  { className: 'rc-options-list' },
                  options.map((option, optionIndex) => h('button', {
                    key: optionIndex,
                    type: 'button',
                    className: `rc-option${answerValue === option ? ' rc-option-selected' : ''}`,
                    'aria-pressed': answerValue === option ? 'true' : 'false',
                    disabled: ignoreDisabled,
                    onClick: () => onPickOption && onPickOption(index, option),
                  }, option)),
                ),
                h('div', { className: 'rc-options-hint' }, t('result.optionsHint')),
              ));
            }
            questionBody.push(h('textarea', {
              key: 'answer',
              id: `${idPrefix}-q-${index}`,
              className: 'rc-textarea rc-answer',
              value: answerValue,
              maxLength: MAX_ANSWER,
              disabled: ignoreDisabled,
              placeholder: isSkipped ? t('result.skippedQuestion') : t('result.answerPlaceholder'),
              'aria-label': t('result.answerAria', { index: index + 1 }),
              onChange: (event) => onAnswerChange(index, event.target.value),
            }));
            questionChildren.push(h(
              'div',
              { key: `question-${index}`, className: `rc-question${isSkipped ? ' rc-question-skipped' : ''}` },
              questionBody,
            ));
          });
          if (typeof onFinishNow === 'function' || typeof onDiscardAll === 'function') {
            questionChildren.push(h(
              'div',
              { key: 'ignore-row', className: 'rc-question-actions' },
              typeof onFinishNow === 'function'
                ? h('button', {
                  type: 'button',
                  className: 'rc-btn rc-btn-small',
                  disabled: ignoreDisabled || finishNowDisabled,
                  onClick: onFinishNow,
                }, t('result.finishNow'))
                : null,
              typeof onDiscardAll === 'function'
                ? h('button', {
                  type: 'button',
                  className: 'rc-btn rc-btn-small',
                  disabled: ignoreDisabled,
                  onClick: onDiscardAll,
                }, t('result.discardAll'))
                : null,
            ));
          }
        } else {
          questionChildren.push(h(
            'ol',
            { key: 'list', className: 'rc-question-list' },
            qs.map((question, index) => {
              const q = question && typeof question === 'object' ? question : { question: String(question || '') };
              const options = Array.isArray(q.options) ? q.options.filter((option) => typeof option === 'string' && option) : [];
              return h(
                'li',
                { key: index },
                h('div', { className: 'rc-question-title' }, q.question),
                q.why ? h('div', { className: 'rc-question-why' }, t('result.questionWhy', { why: q.why })) : null,
                options.length > 0
                  ? h('div', { className: 'rc-options rc-options-readonly' }, options.map((option, optionIndex) => h('span', { key: optionIndex, className: 'rc-option-chip' }, option)))
                  : null,
              );
            }),
          ));
        }
      } else if (assumptionItems.length === 0) {
        questionChildren.push(h('p', { key: 'clear', className: 'rc-ok' }, t(isReady ? 'result.questionsClear' : 'result.questions')));
      }
      if (assumptionItems.length > 0) {
        questionChildren.push(h('div', { key: 'default-label', className: 'rc-mini-label rc-section-label' }, t('result.defaultSection')));
        questionChildren.push(h('p', { key: 'default-hint', className: 'rc-subhint' }, t('result.assumptionsHint')));
        questionChildren.push(h(
          'ul',
          { key: 'assumption-list', className: 'rc-assumption-list rc-confirm-list' },
          assumptionItems.map((item, index) => {
            const isObject = item && typeof item === 'object';
            const original = String(isObject ? (item.text || '') : (item || ''));
            const blocking = isObject && item.blocking === true;
            const isSkipped = skipMap[index] === true;
            const hasDraft = Object.prototype.hasOwnProperty.call(draftMap, index);
            const draft = String(hasDraft ? draftMap[index] : original);
            const isEdited = draft.trim() !== original.trim();
            return h(
              'li',
              { key: `assumption-${index}`, className: `rc-assumption-item rc-confirm-item ${blocking ? 'rc-assumption-blocking' : 'rc-assumption-ok'}${isSkipped ? ' rc-assumption-skipped' : ''}` },
              h(
                'div',
                { key: 'head', className: 'rc-item-main' },
                h(
                  'span',
                  { key: 'text', className: 'rc-item-text' },
                  h('span', { className: `rc-badge ${blocking ? 'rc-badge-blocking' : 'rc-badge-muted'}` }, blocking ? t('result.assumptionBlocking') : t('result.assumptionNonBlocking')),
                  interactive ? null : original,
                ),
                interactive && typeof onToggleSkipAssumption === 'function'
                  ? h('button', {
                    type: 'button',
                    className: `rc-btn rc-btn-small${isSkipped ? ' rc-skip-active' : ''}`,
                    'aria-pressed': isSkipped ? 'true' : 'false',
                    disabled: ignoreDisabled,
                    onClick: () => onToggleSkipAssumption(index),
                  }, isSkipped ? t('result.unskipAssumption') : t('result.skipAssumption'))
                  : null,
              ),
              interactive
                ? h('textarea', {
                  key: 'editor',
                  className: 'rc-textarea rc-assumption-input',
                  value: draft,
                  rows: 2,
                  maxLength: MAX_ANSWER,
                  disabled: ignoreDisabled || isSkipped,
                  'aria-label': t('result.assumptionEditAria'),
                  onChange: (event) => onAssumptionChange && onAssumptionChange(index, event.target.value),
                })
                : null,
              interactive
                ? h('div', { key: 'status', className: 'rc-assumption-meta rc-assumption-status', role: 'status' },
                  isSkipped
                    ? t('result.assumptionSkipped')
                    : (isEdited ? t('result.assumptionEdited') : t('result.assumptionUnchanged')))
                : null,
              isObject && item.impact ? h('div', { key: 'impact', className: 'rc-assumption-meta' }, t('result.assumptionImpact', { text: item.impact })) : null,
              isObject && item.fallback ? h('div', { key: 'fallback', className: 'rc-assumption-meta' }, t('result.assumptionFallback', { text: item.fallback })) : null,
            );
          }),
        ));
      }
      if (result.assumptionWarning) {
        questionChildren.push(h('p', { key: 'note', className: 'rc-decision-note', role: 'status' }, result.assumptionWarning));
      }
      if (interactive && typeof onSubmitDecisions === 'function' && (qs.length > 0 || assumptionItems.length > 0)) {
        questionChildren.push(h(
          'div',
          { key: 'confirm-actions', className: 'rc-question-actions rc-confirm-actions' },
          h('button', {
            type: 'button',
            className: 'rc-btn rc-btn-primary',
            disabled: ignoreDisabled || canSubmitDecisions === false,
            onClick: onSubmitDecisions,
          }, ignoreDisabled ? t('action.generating') : t('result.confirmContinue')),
        ));
      }
      if (qs.length > 0 || assumptionItems.length > 0 || isReady || stage === 'clarifying') {
        sections.push(h('div', { key: 'questions', className: 'rc-card' }, questionChildren));
      }
      if (isReady && result.questionDecision && typeof result.questionDecision.reason === 'string') {
        const reasonKey = `questionDecision.${result.questionDecision.reason}`;
        const reasonText = t(reasonKey);
        if (result.questionDecision.reason !== 'asked' && reasonText !== reasonKey) {
          sections.push(h('p', { key: 'question-decision', className: 'rc-decision-note' }, t('result.questionDecision', { reason: reasonText })));
        }
      }
      if (correctionCard) sections.push(correctionCard);

      if (!isReady) return h('div', { className: 'rc-result' }, sections);

      const promptButtons = [];
      if (typeof onCopy === 'function') {
        promptButtons.push(h('button', { key: 'copy', type: 'button', className: 'rc-btn rc-btn-small', onClick: onCopy }, copied ? t('action.copied') : t('action.copy')));
      }
      if (typeof onFill === 'function' && allowFill !== false) {
        promptButtons.push(h('button', { key: 'fill', type: 'button', className: 'rc-btn rc-btn-small rc-btn-primary', onClick: onFill }, t('action.fill')));
      }
      const steps = Array.isArray(result.plan) ? result.plan : [];
      const acceptanceItems = Array.isArray(result.acceptance) ? result.acceptance : [];
      const displayPrompt = typeof result.promptCore === 'string' && result.promptCore.trim()
        ? result.promptCore
        : (result.prompt || '');
      const promptCard = h(
        'div',
        { key: 'prompt', className: 'rc-card' },
        h(
          'div',
          { className: 'rc-section-head' },
          h('h3', null, t('result.prompt')),
          promptButtons.length > 0 ? h('div', { className: 'rc-actions rc-head-actions' }, promptButtons) : null,
        ),
        h('pre', { className: 'rc-prompt', tabIndex: 0 }, displayPrompt),
        steps.length > 0 || acceptanceItems.length > 0
          ? h('p', { className: 'rc-included-hint' }, t('result.promptIncludesExtras', { plan: steps.length, acceptance: acceptanceItems.length }))
          : null,
      );

      const secondaryCard = h(
        'div',
        { key: 'secondary', className: 'rc-card rc-secondary-card' },
        h(
          'details',
          { key: 'plan', className: 'rc-fold-item' },
          h('summary', { className: 'rc-fold-summary' }, t('result.planFold', { count: steps.length })),
          h(
            'div',
            { className: 'rc-fold-body' },
            h('p', { className: 'rc-subhint' }, qs.length > 0 ? t('result.planHintPending') : t('result.planHint')),
            steps.length > 0
              ? h(
                'ol',
                { className: 'rc-plan' },
                steps.map((step, index) => h(
                  'li',
                  { key: index, className: 'rc-plan-item' },
                  h('span', { className: 'rc-step-no', 'aria-hidden': true }, String(index + 1)),
                  h(
                    'div',
                    { className: 'rc-step-body' },
                    h('span', { className: 'rc-step-title' }, step.title || ''),
                    step.detail ? h('span', { className: 'rc-step-detail' }, step.detail) : null,
                  ),
                )),
              )
              : h('p', { className: 'rc-ok' }, t('result.planEmpty')),
          ),
        ),
        acceptanceItems.length > 0
          ? h(
            'details',
            { key: 'acceptance', className: 'rc-fold-item' },
            h('summary', { className: 'rc-fold-summary' }, t('result.acceptanceFold', { count: acceptanceItems.length })),
            h(
              'div',
              { className: 'rc-fold-body' },
              h(
                'ul',
                { className: 'rc-check-list' },
                acceptanceItems.map((item, index) => h(
                  'li',
                  { key: index, className: 'rc-check-item' },
                  h('span', { className: 'rc-check-mark', 'aria-hidden': true }, '✓'),
                  h('span', null, item),
                )),
              ),
            ),
          )
          : null,
      );
      sections.push(secondaryCard);
      sections.push(promptCard);

      if (canCorrect) {
        sections.push(h(
          'div',
          { key: 'correct-footer', className: 'rc-inline-actions' },
          h('button', { type: 'button', className: 'rc-btn rc-btn-small', disabled: ignoreDisabled, onClick: onStartCorrection }, t('result.confirmNo')),
        ));
      }

      const attribution = result.model
        ? t('result.generatedBy', { model: result.model })
        : t('result.generatedByUnknown');
      sections.push(h('p', { key: 'attribution', className: 'rc-footer-note' }, attribution));
      return h('div', { className: 'rc-result' }, sections);
    }

    function HistoryList(props) {
      const { t, items, selectedId, onOpen, deleteConfirmId, onRequestDelete, onCancelDelete, onConfirmDelete, busyId } = props;
      return h(
        'div',
        { className: 'rc-history-list', role: 'list' },
        items.map((item) => {
          if (deleteConfirmId === item.id) {
            return h(
              'div',
              { key: item.id, className: 'rc-history-item rc-history-item-confirm', role: 'listitem' },
              h('div', { className: 'rc-confirm-text' }, t('history.deleteTitle')),
              h('div', { className: 'rc-actions rc-head-actions' },
                h('button', {
                  type: 'button',
                  className: 'rc-btn rc-btn-small rc-btn-danger',
                  disabled: busyId === item.id,
                  onClick: () => onConfirmDelete(item.id),
                }, t('history.deleteConfirm')),
                h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: onCancelDelete }, t('history.deleteCancel')),
              ),
            );
          }
          const result = item.result && typeof item.result === 'object' ? item.result : {};
          const snippet = (result.restatement || result.goal || item.rawText || '').replace(/\s+/g, ' ').trim();
          const metaParts = [formatTimestamp(item.updatedAt ?? item.createdAt, props.locale), item.model || result.model || ''].filter(Boolean);
          return h(
            'div',
            { key: item.id, className: 'rc-history-item', role: 'listitem' },
            h(
              'button',
              {
                type: 'button',
                className: `rc-history-open${selectedId === item.id ? ' rc-selected' : ''}`,
                onClick: () => onOpen(item.id),
                title: t('history.open'),
              },
              h('span', { className: 'rc-history-item-title' }, item.title || '需求整理'),
              h('span', { className: 'rc-history-item-meta' }, metaParts.join(' · ')),
              snippet ? h('span', { className: 'rc-history-item-snippet' }, snippet) : null,
            ),
            h('button', {
              type: 'button',
              className: 'rc-icon-btn',
              title: t('history.delete'),
              'aria-label': t('history.delete'),
              onClick: () => onRequestDelete(item.id),
            }, h(IconTrash)),
          );
        }),
      );
    }

    class SlotBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      componentDidCatch(error, info) {
        try {
          console.error('[requirement-coach] render failure', error, info);
        } catch {
          // Logging must not mask the fallback.
        }
      }
      render() {
        if (this.state.error) {
          const message = this.state.error && this.state.error.message ? this.state.error.message : String(this.state.error);
          return h('button', {
            type: 'button',
            className: 'rc-trigger',
            title: message,
            style: { color: 'var(--dsw-alias-state-error-primary)' },
            onClick: () => this.setState({ error: null }),
          }, '需求整形出错：' + message.slice(0, 80));
        }
        return this.props.children;
      }
    }

    function Coach(props) {
      const { t, subscribe, getSnapshot, useInput, inputActions, sessionId, localeService } = props;
      const localeSnapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      const activeLocale = localeSnapshot && localeSnapshot.active ? localeSnapshot.active : 'zh';
      const draft = typeof useInput === 'function'
        ? useInput((state) => (state && typeof state.draft === 'string' ? state.draft : ''))
        : '';

      const [open, setOpen] = useState(false);
      const [tab, setTab] = useState('generate');
      const [raw, setRaw] = useState('');
      const [answers, setAnswers] = useState({});
      const [skipped, setSkipped] = useState({});
      const [status, setStatus] = useState('idle');
      const [result, setResult] = useState(null);
      const [pending, setPending] = useState(null);
      const [correcting, setCorrecting] = useState(false);
      const [correctionText, setCorrectionText] = useState('');
      const [rejectedKeys, setRejectedKeys] = useState({});
      const [assumptionDrafts, setAssumptionDrafts] = useState({});
      const [skippedAssumptions, setSkippedAssumptions] = useState({});
      const [confirming, setConfirming] = useState(false);
      const [error, setError] = useState('');
      const [copyKey, setCopyKey] = useState('');
      const [toast, setToast] = useState('');
      const [modelCatalog, setModelCatalog] = useState({ status: 'idle', groups: [], sessionSelection: null });
      const [modelKey, setModelKey] = useState('');
      const [historyQuery, setHistoryQuery] = useState('');
      const [historySelectedId, setHistorySelectedId] = useState(null);
      const [deleteConfirmId, setDeleteConfirmId] = useState(null);
      const [clearConfirm, setClearConfirm] = useState(false);
      const [busyId, setBusyId] = useState('');

      const triggerRef = useRef(null);
      const rawRef = useRef(null);
      const dialogRef = useRef(null);
      const abortRef = useRef(null);
      const noticeTimer = useRef(null);
      const resultRef = useRef(null);
      const wasOpenRef = useRef(false);
      const titleId = React.useId();
      const rawId = React.useId();
      resultRef.current = result;

      const loading = status === 'loading';
      const questions = result && Array.isArray(result.questions) ? result.questions : [];
      const answered = questions.some((_, index) => String(answers[index] || '').trim() !== '');
      const skippedAny = questions.some((_, index) => skipped[index] === true);
      const allQuestionsHandled = questions.every((_, index) => skipped[index] === true || String(answers[index] || '').trim() !== '');
      const invalidAssumptionDraft = !!(result && Array.isArray(result.assumptions) && result.assumptions.some((item, index) => {
        if (skippedAssumptions[index] === true) return false;
        const original = typeof item === 'string' ? item : String(item && item.text || '');
        const draft = Object.prototype.hasOwnProperty.call(assumptionDrafts, index) ? String(assumptionDrafts[index] ?? '') : original;
        return draft.trim() === '';
      }));
      useEffect(() => {
        setAssumptionDrafts({});
        setSkippedAssumptions({});
      }, [result]);
      const history = useHistoryList(open);
      const historyItems = history.items || [];
      const filteredHistory = filterHistory(historyItems, historyQuery);
      const selectedHistory = historySelectedId ? historyItems.find((item) => item.id === historySelectedId) || null : null;

      const showToast = (message) => {
        setToast(message);
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
        noticeTimer.current = window.setTimeout(() => {
          setToast('');
          noticeTimer.current = null;
        }, 3200);
      };

      useEffect(() => () => {
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
        if (abortRef.current) abortRef.current.abort();
      }, []);

      useEffect(() => {
        if (typeof sessionId === 'string' && sessionId.trim()) lastKnownSessionId = sessionId.trim();
      }, [sessionId]);

      useEffect(() => {
        const applyQueuedResume = () => {
          const queued = takeQueuedHistoryResume();
          if (!queued || !queued.result) return;
          if (queued.sessionId && typeof sessionId === 'string' && sessionId && queued.sessionId !== sessionId) return;
          setTab('generate');
          setRaw(String(queued.rawText || '').slice(0, MAX_INPUT));
          setResult({
            ...queued.result,
            draftId: typeof queued.result.draftId === 'string' && queued.result.draftId ? queued.result.draftId : queued.id,
          });
          setAnswers({});
          setSkipped({});
          setStatus('success');
          setError('');
          setCopyKey('');
          setCorrecting(true);
          setCorrectionText('');
          setRejectedKeys({});
          setPending(null);
          setConfirming(false);
          setOpen(true);
        };
        historyResumeListeners.add(applyQueuedResume);
        applyQueuedResume();
        return () => {
          historyResumeListeners.delete(applyQueuedResume);
        };
      }, [sessionId]);

      useEffect(() => {
        if (!open) return undefined;
        let alive = true;
        setModelCatalog((previous) => ({ ...previous, status: 'loading' }));
        const query = typeof sessionId === 'string' && sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
        apiRequest(`models${query}`, { headers: { accept: 'application/json' } }).then((data) => {
          if (!alive) return;
          const groups = Array.isArray(data.groups) ? data.groups : [];
          let preferredKey = '';
          if (data.preferredModel) {
            const preferred = data.preferredModel;
            const exists = groups.some((group) => group.id === preferred.provider && Array.isArray(group.models) && group.models.some((model) => model.id === preferred.model));
            if (exists) preferredKey = encodeModelKey(preferred);
          }
          setModelCatalog({ status: 'ready', groups, sessionSelection: data.sessionSelection || null });
          setModelKey(preferredKey);
        }).catch(() => {
          if (!alive) return;
          setModelCatalog({ status: 'error', groups: [], sessionSelection: null });
        });
        return () => { alive = false; };
      }, [open, sessionId]);

      useEffect(() => {
        if (!open) return undefined;
        let alive = true;
        const query = typeof sessionId === 'string' && sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
        apiRequest(`pending${query}`, { headers: { accept: 'application/json' } }).then((data) => {
          if (alive) setPending(data.pending || null);
        }).catch(() => {
          if (alive) setPending(null);
        });
        return () => { alive = false; };
      }, [open, sessionId]);

      const closeDialog = () => {
        const controller = abortRef.current;
        abortRef.current = null;
        if (controller) controller.abort();
        setOpen(false);
        setStatus((previous) => (previous === 'loading' ? (resultRef.current ? 'success' : 'idle') : previous));
      };

      const openDialog = () => {
        setRaw((previous) => (previous.trim() ? previous : String(draft || '').slice(0, MAX_INPUT)));
        setTab('generate');
        setHistorySelectedId(null);
        setDeleteConfirmId(null);
        setClearConfirm(false);
        setHistoryQuery('');
        setCopyKey('');
        setOpen(true);
      };

      useEffect(() => {
        if (!open) {
          if (wasOpenRef.current) {
            wasOpenRef.current = false;
            if (triggerRef.current && typeof triggerRef.current.focus === 'function') triggerRef.current.focus();
          }
          return undefined;
        }
        wasOpenRef.current = true;
        const timer = window.setTimeout(() => {
          const field = rawRef.current;
          if (!field) return;
          try {
            field.focus();
            const length = field.value.length;
            field.setSelectionRange(length, length);
          } catch {
            // Focus is best-effort; the user can still click the field.
          }
        }, 40);
        return () => window.clearTimeout(timer);
      }, [open, tab]);

      useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            if (event.defaultPrevented) return;
            event.preventDefault();
            closeDialog();
            return;
          }
          if (event.key !== 'Tab') return;
          const root = dialogRef.current;
          if (!root) return;
          const focusable = Array.from(root.querySelectorAll(
            'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          )).filter((node) => node.getAttribute('aria-hidden') !== 'true');
          if (focusable.length === 0) return;
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (!root.contains(document.activeElement)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
            return;
          }
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => document.removeEventListener('keydown', onKeyDown, true);
      }, [open]);

      const onRawChange = (event) => {
        const value = event.target.value;
        setRaw(value);
        if (resultRef.current || status === 'error' || status === 'success') {
          setResult(null);
          setAnswers({});
          setSkipped({});
          setCorrecting(false);
          setCorrectionText('');
          setRejectedKeys({});
          setConfirming(false);
          setStatus('idle');
          setError('');
          setCopyKey('');
        }
      };

      const changeModel = async (event) => {
        const key = event.target.value;
        setModelKey(key);
        const selection = parseModelKey(key);
        try {
          await apiRequest('preferences', {
            method: 'PUT',
            headers: JSON_HEADERS,
            body: JSON.stringify({ preferredModel: selection }),
          });
        } catch (failure) {
          showToast(t('model.saveError'));
        }
      };

      const resumePending = () => {
        if (!pending || !pending.result || !Array.isArray(pending.result.questions)) return;
        const restoredQuestions = pending.result.questions;
        const restoredAnswers = {};
        for (const item of Array.isArray(pending.answers) ? pending.answers : []) {
          if (!item || typeof item.question !== 'string') continue;
          const index = restoredQuestions.findIndex((question) => question && question.question === item.question);
          if (index >= 0) restoredAnswers[index] = String(item.answer || '').slice(0, MAX_ANSWER);
        }
        const restoredSkipped = {};
        for (const question of Array.isArray(pending.skippedQuestions) ? pending.skippedQuestions : []) {
          const index = restoredQuestions.findIndex((entry) => entry && entry.question === question);
          if (index >= 0) restoredSkipped[index] = true;
        }
        setTab('generate');
        setRaw(String(pending.rawText || '').slice(0, MAX_INPUT));
        setResult(pending.result);
        setAnswers(restoredAnswers);
        setSkipped(restoredSkipped);
        setStatus('success');
        setError('');
        setCopyKey('');
        setCorrecting(false);
        setCorrectionText('');
        setRejectedKeys({});
        setConfirming(false);
        setPending(null);
      };

      const discardPending = async () => {
        const key = typeof sessionId === 'string' ? sessionId : '';
        try {
          await apiRequest('pending', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify({ sessionId: key }),
          });
        } catch {
          // The in-memory banner still dismisses; the host record may surface again on reopen.
        }
        setPending(null);
      };

      const collectRejectedItems = () => {
        const items = [];
        const seen = new Set();
        for (const key of Object.keys(rejectedKeys)) {
          if (rejectedKeys[key] !== true) continue;
          const [kind, rawIndex] = key.split(':');
          const index = Number(rawIndex);
          let value = '';
          if (kind === 'confirmed' && result && Array.isArray(result.confirmed) && result.confirmed[index]) {
            value = String(result.confirmed[index].text || '');
          } else if (kind === 'assumption' && result && Array.isArray(result.assumptions) && result.assumptions[index] !== undefined) {
            const item = result.assumptions[index];
            value = typeof item === 'string' ? item : String(item && item.text || '');
          }
          value = value.trim();
          if (value && !seen.has(value)) {
            seen.add(value);
            items.push(value);
          }
        }
        return items;
      };

      const collectAssumptionDecisions = () => {
        const accepted = [];
        const unconfirmed = [];
        const modifications = [];
        const list = result && Array.isArray(result.assumptions) ? result.assumptions : [];
        list.forEach((item, index) => {
          const original = String(typeof item === 'string' ? item : (item && item.text) || '').trim();
          const draftValue = Object.prototype.hasOwnProperty.call(assumptionDrafts, index)
            ? String(assumptionDrafts[index] ?? '').trim()
            : original;
          if (skippedAssumptions[index] === true) {
            if (original) unconfirmed.push(original);
            return;
          }
          if (!draftValue) {
            if (original) unconfirmed.push(original);
            return;
          }
          if (original && draftValue !== original) {
            modifications.push({ index, original, value: draftValue });
            return;
          }
          if (draftValue) accepted.push(draftValue);
        });
        return { accepted, unconfirmed, modifications };
      };

      const confirmUnderstanding = async (acceptAssumptions = false, decisions = null) => {
        const value = raw.trim();
        if (!value) return;
        const current = decisions || collectAssumptionDecisions();
        setConfirming(true);
        setError('');
        setCopyKey('');
        try {
          const data = await apiRequest('refine', {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify({
              rawText: value,
              ...(typeof sessionId === 'string' && sessionId ? { sessionId } : {}),
              ...(result && typeof result.draftId === 'string' && result.draftId ? { draftId: result.draftId } : {}),
              confirmUnderstanding: true,
              acceptAssumptions: acceptAssumptions === true,
              ...(current.accepted.length > 0 ? { acceptedDefaults: current.accepted } : {}),
              ...(current.unconfirmed.length > 0 ? { unconfirmedAssumptions: current.unconfirmed } : {}),
            }),
          });
          if (!data || data.ok !== true || !data.result || data.result.ready === false) {
            throw new Error(data && data.error && data.error.message ? data.error.message : t('error.invalidResponse'));
          }
          setResult(data.result);
          setPending(null);
          setAnswers({});
          setSkipped({});
          setCorrecting(false);
          setCorrectionText('');
          setRejectedKeys({});
          setStatus('success');
          notifyHistoryChanged();
          if (data.saveWarning) showToast(String(data.saveWarning));
          else showToast(t('toast.confirmed'));
        } catch (failure) {
          setError(failure && typeof failure.message === 'string' && failure.message ? failure.message : t('error.network'));
          showToast(failure && typeof failure.message === 'string' && failure.message ? failure.message : t('error.network'));
        } finally {
          setConfirming(false);
        }
      };

      const generate = async (options = {}) => {
        const finishNow = !!(options && options.finishNow === true);
        const discardAll = !!(options && options.discardAll === true);
        const correction = !!(options && options.correction === true);
        const reclarify = !!(options && options.reclarify === true);
        const confirmDecisions = !!(options && options.confirmDecisions === true);
        const value = raw.trim();
        if (!value) {
          setError(t('error.empty'));
          setStatus('error');
          return;
        }
        if (value.length > MAX_INPUT) {
          setError(t('error.tooLong', { max: MAX_INPUT }));
          setStatus('error');
          return;
        }

        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setStatus('loading');
        setError('');
        setCopyKey('');

        const payload = { rawText: value };
        if (typeof sessionId === 'string' && sessionId) payload.sessionId = sessionId;
        if (result && typeof result.askedCount === 'number') payload.askedSoFar = result.askedCount;
        if (result && typeof result.roundsUsed === 'number') payload.roundsUsed = result.roundsUsed;
        if (result && typeof result.draftId === 'string' && result.draftId) payload.draftId = result.draftId;
        if (result && result.forceConfirm === true) payload.forceConfirm = true;
        const selectedModel = parseModelKey(modelKey);
        if (selectedModel) payload.selection = selectedModel;
        if (correction) {
          const rejected = Array.isArray(options.rejectedItems) ? options.rejectedItems : collectRejectedItems();
          payload.correctionText = typeof options.correctionText === 'string' ? options.correctionText : correctionText.trim();
          if (rejected.length > 0) payload.rejectedItems = rejected;
          const clarifications = questions
            .map((question, index) => ({
              question: question.question,
              answer: skipped[index] === true ? '' : String(answers[index] || '').trim(),
            }))
            .filter((item) => item.answer !== '');
          if (clarifications.length > 0) payload.answers = clarifications;
          const skippedQuestions = questions
            .filter((_, index) => skipped[index] === true)
            .map((question) => question.question);
          if (skippedQuestions.length > 0) payload.skippedQuestions = skippedQuestions;
        } else if (discardAll) {
          payload.discardAll = true;
        } else {
          const clarifications = questions
            .map((question, index) => ({
              question: question.question,
              answer: skipped[index] === true ? '' : String(answers[index] || '').trim(),
            }))
            .filter((item) => item.answer !== '');
          if (clarifications.length > 0) payload.answers = clarifications;
          const skippedQuestions = questions
            .filter((_, index) => skipped[index] === true)
            .map((question) => question.question);
          if (skippedQuestions.length > 0) payload.skippedQuestions = skippedQuestions;
          if (finishNow) payload.finishNow = true;
          if (reclarify) payload.reclarify = true;
        }
        if (Array.isArray(options.acceptedDefaults) || Array.isArray(options.unconfirmedAssumptions)) {
          const accepted = Array.isArray(options.acceptedDefaults) ? options.acceptedDefaults : [];
          const unconfirmed = Array.isArray(options.unconfirmedAssumptions) ? options.unconfirmedAssumptions : [];
          if (accepted.length > 0) payload.acceptedDefaults = accepted;
          if (unconfirmed.length > 0) payload.unconfirmedAssumptions = unconfirmed;
        } else if (confirmDecisions) {
          const current = collectAssumptionDecisions();
          if (current.accepted.length > 0) payload.acceptedDefaults = current.accepted;
          if (current.unconfirmed.length > 0) payload.unconfirmedAssumptions = current.unconfirmed;
        }

        try {
          const response = await fetch(apiUrl('refine'), {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          let data = null;
          try {
            data = await response.json();
          } catch {
            data = null;
          }
          if (controller.signal.aborted) return;
          if (!response.ok || !data || data.ok !== true || !data.result) {
            const reason = data && data.error && typeof data.error.message === 'string'
              ? data.error.message
              : t('error.http', { status: response.status });
            throw new Error(reason);
          }
          const ready = data.result.ready !== false;
          const stage = typeof data.result.stage === 'string'
            ? data.result.stage
            : (ready ? 'ready' : ((Array.isArray(data.result.questions) && data.result.questions.length > 0) ? 'clarifying' : 'confirming'));
          if (ready && (typeof data.result.prompt !== 'string' || !data.result.prompt.trim())) {
            throw new Error(t('error.invalidResponse'));
          }
          if (!ready && !['clarifying', 'confirming', 'blocked'].includes(stage)) {
            throw new Error(t('error.invalidResponse'));
          }
          if (stage === 'clarifying' && (!Array.isArray(data.result.questions) || data.result.questions.length === 0)) {
            throw new Error(t('error.invalidResponse'));
          }
          setResult(data.result);
          setPending(null);
          setAnswers({});
          setSkipped({});
          setCorrecting(false);
          setCorrectionText('');
          setRejectedKeys({});
          setStatus('success');
          setError('');
          if (ready) notifyHistoryChanged();
          if (data.saveWarning) showToast(String(data.saveWarning));
          else if (data.questionWarning) showToast(String(data.questionWarning));
        } catch (failure) {
          if (controller.signal.aborted || (failure && failure.name === 'AbortError')) return;
          setError(failure && typeof failure.message === 'string' && failure.message ? failure.message : t('error.network'));
          setStatus('error');
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
        }
      };

      const submitDecisions = async (acceptAssumptions = false) => {
        if (!result || invalidAssumptionDraft) return;
        const current = collectAssumptionDecisions();
        if (current.modifications.length > 0) {
          const correctionLines = current.modifications
            .map((item, index) => `${index + 1}. 原来按「${item.original}」处理，实际应为「${item.value}」`)
            .join('\n');
          await generate({
            correction: true,
            correctionText: correctionLines,
            rejectedItems: current.modifications.map((item) => item.original),
            acceptedDefaults: current.accepted,
            unconfirmedAssumptions: current.unconfirmed,
          });
          return;
        }
        if (result.ready === false && (result.stage === 'confirming' || result.stage === 'blocked')) {
          await confirmUnderstanding(result.stage === 'blocked' || acceptAssumptions === true || current.accepted.length > 0, current);
          return;
        }
        await generate({
          confirmDecisions: true,
          finishNow: result.ready !== false,
          acceptedDefaults: current.accepted,
          unconfirmedAssumptions: current.unconfirmed,
        });
      };

      const onAnswerChange = (index, value) => {
        setAnswers((previous) => ({ ...previous, [index]: value.slice(0, MAX_ANSWER) }));
        setSkipped((previous) => {
          if (!previous[index]) return previous;
          const next = { ...previous };
          delete next[index];
          return next;
        });
      };

      const onPickOption = (index, option) => {
        setAnswers((previous) => ({ ...previous, [index]: String(option).slice(0, MAX_ANSWER) }));
        setSkipped((previous) => {
          if (!previous[index]) return previous;
          const next = { ...previous };
          delete next[index];
          return next;
        });
      };

      const onSkipQuestion = (index) => {
        const wasSkipped = skipped[index] === true;
        setSkipped((previous) => {
          const next = { ...previous };
          if (wasSkipped) delete next[index];
          else next[index] = true;
          return next;
        });
        if (!wasSkipped) {
          setAnswers((previous) => {
            if (!Object.prototype.hasOwnProperty.call(previous, index)) return previous;
            const next = { ...previous };
            delete next[index];
            return next;
          });
        }
      };

      const toggleReject = (key) => {
        if (!correcting) setCorrecting(true);
        setRejectedKeys((previous) => {
          const next = { ...previous };
          if (next[key]) delete next[key];
          else next[key] = true;
          return next;
        });
      };

      const startCorrection = () => {
        setCorrecting(true);
        setError('');
        setCorrectionText('');
        setRejectedKeys({});
      };

      const cancelCorrection = () => {
        setCorrecting(false);
        setCorrectionText('');
        setRejectedKeys({});
      };

      const copyValue = async (value, key) => {
        if (!value) return;
        try {
          await writeClipboard(value);
          setCopyKey(key);
        } catch {
          showToast(t('error.copyFailed'));
        }
      };

      const fillDraft = (value) => {
        if (!value) return;
        if (!inputActions || typeof inputActions.setDraft !== 'function') {
          showToast(t('error.fillUnavailable'));
          return;
        }
        try {
          inputActions.setDraft(value);
          if (typeof inputActions.persistDraft === 'function') {
            try {
              inputActions.persistDraft();
            } catch {
              // Draft state is already updated; persistence is best-effort.
            }
          }
          const controller = abortRef.current;
          abortRef.current = null;
          if (controller) controller.abort();
          setOpen(false);
          setStatus(resultRef.current ? 'success' : 'idle');
          showToast(t('notice.filled'));
        } catch {
          showToast(t('error.fillUnavailable'));
        }
      };

      const handleDelete = async (id) => {
        setBusyId(id);
        try {
          await removeHistoryEntry(id);
          history.setItems((previous) => previous.filter((item) => item.id !== id));
          if (historySelectedId === id) setHistorySelectedId(null);
          setDeleteConfirmId(null);
          showToast(t('history.deleted'));
        } catch (failure) {
          showToast(t('history.actionFailed', { message: failure && failure.message ? failure.message : String(failure) }));
        } finally {
          setBusyId('');
        }
      };

      const resumeHistoryItem = (item) => {
        if (!item || !item.result) return;
        setTab('generate');
        setRaw(String(item.rawText || '').slice(0, MAX_INPUT));
        setResult({
          ...item.result,
          draftId: typeof item.result.draftId === 'string' && item.result.draftId ? item.result.draftId : item.id,
        });
        setAnswers({});
        setSkipped({});
        setStatus('success');
        setError('');
        setCopyKey('');
        setCorrecting(true);
        setCorrectionText('');
        setRejectedKeys({});
        setHistorySelectedId(null);
        setPending(null);
        setConfirming(false);
      };

      const handleClearAll = async () => {
        setBusyId('__clear__');
        try {
          await clearAllHistoryEntries();
          history.setItems([]);
          setHistorySelectedId(null);
          setClearConfirm(false);
          setDeleteConfirmId(null);
          showToast(t('history.cleared'));
        } catch (failure) {
          showToast(t('history.actionFailed', { message: failure && failure.message ? failure.message : String(failure) }));
        } finally {
          setBusyId('');
        }
      };

      const trigger = h(
        'button',
        {
          ref: triggerRef,
          type: 'button',
          className: 'rc-trigger',
          title: t('trigger.title'),
          'aria-label': t('trigger.label'),
          'aria-haspopup': 'dialog',
          'aria-expanded': open ? 'true' : 'false',
          onClick: open ? closeDialog : openDialog,
        },
        h(IconSparkle),
        h('span', { className: 'rc-trigger-label' }, t('trigger.label')),
      );

      const tabBar = h(
        'div',
        { className: 'rc-tabs', role: 'tablist', 'aria-label': t('dialog.title') },
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === 'generate' ? 'true' : 'false',
          className: `rc-tab${tab === 'generate' ? ' rc-tab-active' : ''}`,
          onClick: () => { setTab('generate'); setCopyKey(''); },
        }, t('tabs.generate')),
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === 'history' ? 'true' : 'false',
          className: `rc-tab${tab === 'history' ? ' rc-tab-active' : ''}`,
          onClick: () => { setTab('history'); setCopyKey(''); },
        }, t('tabs.history'), history.loaded ? h('span', { className: 'rc-tab-badge' }, t('history.countBadge', { count: historyItems.length })) : null),
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === 'config' ? 'true' : 'false',
          className: `rc-tab${tab === 'config' ? ' rc-tab-active' : ''}`,
          onClick: () => { setTab('config'); setCopyKey(''); },
        }, t('tabs.config')),
      );

      let dialog = null;
      if (open) {
        const bodyChildren = [h('div', { key: 'tabs' }, tabBar)];

        if (tab === 'generate') {
          const sessionModel = modelCatalog.sessionSelection && modelCatalog.sessionSelection.model;
          const followLabel = sessionModel ? t('model.followSession', { model: sessionModel }) : t('model.followSessionUnknown');
          const modelSelect = h(
            'select',
            {
              id: `${titleId}-model`,
              className: 'rc-select',
              value: modelKey,
              disabled: loading || modelCatalog.status !== 'ready',
              'aria-label': t('model.label'),
              onChange: changeModel,
            },
            h('option', { value: '' }, followLabel),
            ...modelCatalog.groups.map((group) => h(
              'optgroup',
              { key: group.id, label: group.name || group.id },
              (Array.isArray(group.models) ? group.models : []).map((model) => h(
                'option',
                { key: `${group.id}-${model.id}`, value: encodeModelKey({ provider: group.id, model: model.id }) },
                model.name && model.name !== model.id ? `${model.name} (${model.id})` : model.id,
              )),
            )),
          );
          const modelRow = h(
            'div',
            { className: 'rc-model-row' },
            h('label', { className: 'rc-model-label', htmlFor: `${titleId}-model` }, t('model.label')),
            modelCatalog.status === 'loading'
              ? h('span', { className: 'rc-model-status' }, t('model.loading'))
              : modelSelect,
            modelCatalog.status === 'error'
              ? h('span', { className: 'rc-model-error' }, t('model.loadError'))
              : modelCatalog.status === 'ready' ? h('span', { className: 'rc-model-hint' }, t('model.hint')) : null,
          );

          const pendingQuestions = pending && pending.result && Array.isArray(pending.result.questions) ? pending.result.questions : [];
          const pendingNeedsAction = pending && pending.result
            && (pendingQuestions.length > 0 || pending.stage === 'confirming' || pending.stage === 'blocked' || pending.stage === 'clarifying');
          if (pendingNeedsAction) {
            const pendingNeedsConfirm = pendingQuestions.length === 0;
            bodyChildren.push(h(
              'div',
              { key: 'pending', className: 'rc-pending-card' },
              h(
                'div',
                { className: 'rc-pending-copy' },
                h('div', { className: 'rc-pending-title' }, t('pending.title')),
                h('div', { className: 'rc-pending-text' }, t(pendingNeedsConfirm ? 'pending.confirmDesc' : 'pending.desc', {
                  text: String(pending.rawText || '').slice(0, 48),
                  count: pendingQuestions.length,
                })),
              ),
              h(
                'div',
                { className: 'rc-actions rc-head-actions' },
                h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-primary', onClick: resumePending }, t('pending.resume')),
                h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: discardPending }, t('pending.discard')),
              ),
            ));
          }

          bodyChildren.push(h(
            'div',
            { key: 'input' },
            h(
              'label',
              { className: 'rc-label', htmlFor: rawId },
              h('span', null, t('input.label')),
              h('span', { className: 'rc-count' }, t('input.count', { count: raw.length, max: MAX_INPUT })),
            ),
            h('textarea', {
              id: rawId,
              ref: rawRef,
              className: 'rc-textarea',
              value: raw,
              rows: result ? 3 : 5,
              maxLength: MAX_INPUT,
              disabled: loading,
              placeholder: t('input.placeholder'),
              onChange: onRawChange,
              'aria-busy': loading ? 'true' : 'false',
              onKeyDown: (event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !loading) {
                  event.preventDefault();
                  generate();
                }
              },
            }),
            h('p', { className: 'rc-hint' }, result ? t('input.hintResult') : t('input.hint')),
            modelRow,
            h(
              'div',
              { className: 'rc-actions' },
              h(
                'button',
                { type: 'button', className: 'rc-btn rc-btn-primary', disabled: loading, onClick: () => generate() },
                loading
                  ? t('action.generating')
                  : result && result.ready === false
                    ? (answered ? t('action.continueClarify') : skippedAny ? t('action.continueSkip') : t('action.regenerateClarify'))
                    : answered
                      ? t('action.generateWithAnswers')
                      : result
                        ? t('action.generateAgain')
                        : t('action.generate'),
              ),
            ),
          ));

          if (error) {
            const errorChildren = [h('span', { key: 'text', className: 'rc-error-text' }, error)];
            if (!loading) {
              errorChildren.push(h('button', { key: 'retry', type: 'button', className: 'rc-btn rc-btn-small', onClick: () => generate() }, t('action.retry')));
            }
            bodyChildren.push(h('div', { key: 'error', className: 'rc-status rc-error', role: 'alert' }, errorChildren));
          }

          if (loading) {
            bodyChildren.push(h(
              'div',
              { key: 'loading', className: 'rc-status', role: 'status', 'aria-live': 'polite' },
              h('span', { className: 'rc-spinner', 'aria-hidden': true }),
              h(
                'div',
                null,
                h('div', { className: 'rc-loading-title' }, t('loading.title')),
                h('div', { className: 'rc-loading-hint' }, t('loading.hint')),
              ),
            ));
          }

          if (result && status !== 'loading') {
            bodyChildren.push(h(
              'div',
              { key: 'result-wrap' },
              h(ResultSections, {
                t,
                result,
                mode: 'live',
                questions,
                answers,
                onAnswerChange,
                onPickOption,
                onSkipQuestion,
                skipped,
                onFinishNow: () => generate({ finishNow: true }),
                onDiscardAll: () => generate({ discardAll: true }),
                finishNowDisabled: !answered && !skippedAny,
                onConfirmUnderstanding: () => confirmUnderstanding(false),
                onAcceptAssumptions: () => confirmUnderstanding(true),
                onReclarify: () => generate({ reclarify: true }),
                onStartCorrection: startCorrection,
                correcting,
                correctionText,
                onCorrectionTextChange: setCorrectionText,
                onSubmitCorrection: () => generate({ correction: true }),
                onCancelCorrection: cancelCorrection,
                canSubmitCorrection: correctionText.trim().length > 0 || Object.keys(rejectedKeys).some((key) => rejectedKeys[key]),
                rejectedKeys,
                onToggleReject: toggleReject,
                assumptionDrafts,
                skippedAssumptions,
                onAssumptionChange: (index, value) => setAssumptionDrafts((previous) => ({ ...previous, [index]: String(value).slice(0, MAX_ANSWER) })),
                onToggleSkipAssumption: (index) => setSkippedAssumptions((previous) => {
                  const next = { ...previous };
                  if (next[index] === true) delete next[index];
                  else next[index] = true;
                  return next;
                }),
                onSubmitDecisions: () => submitDecisions(false),
                canSubmitDecisions: !invalidAssumptionDraft && (questions.length === 0 || allQuestionsHandled),
                ignoreDisabled: loading || confirming,
                idPrefix: titleId,
                onCopy: () => copyValue(result.prompt, 'live'),
                copied: copyKey === 'live',
                onFill: () => fillDraft(result.prompt),
                allowFill: true,
              }),
            ));
          }
          bodyChildren.push(h('p', { key: 'footer-tip', className: 'rc-footer-note' }, t('footer.tip')));
        } else if (tab === 'history') {
          // History tab inside the dialog.
          let historyContent = null;
          if (selectedHistory && selectedHistory.result) {
            const item = selectedHistory;
            const itemResult = item.result;
            historyContent = h(
              'div',
              { className: 'rc-history-detail' },
              h(
                'div',
                { className: 'rc-history-detail-head' },
                h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => { setHistorySelectedId(null); setCopyKey(''); setDeleteConfirmId(null); } }, t('history.back')),
                h(
                  'div',
                  { className: 'rc-actions rc-head-actions' },
                  h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => resumeHistoryItem(item) }, t('history.continueCorrect')),
                  h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => copyValue(itemResult.prompt, item.id) }, copyKey === item.id ? t('action.copied') : t('action.copy')),
                  h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-primary', onClick: () => fillDraft(itemResult.prompt) }, t('action.fill')),
                  deleteConfirmId === item.id
                    ? h(React.Fragment, null,
                      h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-danger', disabled: busyId === item.id, onClick: () => handleDelete(item.id) }, t('history.deleteConfirm')),
                      h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => setDeleteConfirmId(null) }, t('history.deleteCancel')),
                    )
                    : h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-danger', onClick: () => setDeleteConfirmId(item.id) }, t('history.delete')),
                ),
              ),
              deleteConfirmId === item.id ? h('div', { className: 'rc-confirm-text' }, t('history.deleteTitle')) : null,
            h('div', { className: 'rc-history-meta' }, [formatTimestamp(item.updatedAt ?? item.createdAt, activeLocale), item.model || itemResult.model || ''].filter(Boolean).join(' · ')),
            h('div', { className: 'rc-card' }, h('h3', null, t('history.original')), h('p', { className: 'rc-p' }, item.rawText || '')),
            h(ClarificationRounds, { t, rounds: item.rounds }),
              h(ResultSections, {
                t,
                result: itemResult,
                mode: 'history',
                onCopy: () => copyValue(itemResult.prompt, item.id),
                copied: copyKey === item.id,
                onFill: () => fillDraft(itemResult.prompt),
                allowFill: true,
              }),
            );
          } else if (history.error) {
            historyContent = h(
              'div',
              { className: 'rc-status rc-error', role: 'alert' },
              h('span', { className: 'rc-error-text' }, t('history.loadError', { message: history.error })),
              h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: history.refresh }, t('action.retry')),
            );
          } else if (!history.loaded && history.loading) {
            historyContent = h(
              'div',
              { className: 'rc-status', role: 'status' },
              h('span', { className: 'rc-spinner', 'aria-hidden': true }),
              h('span', null, t('history.loading')),
            );
          } else if (history.loaded && historyItems.length === 0) {
            historyContent = h(
              'div',
              { className: 'rc-empty' },
              h('p', { className: 'rc-empty-title' }, t('history.emptyTitle')),
              h('p', { className: 'rc-empty-text' }, t('history.empty')),
            );
          } else {
            historyContent = h(
              'div',
              { className: 'rc-history' },
              h(
                'div',
                { className: 'rc-history-toolbar' },
                h('div', { className: 'rc-search-wrap' }, h('input', {
                  className: 'rc-input rc-search-input',
                  type: 'search',
                  value: historyQuery,
                  placeholder: t('history.searchPlaceholder'),
                  'aria-label': t('history.searchPlaceholder'),
                  onChange: (event) => setHistoryQuery(event.target.value),
                })),
                h('span', { className: 'rc-count' }, t('history.count', { count: filteredHistory.length })),
                h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: history.refresh, disabled: history.loading }, t('action.refresh')),
                historyItems.length > 0 ? h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-danger', onClick: () => setClearConfirm(true) }, t('history.clear')) : null,
              ),
              clearConfirm ? h(
                'div',
                { className: 'rc-confirm-box' },
                h('div', { className: 'rc-confirm-text' }, t('history.clearConfirmTitle')),
                h('div', { className: 'rc-confirm-sub' }, t('history.clearConfirmBody', { count: historyItems.length })),
                h('div', { className: 'rc-actions rc-head-actions' },
                  h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-danger', disabled: busyId === '__clear__', onClick: handleClearAll }, t('history.clearConfirm')),
                  h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => setClearConfirm(false) }, t('history.deleteCancel')),
                ),
              ) : null,
              filteredHistory.length > 0
                ? h(HistoryList, {
                  t,
                  items: filteredHistory,
                  selectedId: historySelectedId,
                  onOpen: (id) => { setHistorySelectedId(id); setCopyKey(''); setDeleteConfirmId(null); },
                  deleteConfirmId,
                  onRequestDelete: (id) => setDeleteConfirmId(id),
                  onCancelDelete: () => setDeleteConfirmId(null),
                  onConfirmDelete: handleDelete,
                  busyId,
                  locale: activeLocale,
                })
                : h('div', { className: 'rc-empty' }, h('p', { className: 'rc-empty-text' }, t('history.searchEmpty'))),
            );
          }
          bodyChildren.push(h('div', { key: 'history', className: 'rc-history-detail' }, historyContent));
        } else {
          bodyChildren.push(h('div', { key: 'config', className: 'rc-history-detail' }, h(ConfigPanel, { t, sessionId })));
          bodyChildren.push(h('p', { key: 'config-tip', className: 'rc-footer-note' }, t('config.scopeNote')));
        }

        const dialogNode = h(
          'div',
          {
            className: 'rc-overlay',
            onMouseDown: (event) => {
              if (event.target === event.currentTarget) closeDialog();
            },
          },
          h(
            'div',
            {
              ref: dialogRef,
              className: 'rc-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-labelledby': titleId,
              tabIndex: -1,
            },
            h(
              'div',
              { className: 'rc-header' },
              h(
                'div',
                null,
                h('h2', { id: titleId, className: 'rc-title' }, t('dialog.title')),
                h('p', { className: 'rc-subtitle' }, t('dialog.subtitle')),
              ),
              h(
                'button',
                { type: 'button', className: 'rc-close', onClick: closeDialog, title: t('dialog.close'), 'aria-label': t('dialog.close') },
                h(IconClose),
              ),
            ),
            h('div', { className: 'rc-body' }, bodyChildren),
          ),
        );
        dialog = ReactDOM.createPortal(dialogNode, document.body);
      }

      const toastNode = toast
        ? ReactDOM.createPortal(
          h('div', { className: 'rc-toast', role: 'status', 'aria-live': 'polite' }, toast),
          document.body,
        )
        : null;

      return h(React.Fragment, null, h('style', null, CSS), trigger, dialog, toastNode);
    }

    function HistoryPage(props) {
      const { t, subscribe, getSnapshot, onBackToChat } = props;
      const localeSnapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      const activeLocale = localeSnapshot && localeSnapshot.active ? localeSnapshot.active : 'zh';
      const sessionSnapshot = typeof props.useSessions === 'function' ? props.useSessions((state) => state) : null;
      let activeSessionId = '';
      const sessionsById = sessionSnapshot && typeof sessionSnapshot === 'object' ? sessionSnapshot.byId : null;
      if (sessionsById && typeof sessionsById === 'object') {
        for (const [id, session] of Object.entries(sessionsById)) {
          if (session && (session.retainedBy?.mainView ?? 0) > 0) {
            activeSessionId = id;
            break;
          }
        }
      }
      if (!activeSessionId) activeSessionId = lastKnownSessionId;
      const history = useHistoryList(true);
      const [query, setQuery] = useState('');
      const [selectedId, setSelectedId] = useState(null);
      const [deleteConfirmId, setDeleteConfirmId] = useState(null);
      const [clearConfirm, setClearConfirm] = useState(false);
      const [copyKey, setCopyKey] = useState('');
      const [busyId, setBusyId] = useState('');
      const [toast, setToast] = useState('');
      const noticeTimer = useRef(null);

      const items = history.items || [];
      const filtered = filterHistory(items, query);
      const selected = selectedId ? items.find((item) => item.id === selectedId) || null : null;

      useEffect(() => {
        if (selectedId && !items.some((item) => item.id === selectedId)) setSelectedId(null);
      }, [items, selectedId]);

      useEffect(() => () => {
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
      }, []);

      const showToast = (message) => {
        setToast(message);
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
        noticeTimer.current = window.setTimeout(() => {
          setToast('');
          noticeTimer.current = null;
        }, 3200);
      };

      const copyPrompt = async (value, key) => {
        if (!value) return;
        try {
          await writeClipboard(value);
          setCopyKey(key);
        } catch {
          showToast(t('error.copyFailed'));
        }
      };

      const handleDelete = async (id) => {
        setBusyId(id);
        try {
          await removeHistoryEntry(id);
          history.setItems((previous) => previous.filter((item) => item.id !== id));
          if (selectedId === id) setSelectedId(null);
          setDeleteConfirmId(null);
          showToast(t('history.deleted'));
        } catch (failure) {
          showToast(t('history.actionFailed', { message: failure && failure.message ? failure.message : String(failure) }));
        } finally {
          setBusyId('');
        }
      };

      const handleClear = async () => {
        setBusyId('__clear__');
        try {
          await clearAllHistoryEntries();
          history.setItems([]);
          setSelectedId(null);
          setClearConfirm(false);
          setDeleteConfirmId(null);
          showToast(t('history.cleared'));
        } catch (failure) {
          showToast(t('history.actionFailed', { message: failure && failure.message ? failure.message : String(failure) }));
        } finally {
          setBusyId('');
        }
      };

      const headerActions = [];
      if (typeof onBackToChat === 'function') {
        headerActions.push(h('button', { key: 'back-chat', type: 'button', className: 'rc-btn rc-btn-small', onClick: onBackToChat }, t('page.backToChat')));
      }
      headerActions.push(h('button', { key: 'refresh', type: 'button', className: 'rc-btn rc-btn-small', onClick: history.refresh, disabled: history.loading }, t('action.refresh')));

      let content = null;
      if (history.error) {
        content = h(
          'div',
          { className: 'rc-status rc-error', role: 'alert' },
          h('span', { className: 'rc-error-text' }, t('history.loadError', { message: history.error })),
          h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: history.refresh }, t('action.retry')),
        );
      } else if (!history.loaded && history.loading) {
        content = h(
          'div',
          { className: 'rc-status', role: 'status' },
          h('span', { className: 'rc-spinner', 'aria-hidden': true }),
          h('span', null, t('history.loading')),
        );
      } else if (history.loaded && items.length === 0) {
        content = h(
          'div',
          { className: 'rc-empty' },
          h('p', { className: 'rc-empty-title' }, t('history.emptyTitle')),
          h('p', { className: 'rc-empty-text' }, t('history.empty')),
        );
      } else if (history.loaded) {
        const toolbar = h(
          'div',
          { className: 'rc-page-toolbar' },
          h('div', { className: 'rc-search-wrap' }, h('input', {
            className: 'rc-input rc-search-input',
            type: 'search',
            value: query,
            placeholder: t('history.searchPlaceholder'),
            'aria-label': t('history.searchPlaceholder'),
            onChange: (event) => setQuery(event.target.value),
          })),
          h('span', { className: 'rc-count' }, t('history.count', { count: filtered.length })),
          h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-danger', onClick: () => setClearConfirm(true) }, t('history.clear')),
        );
        const listPane = h(
          'div',
          { className: 'rc-history-pane' },
          h(
            'div',
            { className: 'rc-history-pane-list' },
            filtered.length > 0
              ? h(HistoryList, {
                t,
                items: filtered,
                selectedId,
                onOpen: (id) => { setSelectedId(id); setCopyKey(''); setDeleteConfirmId(null); },
                deleteConfirmId,
                onRequestDelete: (id) => setDeleteConfirmId(id),
                onCancelDelete: () => setDeleteConfirmId(null),
                onConfirmDelete: handleDelete,
                busyId,
                locale: activeLocale,
              })
              : h('div', { className: 'rc-empty' }, h('p', { className: 'rc-empty-text' }, t('history.searchEmpty'))),
          ),
        );
        let detailPane;
        if (selected && selected.result) {
          const itemResult = selected.result;
          detailPane = h(
            'div',
            { className: 'rc-history-detail' },
            h(
              'div',
              { className: 'rc-history-detail-head' },
              h('div', { className: 'rc-mini-label', style: { marginBottom: 0 } }, t('history.title')),
              h(
                'div',
                { className: 'rc-actions rc-head-actions' },
                h('button', {
                  type: 'button',
                  className: 'rc-btn rc-btn-small',
                  onClick: () => {
                    queueHistoryResume({
                      id: selected.id,
                      rawText: selected.rawText || '',
                      result: itemResult,
                      sessionId: activeSessionId,
                    });
                    if (typeof onBackToChat === 'function') onBackToChat();
                  },
                }, t('history.continueCorrect')),
                h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => copyPrompt(itemResult.prompt, selected.id) }, copyKey === selected.id ? t('action.copied') : t('action.copy')),
                deleteConfirmId === selected.id
                  ? h(React.Fragment, null,
                    h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-danger', disabled: busyId === selected.id, onClick: () => handleDelete(selected.id) }, t('history.deleteConfirm')),
                    h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => setDeleteConfirmId(null) }, t('history.deleteCancel')),
                  )
                  : h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-danger', onClick: () => setDeleteConfirmId(selected.id) }, t('history.delete')),
              ),
            ),
            deleteConfirmId === selected.id ? h('div', { className: 'rc-confirm-text' }, t('history.deleteTitle')) : null,
            h('div', { className: 'rc-history-meta' }, [formatTimestamp(selected.updatedAt ?? selected.createdAt, activeLocale), selected.model || itemResult.model || ''].filter(Boolean).join(' · ')),
            h('div', { className: 'rc-card' }, h('h3', null, t('history.original')), h('p', { className: 'rc-p' }, selected.rawText || '')),
            h(ClarificationRounds, { t, rounds: selected.rounds }),
            h(ResultSections, {
              t,
              result: itemResult,
              mode: 'history',
              onCopy: () => copyPrompt(itemResult.prompt, selected.id),
              copied: copyKey === selected.id,
              allowFill: false,
            }),
          );
        } else {
          detailPane = h(
            'div',
            { className: 'rc-empty' },
            h('p', { className: 'rc-empty-text' }, t('page.noSelection')),
          );
        }
        content = h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
          toolbar,
          clearConfirm ? h(
            'div',
            { className: 'rc-confirm-box' },
            h('div', { className: 'rc-confirm-text' }, t('history.clearConfirmTitle')),
            h('div', { className: 'rc-confirm-sub' }, t('history.clearConfirmBody', { count: items.length })),
            h('div', { className: 'rc-actions rc-head-actions' },
              h('button', { type: 'button', className: 'rc-btn rc-btn-small rc-btn-danger', disabled: busyId === '__clear__', onClick: handleClear }, t('history.clearConfirm')),
              h('button', { type: 'button', className: 'rc-btn rc-btn-small', onClick: () => setClearConfirm(false) }, t('history.deleteCancel')),
            ),
          ) : null,
          h(
            'div',
            { className: 'rc-history-layout' },
            listPane,
            h('div', { className: 'rc-history-pane' }, h('div', { className: 'rc-history-pane-detail' }, detailPane)),
          ),
        );
      }

      const toastNode = toast
        ? ReactDOM.createPortal(h('div', { className: 'rc-toast', role: 'status', 'aria-live': 'polite' }, toast), document.body)
        : null;

      return h(
        React.Fragment,
        null,
        h('style', null, CSS),
        h(
          'div',
          { className: 'rc-page' },
          h(
            'div',
            { className: 'rc-page-inner' },
            h(
              'header',
              { className: 'rc-page-head' },
              h(
                'div',
                { className: 'rc-page-title-wrap' },
                h('div', { className: 'rc-page-mark' }, h(CoachGlyph, { size: 22 })),
                h(
                  'div',
                  null,
                  h('h1', { className: 'rc-page-title' }, t('page.title')),
                  h('p', { className: 'rc-page-subtitle' }, t('page.subtitle')),
                ),
              ),
              h('div', { className: 'rc-actions rc-head-actions' }, headerActions),
            ),
            h(ConfigPanel, { t, sessionId: activeSessionId }),
            content,
            h('p', { className: 'rc-page-foot' }, t('page.footNote')),
          ),
        ),
        toastNode,
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NAMESPACE, { zh: ZH, en: EN }),
          'requirement-coach: locale dictionaries',
        );
        const t = ctx.locale.bind(NAMESPACE);
        const subscribe = (listener) => ctx.locale.subscribe(listener);
        const getSnapshot = () => ctx.locale.getSnapshot();
        const onBackToChat = () => {
          try {
            const layout = typeof ctx.get === 'function' ? ctx.get('layout') : undefined;
            if (layout && typeof layout.selectPanel === 'function') layout.selectPanel('conversation');
          } catch {
            // The sidebar remains available if the layout service is absent.
          }
        };
        ctx.effect(() => {
          const disposers = [
            ctx.slots.inject('conversation.input.left', () => ctx.slots.register(
              {
                name: 'conversation.input.left',
                id: 'requirement-coach-trigger',
                order: 20,
              },
              (slotProps) => h(SlotBoundary, null, h(Coach, { ...slotProps, t, subscribe, getSnapshot, localeService: ctx.locale })),
            )),
            ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
              {
                name: 'sidebar.panellist',
                id: 'requirement-coach',
                order: 42,
                label: () => t('trigger.label'),
              },
              (slotProps) => h(CoachGlyph, { ...slotProps }),
            )),
            ctx.slots.inject('main', () => ctx.slots.register(
              {
                name: 'main',
                key: 'requirement-coach',
              },
              (slotProps) => h(SlotBoundary, null, h(HistoryPage, { ...slotProps, t, subscribe, getSnapshot, onBackToChat })),
            )),
          ];
          return () => {
            for (const dispose of disposers) {
              if (typeof dispose === 'function') dispose();
            }
          };
        }, 'requirement-coach: client slots');
      },
    };
  },
});
