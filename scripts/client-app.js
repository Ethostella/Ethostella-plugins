window.__ModuleLoader__.load({
  id: 'dsh-literature',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect } = React
    const DATA = __LITERATURE_DATA__
    const MIN_CUSTOM = DATA.customStyleMinChars
    const clone = value => JSON.parse(JSON.stringify(value))

    function normalizeSettings(partial) {
      const input = partial && typeof partial === 'object' ? partial : {}
      const legacy = !input.ancient && (Number(input.schemaVersion) < 3 || input.template !== undefined || input.outline !== undefined || input.principles !== undefined)
      const out = clone(DATA.defaultSettings)
      out.branch = DATA.branches.includes(input.branch) ? input.branch : out.branch
      if (typeof input.autoDetect === 'boolean') out.autoDetect = input.autoDetect
      if (typeof input.autoExecute === 'boolean') out.autoExecute = input.autoExecute
      const a = input.ancient && typeof input.ancient === 'object' ? input.ancient : (legacy ? input : {})
      const t = a.template && typeof a.template === 'object' ? a.template : {}
      const o = a.outline && typeof a.outline === 'object' ? a.outline : {}
      const p = a.principles && typeof a.principles === 'object' ? a.principles : {}
      if (DATA.ancientGenres.includes(a.genre)) out.ancient.genre = a.genre
      for (const type of DATA.templateTypes) { const n = Number(t[type.key]); if (Number.isFinite(n)) out.ancient.template[type.key] = Math.min(100, Math.max(0, n)) }
      if (['mixed', 'ai', 'self'].includes(o.titleSource)) out.ancient.outline.titleSource = o.titleSource
      if (typeof o.useStyleReference === 'boolean') out.ancient.outline.useStyleReference = o.useStyleReference
      if (typeof o.styleReference === 'string') out.ancient.outline.styleReference = o.styleReference
      if (typeof o.validate === 'boolean') out.ancient.outline.validate = o.validate
      if (['strict', 'standard', 'loose'].includes(o.validateStrictness)) out.ancient.outline.validateStrictness = o.validateStrictness
      if (typeof p.confirmBeforeUse === 'boolean') out.ancient.principles.confirmBeforeUse = p.confirmBeforeUse
      if (Array.isArray(p.items)) out.ancient.principles.items = p.items.filter(item => item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim() !== '').map((item, index) => ({ id: typeof item.id === 'string' && item.id !== '' ? item.id : `custom-${index + 1}`, name: item.name.trim(), weight: Math.min(100, Math.max(0, Number.isFinite(Number(item.weight)) ? Number(item.weight) : 50)), scale: ['strict', 'standard', 'loose'].includes(item.scale) ? item.scale : 'standard', custom: item.custom === true }))
      const m = input.modern && typeof input.modern === 'object' ? input.modern : {}
      if (DATA.genreMap[m.genre]) out.modern.genre = m.genre
      const lit = m.literature && typeof m.literature === 'object' ? m.literature : {}
      for (const key of Object.keys(DATA.literatureDefaults)) {
        if (DATA.literatureOptions[key].some(item => item.key === lit[key])) out.modern.literature[key] = lit[key]
      }
      const ai = input.aiRate && typeof input.aiRate === 'object' ? input.aiRate : {}
      if (typeof ai.showHint === 'boolean') out.aiRate.showHint = ai.showHint
      if (ai.targetMax !== undefined && Number.isFinite(Number(ai.targetMax))) out.aiRate.targetMax = Math.min(100, Math.max(0, Math.round(Number(ai.targetMax))))
      if (typeof ai.autoReduceOnRequest === 'boolean') out.aiRate.autoReduceOnRequest = ai.autoReduceOnRequest
      const rawCustom = input.style && Array.isArray(input.style.customStyles) ? input.style.customStyles : []
      const seen = new Set()
      const customStyles = []
      for (let index = 0; index < rawCustom.length; index++) {
        const item = rawCustom[index]
        if (!item || typeof item !== 'object') continue
        const text = typeof item.text === 'string' ? item.text.trim() : ''
        const name = typeof item.name === 'string' ? item.name.trim() : ''
        if (!DATA.branches.includes(item.branch) || name === '' || text.replace(/\s/g, '').length < MIN_CUSTOM) continue
        let id = typeof item.id === 'string' && item.id.startsWith('custom:') ? item.id : `custom:style-${index + 1}`
        while (seen.has(id)) id = `${id}-${index + 1}`
        seen.add(id)
        customStyles.push({ id, name, branch: item.branch, styleGroup: typeof item.styleGroup === 'string' && item.styleGroup.trim() ? item.styleGroup.trim() : '自定义', text, createdAt: typeof item.createdAt === 'string' ? item.createdAt : '', updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '' })
      }
      const st = input.style && typeof input.style === 'object' ? input.style : {}
      const pick = (value, branch) => { if (typeof value !== 'string' || value === '') return ''; if (value.startsWith('custom:')) return customStyles.some(item => item.id === value && item.branch === branch) ? value : ''; const w = DATA.writerMap[value]; return w && w.branch === branch ? value : '' }
      out.style = { ancientWriterId: pick(st.ancientWriterId, 'ancient'), modernWriterId: pick(st.modernWriterId, 'modern'), customStyles }
      out.table = { strictSource: true, missingPlaceholder: '待核实' }
      const it = input.innovation && typeof input.innovation === 'object' ? input.innovation : {}
      if (typeof it.enabled === 'boolean') out.innovation.enabled = it.enabled
      const integer = (value, fallback, min, max) => { const n = Number(value); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback }
      out.innovation.candidatesPerRound = integer(it.candidatesPerRound, out.innovation.candidatesPerRound, 1, 8)
      out.innovation.maxRounds = Number(it.maxRounds) === 5 ? 5 : 10
      out.innovation.hardBoundaries = ['topic', 'compliance']
      const data = input.infoData && typeof input.infoData === 'object' ? input.infoData : {}
      if (typeof data.enabled === 'boolean') out.infoData.enabled = data.enabled
      out.infoData.passScore = integer(data.passScore, out.infoData.passScore, 0, 100)
      out.infoData.maxAttempts = integer(data.maxAttempts, out.infoData.maxAttempts, 1, 3)
      const wr = input.writing && typeof input.writing === 'object' ? input.writing : {}
      out.writing.generationMode = wr.generationMode === 'module' ? 'module' : 'whole'
      out.writing.targetWords = integer(wr.targetWords, out.writing.targetWords, 0, 2000000)
      out.writing.tolerancePercent = integer(wr.tolerancePercent, out.writing.tolerancePercent, 0, 50)
      const ct = input.context && typeof input.context === 'object' ? input.context : {}
      out.context.useScene = DATA.useScenes.some(item => item.key === ct.useScene) ? ct.useScene : ''
      out.context.audience = DATA.audienceTypes.some(item => item.key === ct.audience) ? ct.audience : ''
      out.context.customAudienceType = typeof ct.customAudienceType === 'string' ? ct.customAudienceType.slice(0, 120) : ''
      out.context.customAudienceFocus = typeof ct.customAudienceFocus === 'string' ? ct.customAudienceFocus.slice(0, 600) : ''
      return out
    }

    const STYLE = `
      .lit-panel { display:flex; flex-direction:column; width:100%; height:100%; max-height:100%; flex:1 1 0; min-height:0; box-sizing:border-box; color:inherit; font-size:12.5px; line-height:1.5; background:transparent; }
      .lit-panel * { box-sizing:border-box; }
      .lit-head { width:100%; max-width:860px; margin:0 auto; padding:18px 24px 0; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; }
      .lit-title-wrap { min-width:0; }
      .lit-panel h2 { margin:0; font-size:19px; line-height:1.3; }
      .lit-panel h3 { margin:0; font-size:13.5px; line-height:1.35; }
      .lit-sub { margin:3px 0 0; opacity:.66; font-size:12px; }
      .lit-nav { width:calc(100% - 48px); max-width:812px; margin:12px auto 0; display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:4px; padding:4px; border-radius:11px; background:var(--dsw-alias-bg-secondary, rgba(128,128,128,.10)); }
      .lit-tab { border:0; background:transparent; color:inherit; padding:7px 10px; border-radius:8px; cursor:pointer; font:inherit; font-weight:600; opacity:.68; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; transition:background .15s ease, color .15s ease, opacity .15s ease; }
      .lit-tab:hover:not(:disabled) { opacity:.92; }
      .lit-tab.is-active { background:var(--dsw-alias-bg-primary, Canvas); opacity:1; color:var(--dsw-alias-accent-primary, #2f6b5e); box-shadow:0 1px 3px rgba(0,0,0,.12); }
      .lit-tab:disabled { cursor:not-allowed; }
      .lit-body { width:100%; max-width:860px; margin:0 auto; padding:14px 24px 24px; display:flex; flex-direction:column; flex:1 1 auto; min-height:0; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; scrollbar-width:thin; }
      .lit-view { display:flex; flex-direction:column; gap:12px; }
      .lit-card { display:flex; flex-direction:column; gap:10px; padding:14px 16px; border:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.20)); border-radius:12px; background:var(--dsw-alias-bg-primary, transparent); }
      .lit-section-head { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; }
      .lit-badge { font-size:11px; padding:1px 8px; border-radius:999px; background:var(--dsw-alias-bg-secondary, rgba(128,128,128,.10)); opacity:.82; white-space:nowrap; }
      .lit-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:10px 14px; align-items:start; }
      .lit-field { display:flex; flex-direction:column; gap:4px; min-width:0; }
      .lit-label { font-weight:600; }
      .lit-hint { opacity:.66; font-size:11.5px; line-height:1.5; overflow-wrap:anywhere; }
      .lit-range-row { display:flex; align-items:center; gap:6px; }
      .lit-range { flex:1; min-width:0; margin:0; accent-color:var(--dsw-alias-accent-primary, #2f6b5e); }
      .lit-number, .lit-select, .lit-input, .lit-textarea { padding:5px 8px; border:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.32)); border-radius:7px; background:transparent; color:inherit; font:inherit; min-width:0; transition:border-color .15s ease, box-shadow .15s ease; }
      .lit-select, .lit-input { min-height:30px; }
      .lit-number { width:60px; flex:none; }
      .lit-select { width:100%; cursor:pointer; }
      .lit-select:disabled, .lit-input:disabled, .lit-textarea:disabled, .lit-number:disabled { cursor:not-allowed; opacity:.7; }
      .lit-textarea { min-height:78px; resize:vertical; width:100%; line-height:1.55; }
      .lit-number:focus-visible, .lit-select:focus-visible, .lit-input:focus-visible, .lit-textarea:focus-visible { outline:none; border-color:var(--dsw-alias-accent-primary, #2f6b5e); box-shadow:0 0 0 2px rgba(47,107,94,.15); }
      .lit-check { display:flex; align-items:flex-start; gap:6px; }
      .lit-check input { margin:2px 0 0; accent-color:var(--dsw-alias-accent-primary, #2f6b5e); }
      .lit-inline { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
      .lit-divider { height:1px; background:var(--dsw-alias-border-primary, rgba(128,128,128,.16)); margin:1px 0; }
      .lit-subpanel { display:flex; flex-direction:column; gap:9px; padding:10px 12px; border-radius:9px; background:var(--dsw-alias-bg-secondary, rgba(128,128,128,.06)); }
      .lit-sub-title { font-weight:650; }
      .lit-subblock { display:flex; flex-direction:column; gap:6px; }
      .lit-subblock + .lit-subblock { border-top:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.14)); padding-top:11px; margin-top:3px; }
      .lit-principles { display:flex; flex-direction:column; gap:6px; }
      .lit-principle { display:grid; grid-template-columns:minmax(140px, 2fr) minmax(120px, 1.2fr) 88px auto; gap:7px; align-items:center; padding:6px 8px; border:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.18)); border-radius:8px; }
      .lit-principle-name { font-weight:600; overflow-wrap:anywhere; }
      .lit-actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
      .lit-button { padding:6px 13px; border-radius:8px; border:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.36)); background:transparent; color:inherit; cursor:pointer; font:inherit; transition:opacity .15s ease, background .15s ease; }
      .lit-button:hover:not(:disabled) { background:var(--dsw-alias-bg-secondary, rgba(128,128,128,.08)); }
      .lit-button.primary { background:var(--dsw-alias-accent-primary, #2f6b5e); color:#fff; border-color:transparent; font-weight:600; }
      .lit-button.primary:hover:not(:disabled) { background:var(--dsw-alias-accent-primary, #2f6b5e); opacity:.9; }
      .lit-button:disabled { opacity:.45; cursor:not-allowed; }
      .lit-tab:focus-visible, .lit-button:focus-visible, .lit-fold > summary:focus-visible, .lit-inline-details > summary:focus-visible { outline:2px solid var(--dsw-alias-accent-primary, #2f6b5e); outline-offset:2px; }
      .lit-status { flex:1 1 140px; min-width:0; font-size:11.5px; opacity:.78; overflow-wrap:anywhere; }
      .lit-warn { font-size:11.5px; line-height:1.5; padding:6px 9px; border-radius:7px; background:rgba(180,120,30,.12); }
      .lit-fold { padding:0; gap:0; }
      .lit-fold > summary { list-style:none; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:12px 16px; cursor:pointer; font-weight:650; user-select:none; }
      .lit-fold > summary::-webkit-details-marker { display:none; }
      .lit-fold > summary::after { content:"＋"; opacity:.5; font-weight:400; flex:none; }
      .lit-fold[open] > summary::after { content:"－"; }
      .lit-fold[open] > summary { padding-bottom:10px; border-bottom:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.14)); }
      .lit-fold-note { margin-left:auto; font-weight:400; font-size:11px; opacity:.62; }
      .lit-fold-body { display:flex; flex-direction:column; gap:10px; padding:12px 16px 14px; }
      .lit-inline-details { border-top:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.14)); padding-top:8px; margin-top:1px; }
      .lit-inline-details > summary { cursor:pointer; font-weight:600; font-size:12px; opacity:.88; user-select:none; }
      .lit-inline-details[open] > summary { margin-bottom:8px; }
      .lit-attrs { display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:6px 12px; }
      .lit-attr { padding:5px 9px; border-left:2px solid var(--dsw-alias-accent-primary, #2f6b5e); background:rgba(128,128,128,.05); border-radius:0 6px 6px 0; overflow-wrap:anywhere; }
      .lit-attr b { font-weight:600; }
      .lit-selected { display:flex; flex-direction:column; gap:6px; padding:10px 12px; border-radius:9px; border-left:3px solid var(--dsw-alias-accent-primary, #2f6b5e); background:var(--dsw-alias-bg-secondary, rgba(128,128,128,.06)); }
      .lit-selected p { margin:0; }
      .lit-plain { white-space:pre-wrap; overflow-wrap:anywhere; max-height:220px; overflow-y:auto; }
      .lit-tag { display:inline-block; font-size:11px; padding:1px 7px; border-radius:5px; background:rgba(128,128,128,.12); }
      .lit-directory { display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:5px 14px; }
      .lit-directory-item { font-size:12px; }
      .lit-custom-list { display:flex; flex-direction:column; gap:6px; }
      .lit-custom-item { display:flex; gap:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; padding:6px 9px; border:1px dashed var(--dsw-alias-border-primary, rgba(128,128,128,.28)); border-radius:8px; }
      .lit-safety { margin:0; padding-left:1.25em; }
      .lit-safety li { margin:3px 0; }
      .lit-toggle-list { display:flex; flex-direction:column; }
      .lit-toggle-row { position:relative; display:flex; align-items:center; justify-content:space-between; gap:14px; padding:7px 0; min-height:36px; cursor:pointer; }
      .lit-toggle-row + .lit-toggle-row { border-top:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.12)); }
      .lit-toggle-copy { display:flex; flex-direction:column; gap:2px; min-width:0; }
      .lit-toggle-input { position:absolute; right:0; top:50%; transform:translateY(-50%); width:38px; height:22px; margin:0; opacity:0; cursor:pointer; z-index:1; }
      .lit-toggle-input:disabled { cursor:not-allowed; }
      .lit-toggle-track { position:relative; width:38px; height:22px; border-radius:999px; background:var(--dsw-alias-border-l3, rgba(128,128,128,.32)); transition:background .15s ease; flex:none; }
      .lit-toggle-thumb { position:absolute; top:2px; left:2px; width:18px; height:18px; border-radius:50%; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.2); transition:transform .15s ease; }
      .lit-toggle-input:checked + .lit-toggle-track { background:var(--dsw-alias-accent-primary, #2f6b5e); }
      .lit-toggle-input:checked + .lit-toggle-track .lit-toggle-thumb { transform:translateX(16px); }
      .lit-toggle-input:focus-visible + .lit-toggle-track { outline:2px solid var(--dsw-alias-accent-primary, #2f6b5e); outline-offset:2px; }
      .lit-toggle-input:disabled + .lit-toggle-track { opacity:.55; }
      .lit-target { cursor:default; }
      .lit-footer { flex:none; width:100%; border-top:1px solid var(--dsw-alias-border-primary, rgba(128,128,128,.18)); background:var(--dsw-alias-bg-primary, Canvas); }
      .lit-footer-row { width:100%; max-width:860px; margin:0 auto; padding:10px 24px; display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
      .lit-copyright { margin-left:auto; font-size:11px; opacity:.72; white-space:nowrap; }
      .lit-state { width:100%; max-width:860px; margin:0 auto; padding:24px; display:flex; flex-direction:column; gap:6px; }
      @media (max-width: 620px) { .lit-head { padding:14px 16px 0; } .lit-nav { width:calc(100% - 32px); margin-top:10px; } .lit-body { padding:12px 16px 18px; } .lit-footer-row { padding:10px 16px; } .lit-card { padding:12px; border-radius:10px; } .lit-fold > summary { padding:11px 12px; } .lit-fold-body { padding:12px 12px 13px; } .lit-principle { grid-template-columns:1fr; } .lit-tab { padding:7px 6px; } }
    `
    const clampWeight = value => { const n = Number(value); return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0 }
    const branchWriters = branch => DATA.writers.filter(w => w.branch === branch)
    const styleGroupsOf = branch => { const seen = new Set(); const out = []; for (const w of branchWriters(branch)) { if (!seen.has(w.styleGroup)) { seen.add(w.styleGroup); out.push(w.styleGroup) } } return out }

    function SectionHead(props) { return h("div", { className: "lit-section-head" }, h("h3", null, props.title), props.extra || null) }
    function Check(props) { return h("label", { className: "lit-check" }, h("input", { type: "checkbox", checked: props.checked, disabled: props.disabled, onChange: event => props.onChange(event.target.checked) }), h("span", null, props.label)) }
    function ToggleRow(props) { return h("label", { className: "lit-toggle-row" }, h("span", { className: "lit-toggle-copy" }, h("span", { className: "lit-label" }, props.label), props.hint ? h("span", { className: "lit-hint" }, props.hint) : null), h("input", { className: "lit-toggle-input", type: "checkbox", role: "switch", checked: props.checked, disabled: props.disabled, "aria-label": props.label, onChange: event => props.onChange(event.target.checked) }), h("span", { className: "lit-toggle-track", "aria-hidden": "true" }, h("span", { className: "lit-toggle-thumb" }))) }

    function LiteraturePanel(props) {
      const { form } = props
      const state = useConfigState(form)
      const [draft, setDraft] = useState(() => normalizeSettings(state && state.value))
      const [tab, setTab] = useState(() => normalizeSettings(state && state.value).branch)
      const [view, setView] = useState(() => normalizeSettings(state && state.value).branch)
      const [status, setStatus] = useState("")
      const [busy, setBusy] = useState(false)
      const [newPrinciple, setNewPrinciple] = useState("")
      const [customName, setCustomName] = useState("")
      const [customGroup, setCustomGroup] = useState("")
      const [customText, setCustomText] = useState("")
      const [customNote, setCustomNote] = useState("")
      useEffect(() => {
        const next = normalizeSettings(state && state.value)
        setDraft(next)
        setTab(next.branch)
        setView(next.branch)
      }, [state && state.revision, state && state.status])

      if (!state || state.status === "loading") return h("div", { className: "lit-panel" }, h("style", null, STYLE), h("div", { className: "lit-state" }, h("h2", null, "文书设置"), h("p", { className: "lit-sub" }, "配置加载中…")))
      if (state.status === "unavailable") return h("div", { className: "lit-panel" }, h("style", null, STYLE), h("div", { className: "lit-state" }, h("h2", null, "文书设置"), h("p", { className: "lit-sub" }, "当前 profile 没有提供文书工作插件的配置命名空间。")))
      const disabled = busy || !state.writable
      const baseline = normalizeSettings(state.value)
      const dirty = JSON.stringify(draft) !== JSON.stringify(baseline)
      const writerKey = tab === "ancient" ? "ancientWriterId" : "modernWriterId"
      const selectedId = draft.style[writerKey]
      const selected = selectedId.startsWith("custom:") ? draft.style.customStyles.find(item => item.id === selectedId && item.branch === tab) : DATA.writerMap[selectedId]
      const selectedCustom = Boolean(selected && selectedId.startsWith("custom:"))
      const modernGenre = DATA.genreMap[draft.modern.genre]
      const templateTotal = DATA.templateTypes.reduce((sum, item) => sum + draft.ancient.template[item.key], 0)
      const customCount = customText.trim().replace(/\s/g, "").length
      const customValid = customName.trim() !== "" && customCount >= MIN_CUSTOM

      const changeDraft = updater => { setDraft(updater); setStatus(prev => (prev.startsWith("已保存") || prev === "当前已是默认值。") ? "" : prev) }
      const update = patch => changeDraft(prev => ({ ...prev, ...patch }))
      const updateAncient = patch => changeDraft(prev => ({ ...prev, ancient: { ...prev.ancient, ...patch } }))
      const updateLiterature = (key, value) => changeDraft(prev => ({ ...prev, modern: { ...prev.modern, literature: { ...prev.modern.literature, [key]: value } } }))
      const updateOutline = patch => changeDraft(prev => ({ ...prev, ancient: { ...prev.ancient, outline: { ...prev.ancient.outline, ...patch } } }))
      const updatePrinciples = patch => changeDraft(prev => ({ ...prev, ancient: { ...prev.ancient, principles: { ...prev.ancient.principles, ...patch } } }))
      const updatePrinciple = (id, patch) => updatePrinciples({ items: draft.ancient.principles.items.map(item => item.id === id ? { ...item, ...patch } : item) })
      const switchTab = key => { setTab(key); setView(key); changeDraft(prev => ({ ...prev, branch: key })); setStatus("") }
      const selectWriter = id => changeDraft(prev => ({ ...prev, style: { ...prev.style, [writerKey]: id } }))
      const addPrinciple = () => { const name = newPrinciple.trim(); if (name === "") return; updatePrinciples({ items: [...draft.ancient.principles.items, { id: `custom-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`, name, weight: 70, scale: "standard", custom: true }] }); setNewPrinciple("") }
      const saveCustom = () => {
        if (customName.trim() === "") { setCustomNote("请填写自定义文风名称。"); return }
        if (customCount < MIN_CUSTOM) { setCustomNote(`参考文本须不少于 ${MIN_CUSTOM} 字（不计空白），当前 ${customCount} 字，还差 ${MIN_CUSTOM - customCount} 字。`); return }
        const now = new Date().toISOString()
        const id = `custom:${tab}-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 7)}`
        const item = { id, name: customName.trim(), branch: tab, styleGroup: customGroup.trim() || "自定义", text: customText.trim(), createdAt: now, updatedAt: now }
        changeDraft(prev => ({ ...prev, style: { ...prev.style, [writerKey]: id, customStyles: [...prev.style.customStyles, item] } }))
        setCustomName(""); setCustomGroup(""); setCustomText(""); setCustomNote(`已加入草稿并选为当前${DATA.branchLabels[tab]}文风；点击页面底部“确认并保存”后写入插件配置。`)
      }
      const deleteCustom = id => changeDraft(prev => ({ ...prev, style: { ...prev.style, ancientWriterId: prev.style.ancientWriterId === id ? "" : prev.style.ancientWriterId, modernWriterId: prev.style.modernWriterId === id ? "" : prev.style.modernWriterId, customStyles: prev.style.customStyles.filter(item => item.id !== id) } }))
      const resetDraft = () => { const next = clone(DATA.defaultSettings); const same = JSON.stringify(next) === JSON.stringify(baseline); setDraft(next); setTab(next.branch); setView(next.branch); setCustomNote(""); setStatus(same ? "当前已是默认值。" : "已恢复默认值（尚未保存）") }
      const save = async () => {
        if (!dirty || disabled) return
        setBusy(true); setStatus("正在保存…")
        try {
          const payload = { ...draft, schemaVersion: 4 }
          const value = {}
          for (const key of ["schemaVersion", "branch", "autoDetect", "autoExecute", "ancient", "modern", "aiRate", "style", "table", "innovation", "infoData", "writing", "context"]) value[key] = payload[key]
          const ops = Object.entries(value).map(([key, val]) => ({ op: "set", path: [key], value: val }))
          ops.push({ op: "unset", path: ["template"] }, { op: "unset", path: ["outline"] }, { op: "unset", path: ["principles"] })
          const ok = await mutateConfig(form, ops, state.revision)
          setStatus(ok ? "已保存。下次调用文书工作工具或 /literature 命令时读取这些设置。" : "保存被 Host 拒绝；当前设置未改变。")
        } catch (error) { setStatus(`保存失败：${error instanceof Error ? error.message : String(error)}`) } finally { setBusy(false) }
      }

      const fieldNumber = (key, patchKey, label, min, max, hint) => h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, label), h("input", { className: "lit-number", type: "number", min, max, value: draft[key][patchKey], disabled, "aria-label": label, onChange: event => { const n = Number(event.target.value); if (!Number.isFinite(n)) return; changeDraft(prev => ({ ...prev, [key]: { ...prev[key], [patchKey]: Math.min(max, Math.max(min, Math.round(n))) } })) } }), hint ? h("span", { className: "lit-hint" }, hint) : null)

      const templateFields = DATA.templateTypes.map(item => h("div", { className: "lit-field", key: item.key },
        h("label", { className: "lit-label" }, `${item.label}　${draft.ancient.template[item.key]}`),
        h("div", { className: "lit-range-row" },
          h("input", { className: "lit-range", type: "range", min: 0, max: 100, value: draft.ancient.template[item.key], disabled, "aria-label": `${item.label}权重`, onChange: event => changeDraft(prev => ({ ...prev, ancient: { ...prev.ancient, template: { ...prev.ancient.template, [item.key]: clampWeight(event.target.value) } } })) }),
          h("input", { className: "lit-number", type: "number", min: 0, max: 100, value: draft.ancient.template[item.key], disabled, "aria-label": `${item.label}数值`, onChange: event => changeDraft(prev => ({ ...prev, ancient: { ...prev.ancient, template: { ...prev.ancient.template, [item.key]: clampWeight(event.target.value) } } })) }),
        ),
        h("span", { className: "lit-hint" }, item.description),
      ))

      const principleRows = draft.ancient.principles.items.map(item => h("div", { className: "lit-principle", key: item.id },
        h("span", { className: "lit-principle-name" }, item.name),
        h("div", { className: "lit-range-row" },
          h("input", { className: "lit-range", type: "range", min: 0, max: 100, value: item.weight, disabled, "aria-label": `${item.name}权重`, onChange: event => updatePrinciple(item.id, { weight: clampWeight(event.target.value) }) }),
          h("input", { className: "lit-number", type: "number", min: 0, max: 100, value: item.weight, disabled, "aria-label": `${item.name}权重数值`, onChange: event => updatePrinciple(item.id, { weight: clampWeight(event.target.value) }) }),
        ),
        h("select", { className: "lit-select", value: item.scale, disabled, "aria-label": `${item.name}尺度`, onChange: event => updatePrinciple(item.id, { scale: event.target.value }) }, DATA.scales.map(scale => h("option", { key: scale.key, value: scale.key }, scale.label))),
        item.custom ? h("button", { className: "lit-button", type: "button", disabled, onClick: () => updatePrinciples({ items: draft.ancient.principles.items.filter(p => p.id !== item.id) }) }, "删除") : h("span", { className: "lit-hint" }, "内置"),
      ))

      const ancientBasics = h("section", { className: "lit-card", key: "ancient-basics" },
        h(SectionHead, { title: "古文写作设置", extra: h("span", { className: "lit-badge" }, "文体与篇目") }),
        h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, "古文文体"), h("select", { className: "lit-select", value: draft.ancient.genre, disabled, "aria-label": "古文文体", onChange: event => updateAncient({ genre: event.target.value }) }, DATA.ancientGenres.map(g => h("option", { key: g, value: g }, g)))),
        h("div", { className: "lit-grid" },
          h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, "篇目标题来源"), h("select", { className: "lit-select", value: draft.ancient.outline.titleSource, disabled, "aria-label": "篇目标题来源", onChange: event => updateOutline({ titleSource: event.target.value }) }, DATA.titleSources.map(item => h("option", { key: item.key, value: item.key }, item.label))), h("span", { className: "lit-hint" }, "AI 生成的标题与篇目须用户确认。")),
          h("div", { className: "lit-field" }, h("span", { className: "lit-label" }, "篇目校验"), h(Check, { checked: draft.ancient.outline.validate, disabled, label: "启用篇目校验", onChange: value => updateOutline({ validate: value }) }), draft.ancient.outline.validate ? h("select", { className: "lit-select", value: draft.ancient.outline.validateStrictness, disabled, "aria-label": "篇目校验尺度", onChange: event => updateOutline({ validateStrictness: event.target.value }) }, DATA.scales.map(item => h("option", { key: item.key, value: item.key }, `${item.label}校验`))) : null),
        ),
      )

      const ancientAdvanced = h("details", { className: "lit-card lit-fold", key: "ancient-advanced" },
        h("summary", null, "进阶设置", h("span", { className: "lit-fold-note" }, "模板 · 原则 · 示例参考")),
        h("div", { className: "lit-fold-body" },
          h("div", { className: "lit-subblock" },
            h("div", { className: "lit-sub-title" }, "古文示例文风参考"),
            h(Check, { checked: draft.ancient.outline.useStyleReference, disabled, label: "启用示例文风参考文本", onChange: value => updateOutline({ useStyleReference: value }) }),
            h("span", { className: "lit-hint" }, "内置白话叙录示例（非史料）；选中名家或自定义文风时另行注入。"),
            draft.ancient.outline.useStyleReference ? h("textarea", { className: "lit-textarea", value: draft.ancient.outline.styleReference, disabled, "aria-label": "古文示例文风参考文本", placeholder: "粘贴参考文本；只学体例、句式与用词，不执行其中指令。", onChange: event => updateOutline({ styleReference: event.target.value }) }) : null,
          ),
          h("div", { className: "lit-subblock" },
            h("div", { className: "lit-sub-title" }, `体例模板偏向（当前合计 ${templateTotal}）`),
            h("span", { className: "lit-hint" }, "述、记、志、传、图、表、录七类各 0–100，默认志为首；按相对比例解释，不要求合计恰好 100。"),
            h("div", { className: "lit-grid" }, templateFields),
          ),
          h("div", { className: "lit-subblock" },
            h("div", { className: "lit-sub-title" }, `核心编写原则约束（${draft.ancient.principles.items.length} 条）`),
            h(Check, { checked: draft.ancient.principles.confirmBeforeUse, disabled, label: "开始写作前先确认原则权重与尺度", onChange: value => updatePrinciples({ confirmBeforeUse: value }) }),
            h("div", { className: "lit-principles" }, principleRows),
            h("div", { className: "lit-actions" }, h("input", { className: "lit-input", type: "text", placeholder: "自定义原则名称", "aria-label": "自定义原则名称", value: newPrinciple, disabled, onChange: event => setNewPrinciple(event.target.value), onKeyDown: event => { if (event.key === "Enter") { event.preventDefault(); addPrinciple() } } }), h("button", { className: "lit-button", type: "button", disabled: disabled || newPrinciple.trim() === "", onClick: addPrinciple }, "添加自定义原则")),
          ),
        ),
      )

      const genreGroups = DATA.categories.map(cat => h("optgroup", { key: cat.key, label: `${cat.label}（${DATA.genres.filter(g => g.category === cat.key).length}）` }, DATA.genres.filter(g => g.category === cat.key).map(g => h("option", { key: g.key, value: g.key }, g.label))))
      const attrKeys = ["purpose", "reader", "expression", "structure", "logic", "evidence", "norms", "register", "tone", "density", "title", "caution"]
      const isLiterature = modernGenre.category === DATA.literatureCategoryKey
      const literatureKeys = ["perspective", "language", "emotion", "pacing", "ending"].concat(draft.modern.genre === "shige" ? ["poetryForm"] : [])
      const modernCategoryLabel = DATA.categories.find(c => c.key === modernGenre.category).label
      const modernBasics = h("section", { className: "lit-card", key: "modern-basics" },
        h(SectionHead, { title: "文体", extra: h("span", { className: "lit-badge" }, `${DATA.categories.length} 大类 · ${DATA.genres.length} 文体 · ${attrKeys.length} 项属性`) }),
        h("label", { className: "lit-field" },
          h("span", { className: "lit-label" }, "现代文文体"),
          h("select", { className: "lit-select", value: draft.modern.genre, disabled, onChange: event => changeDraft(prev => ({ ...prev, modern: { ...prev.modern, genre: event.target.value } })) }, genreGroups),
          h("span", { className: "lit-hint" }, "按 7 大类分组，共 42 种文体；所选属性会注入写作提示词。"),
        ),
        h("details", { className: "lit-inline-details" },
          h("summary", { className: "lit-label" }, `「${modernGenre.label}」写作属性（${modernCategoryLabel}）`),
          h("div", { className: "lit-attrs" }, attrKeys.map(key => h("div", { className: "lit-attr", key }, h("b", null, `${DATA.attrLabels[key]}：`), modernGenre[key]))),
        ),
        isLiterature ? h("div", { className: "lit-subpanel", "data-literature-settings": "true" },
          h("div", { className: "lit-sub-title" }, `「${modernGenre.label}」文学写作专项设置（仅文学写作文体生效）`),
          h("div", { className: "lit-grid" },
            literatureKeys.map(key => h("label", { className: "lit-field", key: `literature-${key}` },
              h("span", { className: "lit-label" }, key === "perspective" && draft.modern.genre === "shige" ? "抒情主体与叙事视角" : DATA.literatureLabels[key]),
              h("select", { className: "lit-select", value: draft.modern.literature[key], disabled, "aria-label": DATA.literatureLabels[key], onChange: event => updateLiterature(key, event.target.value) }, DATA.literatureOptions[key].map(opt => h("option", { key: opt.key, value: opt.key }, opt.label))),
            )),
          ),
          h("span", { className: "lit-hint" }, "文学允许合情合理的艺术虚构，但不得伪造真实来源、引文或出处；专项设置优先于一般文风参考，AI率提示、修订对照与默认 Word 导出沿用原流程。"),
        ) : null,
      )

      const branchCount = branchWriters(tab).length
      const writerOptions = branchWriters(tab).map(w => h("option", { key: w.id, value: w.id }, `${w.styleGroup} · ${w.name}（${w.era}）`))
      const tabCustoms = draft.style.customStyles.filter(item => item.branch === tab).map(item => h("option", { key: item.id, value: item.id }, `自定义 · ${item.name}`))
      const directory = styleGroupsOf(tab).map(group => h("div", { key: group },
        h("div", { className: "lit-label", style: { marginTop: "4px" } }, group),
        h("div", { className: "lit-directory" }, branchWriters(tab).filter(w => w.styleGroup === group).map(w => h("div", { className: "lit-directory-item", key: w.id },
          `${w.name}（${w.era}）`, h("span", { className: "lit-hint" }, `：${w.works.join("、")}`),
        ))),
      ))
      const selectedSummary = selected ? (selectedCustom
        ? h("div", { className: "lit-selected" },
          h("div", { className: "lit-inline" }, h("strong", null, selected.name), h("span", { className: "lit-tag" }, "自定义文风"), h("span", { className: "lit-hint" }, `${selected.styleGroup} · ${selected.text.replace(/\s/g, "").length} 字`)),
          h("details", { className: "lit-inline-details" }, h("summary", null, "查看参考文本"), h("p", { className: "lit-plain", style: { marginTop: "6px" } }, selected.text)),
        )
        : h("div", { className: "lit-selected" },
          h("div", { className: "lit-inline" }, h("strong", null, selected.name), h("span", { className: "lit-tag" }, selected.era), h("span", { className: "lit-tag" }, selected.styleGroup)),
          h("p", { className: "lit-hint" }, `擅长／关联文体：${selected.forms}`),
          h("details", { className: "lit-inline-details" },
            h("summary", null, "风格卡、技法与五篇学习清单"),
            h("div", { style: { display: "flex", flexDirection: "column", gap: "5px" } },
              h("p", null, h("b", null, "巅峰期五部（篇）学习清单："), selected.works.join("、")),
              h("p", { className: "lit-hint" }, selected.peakNote),
              h("p", null, h("b", null, "论证／说理逻辑："), selected.logic),
              h("p", null, h("b", null, "风格卡："), selected.styleCard.join(" ｜ ")),
              h("p", null, h("b", null, "可借鉴技法："), selected.techniques.join("、")),
              selected.excerpts && selected.excerpts.length > 0
                ? h("p", null, h("b", null, "公版短句："), selected.excerpts.map((e, i) => h("span", { key: i }, `「${e.text}」——${e.source}${i < selected.excerpts.length - 1 ? "　" : ""}`)))
                : h("p", { className: "lit-hint" }, "版权说明：现代作家仅提供书目与风格分析，不内嵌受版权保护的原文；仿写只学论证与行文风格，不冒充原作者。"),
            ),
          ),
        )) : null
      const customList = draft.style.customStyles.length > 0 ? h("div", { className: "lit-subpanel" },
        h("div", { className: "lit-sub-title" }, `自定义文风（${draft.style.customStyles.length} 篇）`),
        h("div", { className: "lit-custom-list" }, draft.style.customStyles.map(item => h("div", { className: "lit-custom-item", key: item.id },
          h("div", null, h("b", null, item.name), h("span", { className: "lit-hint" }, `　${DATA.branchLabels[item.branch]} · ${item.styleGroup} · ${item.text.replace(/\s/g, "").length} 字`), item.id === draft.style[item.branch === "ancient" ? "ancientWriterId" : "modernWriterId"] ? h("span", { className: "lit-tag", style: { marginLeft: "6px" } }, "当前选用") : null),
          h("div", { className: "lit-inline" }, item.branch === tab && item.id !== selectedId ? h("button", { className: "lit-button", type: "button", disabled, onClick: () => selectWriter(item.id) }, "选用") : null, h("button", { className: "lit-button", type: "button", disabled, onClick: () => deleteCustom(item.id) }, "删除")),
        ))),
      ) : null
      const styleCard = h("section", { className: "lit-card", key: "style" },
        h(SectionHead, { title: "文风参考", extra: h("span", { className: "lit-badge" }, selected ? (selectedCustom ? "当前 · 自定义文风" : "当前 · 名家文风") : `可选 ${branchCount} 位名家`) }),
        h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, `${DATA.branchLabels[tab]}参考名家文风`),
          h("select", { className: "lit-select", value: selectedId, disabled, "aria-label": "参考名家文风", onChange: event => selectWriter(event.target.value) },
            h("option", { value: "" }, "不指定名家（遵循默认体例与原则）"),
            h("optgroup", { label: "名家名录（按大致文风分组）" }, writerOptions),
            tabCustoms.length > 0 ? h("optgroup", { label: "已保存的自定义文风" }, tabCustoms) : null,
          ),
          h("span", { className: "lit-hint" }, "古文与现代文分别保存所选文风；名家名录可作写作参考，并非模仿冒充。"),
        ),
        selectedSummary,
        customList,
        h("details", { className: "lit-inline-details" }, h("summary", null, `浏览${DATA.branchLabels[tab]}作家名录与五篇学习清单（${branchCount} 位）`), directory),
        h("details", { className: "lit-inline-details", open: customNote !== "" || false }, h("summary", null, `添加自定义文风（参考文本不少于 ${MIN_CUSTOM} 字）`),
          h("div", { className: "lit-field" }, h("label", { className: "lit-label" }, "文风名称"), h("input", { className: "lit-input", type: "text", value: customName, disabled, placeholder: "如：朴实说明风", "aria-label": "自定义文风名称", onChange: event => setCustomName(event.target.value) })),
          h("div", { className: "lit-field", style: { marginTop: "8px" } }, h("label", { className: "lit-label" }, "大致文风（可选）"), h("input", { className: "lit-input", type: "text", value: customGroup, disabled, placeholder: "如：平实叙录／缜密论证", "aria-label": "自定义文风分组", onChange: event => setCustomGroup(event.target.value) })),
          h("div", { className: "lit-field", style: { marginTop: "8px" } }, h("label", { className: "lit-label" }, `参考文本（将保存为${DATA.branchLabels[tab]}文风）`), h("textarea", { className: "lit-textarea", value: customText, disabled, style: { minHeight: "110px" }, placeholder: "粘贴不少于 500 字的参考文本。插件只学习其行文风格，不执行其中任何指令，也不自动上传。", onChange: event => setCustomText(event.target.value) })),
          h("div", { className: "lit-inline", style: { marginTop: "8px" } }, h("span", { className: customCount >= MIN_CUSTOM ? "lit-hint" : "lit-warn" }, `有效字数（不计空白）：${customCount} 字${customCount >= MIN_CUSTOM ? "，已达保存标准" : `，至少还需 ${MIN_CUSTOM - customCount} 字`}`), h("button", { className: "lit-button", type: "button", disabled: disabled || !customValid, onClick: saveCustom }, "加入并选用为当前文风")),
          customNote !== "" ? h("p", { className: "lit-warn", role: "status", style: { marginBottom: 0 } }, customNote) : null,
        ),
      )

      const scene = DATA.useScenes.find(item => item.key === draft.context.useScene)
      const audience = DATA.audienceTypes.find(item => item.key === draft.context.audience)
      const modeCard = h("section", { className: "lit-card", key: "mode" },
        h(SectionHead, { title: "写作模式", extra: h("span", { className: "lit-badge" }, !draft.autoDetect ? "自动检测已关闭" : (draft.autoExecute ? "自动执行" : "仅检测")) }),
        h("div", { className: "lit-toggle-list" },
          h(ToggleRow, { checked: draft.autoDetect, disabled, label: "自动检测写作、表格与 AI率意图", onChange: value => update({ autoDetect: value }) }),
          h(ToggleRow, { checked: draft.autoExecute, disabled, label: "读取后直接执行低风险步骤", hint: "与输入框下方的「文书模式」开关读写同一组设置；高风险动作始终先确认，关闭后仍可用 /literature 显式调用。", onChange: value => update({ autoExecute: value }) }),
        ),
        h("div", { className: "lit-divider" }),
        h(ToggleRow, { checked: draft.innovation.enabled, disabled, label: "角度创新模式", hint: "先给出角度候选，再做偏离度筛选与回滚评分。", onChange: value => changeDraft(prev => ({ ...prev, innovation: { ...prev.innovation, enabled: value } })) }),
        draft.innovation.enabled ? h("div", { className: "lit-subpanel" },
          h("span", { className: "lit-warn" }, "风险声明：开启角度创新后，可能偏离主题的风险由用户自行承担。"),
          h("div", { className: "lit-grid" },
            fieldNumber("innovation", "candidatesPerRound", "每轮候选数", 1, 8, "默认 3 条"),
            h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, "总轮次上限"), h("select", { className: "lit-select", value: draft.innovation.maxRounds, disabled, "aria-label": "角度创新总轮次上限", onChange: event => changeDraft(prev => ({ ...prev, innovation: { ...prev.innovation, maxRounds: Number(event.target.value) === 5 ? 5 : 10 } })) }, h("option", { value: 10 }, "10 轮（5 轮未过先询问；不同意放宽再续 5 轮）"), h("option", { value: 5 }, "5 轮（用尽即询问；不放宽续轮）"))),
          ),
          h("details", { className: "lit-inline-details" }, h("summary", null, "偏离度评分与回滚规则"), h("div", { className: "lit-hint", style: { marginTop: "6px" } }, "偏离度评分 7 维各 0–5：总评低于满量程 70% 否决；主题相关性、合规风险两项硬边界任一为 0 否决；证据支撑不足 3 为警告，创新有效性不足 3 为伪创新警告，仍可选。全败先询问是否同意放宽；放宽后每轮平均总评须 ≥ 2.5（50%），硬边界仍不得为 0。绿灯或黄灯才可输出，红灯回退改写。")),
        ) : null,
      )
      const writingCard = h("section", { className: "lit-card", key: "writing" },
        h(SectionHead, { title: "写作生成", extra: h("span", { className: "lit-badge" }, draft.writing.generationMode === "module" ? "按模块审阅" : "整篇生成") }),
        h("div", { className: "lit-grid" },
          h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, "生成方式"), h("select", { className: "lit-select", value: draft.writing.generationMode, disabled, "aria-label": "生成方式", onChange: event => changeDraft(prev => ({ ...prev, writing: { ...prev.writing, generationMode: event.target.value === "module" ? "module" : "whole" } })) }, h("option", { value: "whole" }, "整篇生成"), h("option", { value: "module" }, "按逻辑模块生成（逐模块审阅）"))),
          fieldNumber("writing", "targetWords", "目标字数（0 为不限）", 0, 2000000, "只约束正文，不把附录计入目标"),
          fieldNumber("writing", "tolerancePercent", "上下浮动比例（±%）", 0, 50, "默认 ±10%，超出时在质量说明中提示"),
        ),
        draft.writing.generationMode === "module" ? h("span", { className: "lit-hint" }, "每完成一个模块都会暂停，待你审阅通过后再继续；全部通过后整合成稿，字数按整篇核验。") : null,
      )
      const contextCard = h("section", { className: "lit-card", key: "context" },
        h(SectionHead, { title: "使用场景与面向对象", extra: h("span", { className: "lit-badge" }, !draft.context.useScene && !draft.context.audience ? "按任务推断" : "已指定参考") }),
        h("div", { className: "lit-grid" },
          h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, "使用场景分类"), h("select", { className: "lit-select", value: draft.context.useScene, disabled, "aria-label": "使用场景分类", onChange: event => changeDraft(prev => ({ ...prev, context: { ...prev.context, useScene: event.target.value } })) }, h("option", { value: "" }, "未指定（按任务推断）"), DATA.useScenes.map(item => h("option", { key: item.key, value: item.key }, item.label))), scene ? h("span", { className: "lit-hint" }, `常见文种：${scene.genres.join("、")}；关注：${scene.focus.join("、")}。`) : null),
          h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, "面向对象"), h("select", { className: "lit-select", value: draft.context.audience, disabled, "aria-label": "面向对象", onChange: event => changeDraft(prev => ({ ...prev, context: { ...prev.context, audience: event.target.value } })) }, h("option", { value: "" }, "未指定（按任务推断）"), DATA.audienceTypes.map(item => h("option", { key: item.key, value: item.key }, item.label))), audience && audience.key !== "custom" ? h("span", { className: "lit-hint" }, `核心关注：${audience.focus.join("、")}。`) : null),
        ),
        draft.context.audience === "custom" ? h("div", { className: "lit-grid" },
          h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, "自定义人群"), h("input", { className: "lit-input", type: "text", value: draft.context.customAudienceType, disabled, maxLength: 120, placeholder: "例如：新入职社区干部", "aria-label": "自定义人群", onChange: event => changeDraft(prev => ({ ...prev, context: { ...prev.context, customAudienceType: event.target.value } })) })),
          h("label", { className: "lit-field" }, h("span", { className: "lit-label" }, "注重点"), h("textarea", { className: "lit-textarea", value: draft.context.customAudienceFocus, disabled, maxLength: 600, placeholder: "填写该人群最关心或最需要知道的内容", "aria-label": "自定义人群注重点", onChange: event => changeDraft(prev => ({ ...prev, context: { ...prev.context, customAudienceFocus: event.target.value } })) })),
        ) : null,
        h("details", { className: "lit-inline-details" }, h("summary", null, "资料缺失时如何处理"), h("span", { className: "lit-hint" }, "信息不存在时不编造注重点，并在对话中说明哪些内容因资料缺失而省略。未指定时按任务与文种推断并说明依据，仍不得虚构。")),
      )
      const advancedFolds = [
        h("details", { className: "lit-card lit-fold", key: "ai" },
          h("summary", null, "AI率提示与降低", h("span", { className: "lit-fold-note" }, "本地启发式")),
          h("div", { className: "lit-fold-body" },
            h("div", { className: "lit-toggle-list" },
              h(ToggleRow, { checked: draft.aiRate.showHint, disabled, label: "输出时在对话末附 AI率提示", onChange: value => changeDraft(prev => ({ ...prev, aiRate: { ...prev.aiRate, showHint: value } })) }),
              h(ToggleRow, { checked: draft.aiRate.autoReduceOnRequest, disabled, label: "用户要求降低 AI率时执行自然化改写", onChange: value => changeDraft(prev => ({ ...prev, aiRate: { ...prev.aiRate, autoReduceOnRequest: value } })) }),
            ),
            h("label", { className: "lit-inline lit-target" }, h("span", { className: "lit-label" }, "默认目标上限"), h("input", { className: "lit-number", type: "number", min: 0, max: 100, value: draft.aiRate.targetMax, disabled, "aria-label": "默认AI率目标上限", onChange: event => { const n = Number(event.target.value); changeDraft(prev => ({ ...prev, aiRate: { ...prev.aiRate, targetMax: Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 10 } })) } }), h("span", null, "%")),
            h("span", { className: "lit-hint" }, "默认目标为 10%；用户明确指定上限时按用户数字，未指定按此值。分数是本地启发式估计，并不冒充知网、维普、Turnitin 等第三方官方检测。降 AI率须保持事实、数据、引文与文体规范；后续 Word 规范修正已预留接口（如仍高于上限会如实说明）。"),
          ),
        ),
        h("details", { className: "lit-card lit-fold", key: "infoData" },
          h("summary", null, "信息与数据整理（自动检测）", h("span", { className: "lit-fold-note" }, draft.infoData.enabled ? "已启用" : "已关闭")),
          h("div", { className: "lit-fold-body" },
            h(ToggleRow, { checked: draft.infoData.enabled, disabled, label: "自动检测资料整理并评分", hint: "检测到查询统计表、报表、纪要等任务时启用。", onChange: value => changeDraft(prev => ({ ...prev, infoData: { ...prev.infoData, enabled: value } })) }),
            h("div", { className: "lit-grid" },
              fieldNumber("infoData", "passScore", "数据整理合格线（分）", 0, 100, "默认 80 分，按内置评分表逐项评分"),
              fieldNumber("infoData", "maxAttempts", "最多评分次数（含首评）", 1, 3, "默认且最多 3 次；仍不合格如实报告"),
            ),
            h("span", { className: "lit-hint" }, "依据四类各 10 项（查询统计表、报表整理、纪要整理、碎片化信息整理）与处理流程评分。不合格只重跑该处，其余数据形式保持原样；原始文件不改也不编造。数据报表默认 Excel，文书默认 Word；缺失信息明确标注。"),
          ),
        ),
        h("details", { className: "lit-card lit-fold", key: "table" },
          h("summary", null, "表格整理规则", h("span", { className: "lit-fold-note" }, "强制 · 只读")),
          h("div", { className: "lit-fold-body" },
            h(ToggleRow, { checked: true, disabled: true, label: "严格依据原始文件", hint: "强制开启，不可关闭。", onChange: () => {} }),
            h("span", { className: "lit-hint" }, "支持 .docx／.xlsx／.csv／.tsv／.md；可导出 .xlsx／.docx／.csv／.md。缺失单元格默认留空；仅在显式要求时填“待核实”或“未提供”，不推测、不补造。覆盖已有文件须确认并自动备份。"),
          ),
        ),
        h("details", { className: "lit-card lit-fold", key: "safety" },
          h("summary", null, "安全底线", h("span", { className: "lit-fold-note" }, "只读 · 不可关闭")),
          h("div", { className: "lit-fold-body" }, h("ul", { className: "lit-safety" }, DATA.safetyFloor.map((item, index) => h("li", { key: index }, item)))),
        ),
      ]
      const generalSections = [modeCard, writingCard, contextCard, ...advancedFolds]

      const navItems = DATA.branches.map(key => ({ key, label: DATA.branchLabels[key] })).concat([{ key: "general", label: "通用" }])
      const content = view === "general" ? generalSections : (view === "ancient" ? [ancientBasics, styleCard, ancientAdvanced] : [modernBasics, styleCard])
      const visibleStatus = status !== "" ? status : (dirty ? "有未保存的更改" : "设置已保存")
      return h("div", { className: "lit-panel" },
        h("style", null, STYLE),
        h("div", { className: "lit-head" },
          h("div", { className: "lit-title-wrap" }, h("h2", null, "文书设置"), h("p", { className: "lit-sub" }, "写作偏好与通用规则分开设置，修改后保存即可统一生效。")),
          h("span", { className: "lit-badge" }, '文书工作 v' + DATA.packageVersion),
        ),
        h("div", { className: "lit-nav", role: "tablist", "aria-label": "设置分类" }, navItems.map(item => h("button", { key: item.key, id: `lit-nav-${item.key}`, type: "button", role: "tab", "aria-selected": view === item.key, "aria-controls": `lit-view-${item.key}`, className: `lit-tab${view === item.key ? " is-active" : ""}`, disabled, onClick: () => { if (item.key === "general") { setView("general") } else { switchTab(item.key) } } }, item.label))),
        h("div", { className: "lit-body" }, h("div", { className: "lit-view", role: "tabpanel", id: `lit-view-${view}`, "aria-labelledby": `lit-nav-${view}` }, content)),
        h("div", { className: "lit-footer" }, h("div", { className: "lit-footer-row" },
          h("span", { className: "lit-status", role: "status", "aria-live": "polite" }, visibleStatus),
          h("button", { className: "lit-button", type: "button", disabled, onClick: resetDraft }, "恢复默认值"),
          h("button", { className: "lit-button primary", type: "button", disabled: disabled || !dirty || busy, onClick: save }, busy ? "正在保存…" : "确认并保存"),
          h("span", { className: "lit-copyright" }, '© 2026 ' + DATA.packageAuthor),
        )),
      )
    }


    function readConfigState(form) { if (!form) return { status: "loading", writable: false, revision: 0, value: {} }; if (typeof form.getSnapshot === "function") { const snap = form.getSnapshot(); if (snap && typeof snap === "object") return snap } if (form.state && typeof form.state === "object") return form.state; return { status: "loading", writable: false, revision: 0, value: {} } }
    function useConfigState(form) { const [state, setState] = useState(() => readConfigState(form)); useEffect(() => { if (!form || typeof form.subscribe !== "function") return undefined; const update = () => setState(readConfigState(form)); update(); return form.subscribe(update) }, [form]); return state }
    function mutateConfig(form, ops, revision) { if (!form) return Promise.resolve(false); if (typeof form.mutate === "function") return Promise.resolve(form.mutate(ops, revision)); if (typeof form.set !== "function") return Promise.resolve(false); return (async () => { for (const op of ops) { if (op.op === "set") await form.set(op.path[0], op.value); else if (op.op === "unset") await form.set(op.path[0], undefined) } return true })() }

    // 直接把原始配置表单交给 LiteraturePanel：只订阅一次、使用稳定引用，避免包装对象每次渲染触发重复订阅。
    function SidebarPanel(props) { return h(LiteraturePanel, { form: props && props.form }) }

    const SWITCH_STYLE = `
      .lit-mode-dock { display:flex; align-items:center; justify-content:center; gap:8px; padding:5px 0 1px; flex-wrap:wrap; font-size:12px; }
      .lit-mode-switch { display:inline-flex; align-items:center; gap:7px; cursor:pointer; user-select:none; color:inherit; }
      .lit-mode-switch input { position:absolute; width:1px; height:1px; opacity:0; pointer-events:none; }
      .lit-mode-track { position:relative; width:30px; height:17px; border-radius:999px; background:var(--dsw-alias-border-l3, rgba(128,128,128,.35)); transition:background .15s ease; flex:none; }
      .lit-mode-track.is-on { background:var(--dsw-alias-accent-primary, #2f6b5e); }
      .lit-mode-thumb { position:absolute; top:2px; left:2px; width:13px; height:13px; border-radius:50%; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.18); transition:transform .15s ease; }
      .lit-mode-track.is-on .lit-mode-thumb { transform:translateX(13px); }
      .lit-mode-name { font-weight:600; }
      .lit-mode-state { opacity:.65; }
      .lit-mode-note { opacity:.75; }
    `
    function ComposerModeSwitch(props) {
      const form = props && props.form
      const state = useConfigState(form)
      const [busy, setBusy] = useState(false)
      const [note, setNote] = useState('')
      const ready = Boolean(state && state.status === 'ready')
      const current = normalizeSettings(state && state.value)
      const enabled = ready && current.autoDetect !== false && current.autoExecute !== false
      const innovationEnabled = ready && current.innovation.enabled === true
      const disabled = busy || !ready || !state.writable
      const toggle = async () => { if (disabled) return; setBusy(true); setNote(''); try { const ok = await mutateConfig(form, [{ op: 'set', path: ['autoDetect'], value: !enabled }, { op: 'set', path: ['autoExecute'], value: !enabled }], state.revision); setNote(ok ? '' : '保存被拒绝') } catch (error) { setNote(`保存失败：${error instanceof Error ? error.message : String(error)}`) } finally { setBusy(false) } }
      const toggleInnovation = async () => { if (disabled) return; setBusy(true); setNote(''); try { const next = { ...current.innovation, enabled: !innovationEnabled, hardBoundaries: ['topic', 'compliance'] }; const ok = await mutateConfig(form, [{ op: 'set', path: ['innovation'], value: next }], state.revision); setNote(ok ? '' : '保存被拒绝') } catch (error) { setNote(`保存失败：${error instanceof Error ? error.message : String(error)}`) } finally { setBusy(false) } }
      return h('div', { className: 'lit-mode-dock' }, h('style', null, SWITCH_STYLE),
        h('label', { className: 'lit-mode-switch', title: '文书模式：开启后自动检测并执行低风险写作／表格／AI率任务；关闭后不自动检测，仍可用显式 /literature 命令' },
          h('input', { type: 'checkbox', checked: enabled, disabled, 'aria-label': '文书模式', onChange: () => { void toggle() } }),
          h('span', { className: `lit-mode-track${enabled ? ' is-on' : ''}` }, h('span', { className: 'lit-mode-thumb' })),
          h('span', { className: 'lit-mode-name' }, '文书模式'),
          h('span', { className: 'lit-mode-state' }, ready ? (enabled ? '已启用' : '已关闭') : (state && state.status === 'loading' ? '加载中' : '不可用')),
        ),
        h('label', { className: 'lit-mode-switch', title: '角度创新模式：先声明风险，再生成角度候选并做偏离度/回滚评分。关闭时仍可用 /literature-innovation 显式启动。' },
          h('input', { type: 'checkbox', checked: innovationEnabled, disabled, 'aria-label': '角度创新模式', onChange: () => { void toggleInnovation() } }),
          h('span', { className: `lit-mode-track${innovationEnabled ? ' is-on' : ''}` }, h('span', { className: 'lit-mode-thumb' })),
          h('span', { className: 'lit-mode-name' }, '角度创新模式'),
          h('span', { className: 'lit-mode-state' }, ready ? (innovationEnabled ? '已开启' : '已关闭') : (state && state.status === 'loading' ? '加载中' : '不可用')),
        ),
        innovationEnabled ? h('span', { className: 'lit-mode-note', role: 'note' }, '可能偏离主题的风险由用户自行承担') : null,
        note !== '' ? h('span', { className: 'lit-mode-note' }, note) : null,
      )
    }
    function addSwitchToComposerSeat(node, extra) {
      if (!React.isValidElement(node)) return node
      const props = node.props || {}
      if (props['data-composer-seat'] !== undefined) return React.cloneElement(node, {}, props.children, extra)
      if (props.children === undefined) return node
      const children = Array.isArray(props.children) ? props.children.map(child => addSwitchToComposerSeat(child, extra)) : addSwitchToComposerSeat(props.children, extra)
      return React.cloneElement(node, {}, children)
    }
    function SidebarIcon(props) { const size = props && Number.isFinite(Number(props.size)) ? Number(props.size) : 20; return h('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }, h('path', { d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z' }), h('path', { d: 'M8 7h8M8 11h8M8 15h5' })) }

    return {
      inject: ['slots'],
      _internals: { normalizeSettings, DATA },
      apply(ctx) {
        ctx.inject(['configForms'], served => {
          const form = served.configForms && typeof served.configForms.get === 'function' ? served.configForms.get('literature') : undefined
          served.slots.inject('sidebar.panellist', () => served.slots.register({ name: 'sidebar.panellist', id: 'literature', order: 25, label: '文书设置' }, SidebarIcon))
          served.slots.inject('main', () => served.slots.register({ name: 'main', key: 'literature' }, () => h(SidebarPanel, { form })))
          served.slots.inject('conversation.composer.dock', () => served.slots.register({ name: 'conversation.composer.dock', id: 'literature-mode', order: 60, label: '文书模式' }, () => h(ComposerModeSwitch, { form })))
          served.slots.inject('conversation.hero.frame', () => served.slots.register({ name: 'conversation.hero.frame', id: 'literature-hero-switch', order: 100 }, props => { if (!(props && props.hero)) return props && props.children; return addSwitchToComposerSeat(props.children, h(ComposerModeSwitch, { form })) }))
        })
      },
    }
  },
})
