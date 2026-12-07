// uxlab: стили виджета. Токены ДС, если они есть на странице, иначе близкие значения.
export const RUNNER_CSS = `
.uxl-root{font-family:inherit;color:var(--c-inputColorTextPrimaryDefault,#1e293b)}
.uxl-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.24);opacity:0;pointer-events:none;transition:opacity .2s;z-index:2147483000}
.uxl-backdrop.on{opacity:1;pointer-events:auto}
.uxl-card{position:fixed;left:16px;bottom:16px;width:380px;max-width:calc(100vw - 32px);box-sizing:border-box;padding:20px;border-radius:16px;background:#fff;box-shadow:0 12px 32px rgba(15,23,42,.18),0 0 0 1px rgba(15,23,42,.06);z-index:2147483001;font-size:14px;line-height:20px}
.uxl-card p{margin:0 0 12px}
.uxl-card.uxl-min .uxl-body{display:none}
.uxl-head{display:flex;align-items:center;gap:12px;margin-bottom:12px;color:var(--c-textColorSecondary,#64748b);font-size:13px}
.uxl-head>span:first-child{font-weight:600;color:inherit}
.uxl-timer{font-variant-numeric:tabular-nums}
.uxl-head .uxl-link{margin-left:auto}
.uxl-rec{margin-left:auto;padding:2px 8px;border-radius:8px;background:#fee2e2;color:#b91c1c;font-size:12px}
.uxl-title{font-size:16px;line-height:24px;font-weight:600;color:var(--c-headersColorHeadingDefault,#0f172a)}
.uxl-task{font-size:16px;line-height:24px}
.uxl-muted{color:var(--c-textColorSecondary,#64748b)}
.uxl-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}
.uxl-btn{height:40px;padding:0 16px;border-radius:12px;border:0;font:inherit;font-weight:500;cursor:pointer}
.uxl-btn:disabled{opacity:.45;cursor:default}
.uxl-primary{background:var(--c-buttonColorBgPrimaryDefault,#5b5fc7);color:#fff}
.uxl-secondary{background:#fff;color:inherit;box-shadow:inset 0 0 0 1px var(--c-tabColorBorderNeutral,#cbd5e1)}
.uxl-link{height:auto;padding:0;background:none;color:var(--c-tabColorBorderPrimaryDefault,#797de2)}
.uxl-scale{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:4px}
.uxl-scale .uxl-btn{padding:0}
.uxl-scale-ends{display:flex;justify-content:space-between;margin-top:6px;font-size:12px;color:var(--c-textColorSecondary,#64748b)}
.uxl-options{display:flex;flex-direction:column;gap:8px}
.uxl-option{display:flex;gap:8px;align-items:flex-start;cursor:pointer}
.uxl-input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:12px;border:1px solid var(--c-tabColorBorderNeutral,#cbd5e1);font:inherit;resize:vertical}
.uxl-note{position:fixed;left:50%;top:16px;transform:translateX(-50%);width:480px;max-width:calc(100vw - 32px);padding:8px;border-radius:14px;background:#fff;box-shadow:0 12px 32px rgba(15,23,42,.18);z-index:2147483002}
`;
