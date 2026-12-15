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
      'input.hint': '写得不完整也没关系。没提到的信息会被标成“需要确认的问题”或“待核实的假设”，不会当成事实。',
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
      'result.assumptions': '待核实的假设',
      'result.assumptionsHint': '以下是模型为补全信息做的推断，不是你的原话。',
      'result.questions': '需要你确认的问题',
      'result.questionsHint': '回答后重新生成，提示词和方案会更贴合你的真实需求；暂时跳过也可以。',
      'result.questionsClear': '关键信息已经足够，可以直接使用下方的提示词。',
      'result.questionWhy': '为什么问：{why}',
      'result.answerPlaceholder': '写下你的回答（可跳过）',
      'result.answerAria': '第 {index} 个澄清问题的回答',
      'result.prompt': '结构化提示词',
      'result.plan': '初步执行方案',
      'result.planHint': '按步骤推进；遇到待确认事项，先确认再执行。',
      'result.planHintPending': '部分步骤依赖上面尚未确认的问题；建议先确认再执行。',
      'result.planEmpty': '暂时没有可执行的步骤，请先确认上面的问题后重新生成。',
      'result.acceptance': '验收标准',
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
      'input.hint': 'It does not need to be complete. Missing details are marked as questions or assumptions to verify, never as facts.',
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
      'result.assumptions': 'Assumptions to verify',
      'result.assumptionsHint': 'The model inferred these to fill gaps; they are not your words.',
      'result.questions': 'Questions for you',
      'result.questionsHint': 'Answer and regenerate for a closer fit. You can also skip them for now.',
      'result.questionsClear': 'There is enough to work with. Use the prompt below.',
      'result.questionWhy': 'Why it matters: {why}',
      'result.answerPlaceholder': 'Type your answer (optional)',
      'result.answerAria': 'Answer to clarification question {index}',
      'result.prompt': 'Structured prompt',
      'result.plan': 'Suggested plan',
      'result.planHint': 'Work through the steps; confirm open questions before acting on them.',
      'result.planHintPending': 'Some steps depend on unanswered questions above. Confirm those first.',
      'result.planEmpty': 'No actionable steps yet. Confirm the questions above and generate again.',
      'result.acceptance': 'Acceptance criteria',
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

    function ResultSections(props) {
      const { t, result, mode, questions, answers, onAnswerChange, onCopy, copied, onFill, allowFill, idPrefix } = props;
      const interactive = mode === 'live';
      const qs = Array.isArray(questions) ? questions : (Array.isArray(result.questions) ? result.questions : []);
      const sections = [];

      if (result.restatement || result.goal || (result.understood && result.understood.length > 0)) {
        const children = [h('h3', { key: 'title' }, t('result.understanding'))];
        if (result.restatement) children.push(h('p', { key: 'restatement', className: 'rc-p' }, result.restatement));
        if (result.goal && result.goal !== result.restatement) {
          children.push(h('div', { key: 'goal', className: 'rc-goal' }, h('b', null, t('result.goal')), h('span', null, result.goal)));
        }
        if (result.understood && result.understood.length > 0) {
          children.push(h(
            'div',
            { key: 'stated', style: { marginTop: '10px' } },
            h('div', { className: 'rc-mini-label' }, t('result.stated')),
            renderList(result.understood),
          ));
        }
        sections.push(h('div', { key: 'understanding', className: 'rc-card' }, children));
      }

      if (result.assumptions && result.assumptions.length > 0) {
        sections.push(h(
          'div',
          { key: 'assumptions', className: 'rc-card rc-assumptions' },
          h('h3', null, t('result.assumptions')),
          h('p', { className: 'rc-subhint' }, t('result.assumptionsHint')),
          renderList(result.assumptions),
        ));
      }

      const questionChildren = [h('h3', { key: 'title' }, t('result.questions'))];
      if (qs.length > 0) {
        if (interactive) {
          questionChildren.push(h('p', { key: 'hint', className: 'rc-subhint' }, t('result.questionsHint')));
          qs.forEach((question, index) => {
            questionChildren.push(h(
              'div',
              { key: `question-${index}`, className: 'rc-question' },
              h('label', { className: 'rc-question-title', htmlFor: `${idPrefix}-q-${index}` }, `${index + 1}. ${question.question}`),
              question.why ? h('div', { className: 'rc-question-why' }, t('result.questionWhy', { why: question.why })) : null,
              h('textarea', {
                id: `${idPrefix}-q-${index}`,
                className: 'rc-textarea rc-answer',
                value: answers[index] || '',
                maxLength: MAX_ANSWER,
                placeholder: t('result.answerPlaceholder'),
                'aria-label': t('result.answerAria', { index: index + 1 }),
                onChange: (event) => onAnswerChange(index, event.target.value),
              }),
            ));
          });
        } else {
          questionChildren.push(h(
            'ol',
            { key: 'list', className: 'rc-question-list' },
            qs.map((question, index) => h(
              'li',
              { key: index },
              h('div', { className: 'rc-question-title' }, question.question),
              question.why ? h('div', { className: 'rc-question-why' }, t('result.questionWhy', { why: question.why })) : null,
            )),
          ));
        }
      } else {
        questionChildren.push(h('p', { key: 'clear', className: 'rc-ok' }, t('result.questionsClear')));
      }
      sections.push(h('div', { key: 'questions', className: 'rc-card' }, questionChildren));

      const promptButtons = [];
      if (typeof onCopy === 'function') {
        promptButtons.push(h('button', { key: 'copy', type: 'button', className: 'rc-btn rc-btn-small', onClick: onCopy }, copied ? t('action.copied') : t('action.copy')));
      }
      if (typeof onFill === 'function' && allowFill !== false) {
        promptButtons.push(h('button', { key: 'fill', type: 'button', className: 'rc-btn rc-btn-small rc-btn-primary', onClick: onFill }, t('action.fill')));
      }
      sections.push(h(
        'div',
        { key: 'prompt', className: 'rc-card' },
        h(
          'div',
          { className: 'rc-section-head' },
          h('h3', null, t('result.prompt')),
          promptButtons.length > 0 ? h('div', { className: 'rc-actions rc-head-actions' }, promptButtons) : null,
        ),
        h('pre', { className: 'rc-prompt', tabIndex: 0 }, result.prompt),
      ));

      const steps = Array.isArray(result.plan) ? result.plan : [];
      sections.push(h(
        'div',
        { key: 'plan', className: 'rc-card' },
        h('h3', null, t('result.plan')),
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
      ));

      if (result.acceptance && result.acceptance.length > 0) {
        sections.push(h(
          'div',
          { key: 'acceptance', className: 'rc-card' },
          h('h3', null, t('result.acceptance')),
          h(
            'ul',
            { className: 'rc-check-list' },
            result.acceptance.map((item, index) => h(
              'li',
              { key: index, className: 'rc-check-item' },
              h('span', { className: 'rc-check-mark', 'aria-hidden': true }, '✓'),
              h('span', null, item),
            )),
          ),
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
          const metaParts = [formatTimestamp(item.createdAt, props.locale), item.model || result.model || ''].filter(Boolean);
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
      const [status, setStatus] = useState('idle');
      const [result, setResult] = useState(null);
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

      const generate = async () => {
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
        const selectedModel = parseModelKey(modelKey);
        if (selectedModel) payload.selection = selectedModel;
        const clarifications = questions
          .map((question, index) => ({ question: question.question, answer: String(answers[index] || '').trim() }))
          .filter((item) => item.answer !== '');
        if (clarifications.length > 0) payload.answers = clarifications;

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
          if (typeof data.result.prompt !== 'string' || !data.result.prompt.trim()) {
            throw new Error(t('error.invalidResponse'));
          }
          setResult(data.result);
          setAnswers({});
          setStatus('success');
          setError('');
          notifyHistoryChanged();
          if (data.saveWarning) showToast(String(data.saveWarning));
        } catch (failure) {
          if (controller.signal.aborted || (failure && failure.name === 'AbortError')) return;
          setError(failure && typeof failure.message === 'string' && failure.message ? failure.message : t('error.network'));
          setStatus('error');
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
        }
      };

      const onAnswerChange = (index, value) => {
        setAnswers((previous) => ({ ...previous, [index]: value.slice(0, MAX_ANSWER) }));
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
                { type: 'button', className: 'rc-btn rc-btn-primary', disabled: loading, onClick: generate },
                loading
                  ? t('action.generating')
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
              errorChildren.push(h('button', { key: 'retry', type: 'button', className: 'rc-btn rc-btn-small', onClick: generate }, t('action.retry')));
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
                idPrefix: titleId,
                onCopy: () => copyValue(result.prompt, 'live'),
                copied: copyKey === 'live',
                onFill: () => fillDraft(result.prompt),
                allowFill: true,
              }),
            ));
          }
          bodyChildren.push(h('p', { key: 'footer-tip', className: 'rc-footer-note' }, t('footer.tip')));
        } else {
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
              h('div', { className: 'rc-history-meta' }, [formatTimestamp(item.createdAt, activeLocale), item.model || itemResult.model || ''].filter(Boolean).join(' · ')),
              h('div', { className: 'rc-card' }, h('h3', null, t('history.original')), h('p', { className: 'rc-p' }, item.rawText || '')),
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
            h('div', { className: 'rc-history-meta' }, [formatTimestamp(selected.createdAt, activeLocale), selected.model || itemResult.model || ''].filter(Boolean).join(' · ')),
            h('div', { className: 'rc-card' }, h('h3', null, t('history.original')), h('p', { className: 'rc-p' }, selected.rawText || '')),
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
