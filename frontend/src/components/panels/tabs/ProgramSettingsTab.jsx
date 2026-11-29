import { useSettingsStore } from '../../../store/settingsStore'
import { useUiStore } from '../../../store/uiStore'
import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import EntityColorPicker from '../../ui/EntityColorPicker'
import ToggleInput from '../../ui/ToggleInput'
import SettingsTabFooter from './SettingsTabFooter'
import {
  MODES as WIRE_VISIBILITY_MODES,
  WIRE_TYPES as WIRE_VISIBILITY_TYPES,
  MODE_HAS_TYPES as WIRE_VISIBILITY_MODE_HAS_TYPES,
  migrateWireVisibility,
} from '../../canvas/WireVisibilityControl'
import { labelTense, labelPovType } from '../../../utils/zhLabels'

const TENSE_OPTIONS = [
  { value: 'past',    label: labelTense('past') },
  { value: 'present', label: labelTense('present') },
]

const POV_TYPE_OPTIONS = [
  { value: '1st Person',              label: labelPovType('1st Person') },
  { value: '2nd Person',              label: labelPovType('2nd Person') },
  { value: '3rd Person',              label: labelPovType('3rd Person') },
  { value: '3rd Person (Limited)',    label: labelPovType('3rd Person (Limited)') },
  { value: '3rd Person (Omniscient)', label: labelPovType('3rd Person (Omniscient)') },
]

const BUILT_IN_ACCENT_COLOR = '#7c3aed'
const BUILT_IN_POV_COLOR    = '#eab308'
const BUILT_IN_AUTOSAVE_INTERVAL_MINUTES = 5
// Phase 2.9a item 10 — editor read-aid zoom defaults / bounds.
const BUILT_IN_EDITOR_ZOOM = 100
const EDITOR_ZOOM_MIN = 50
const EDITOR_ZOOM_MAX = 200
const EDITOR_ZOOM_STEP = 10

// Cheap JSON-based equality used for the dirty check. The
// preferences object is shallow except for `default_gap_shift_threshold`
// (a TimeDelta {unit, value}); JSON.stringify deals with both
// without writing a custom deep-equal. Acceptable here because the
// object is small and stringification fires only when the draft or
// the cached prefs change.
function shallowEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

// Visual classes matching StorySettingsTab
const inputCls        = 'w-full bg-zinc-800 text-xs text-zinc-100 px-2 py-1 rounded border border-zinc-600 focus:outline-none focus:border-accent-500'
const selectCls       = inputCls + ' appearance-none'
const sectionCls      = 'rounded border border-zinc-700/60 bg-zinc-900/40 px-4 py-3 space-y-3'
const sectionHdrCls   = 'text-[11px] font-semibold text-zinc-300 uppercase tracking-wider pb-1 mb-2 border-b border-zinc-700/60'
const labelCls        = 'text-[11px] text-zinc-400'

export default function ProgramSettingsTab({ onClose, onDirtyChange, registerSave }) {
  const loaded    = useSettingsStore((s) => s.loaded)
  const loadError = useSettingsStore((s) => s.loadError)
  const loading   = useSettingsStore((s) => s.loading)
  const saveError = useSettingsStore((s) => s.saveError)
  const prefs     = useSettingsStore((s) => s.preferences)
  const updatePreferences = useSettingsStore((s) => s.updatePreferences)

  // Local draft layer — mirrors prefs at mount / panel-open and
  // accumulates field edits until the user commits via Save (or
  // discards via Cancel). Matches the explicit Save/Cancel pattern
  // used by StorySettingsTab so nothing writes to the backend until
  // the user explicitly opts in.
  const [draft, setDraft] = useState(prefs)
  // When the cached prefs object changes underneath us (e.g. an
  // initial fetch completes after this component already mounted),
  // refresh the draft so the visible state reflects what's actually
  // saved on disk.
  useEffect(() => { setDraft(prefs) }, [prefs])

  // Dirty status for the panel-level guard. Shallow-compare the draft
  // against the cached prefs over the union of keys so an extra field
  // on either side still trips the dirty flag.
  const isDirty = !shallowEqual(draft, prefs)
  // Stash the latest onDirtyChange in a ref so the emit / unmount
  // effects don't re-fire whenever the parent passes a fresh inline
  // arrow. Without this, the parent's setState-in-callback creates
  // an infinite re-render loop.
  const onDirtyChangeRef = useRef(onDirtyChange)
  useEffect(() => { onDirtyChangeRef.current = onDirtyChange }, [onDirtyChange])
  useEffect(() => {
    onDirtyChangeRef.current?.(isDirty)
  }, [isDirty])
  // On unmount, clear the dirty flag — drafts vanish with the
  // component so the panel shouldn't keep prompting about them.
  useEffect(() => () => onDirtyChangeRef.current?.(false), [])

  function commit(field, value) {
    setDraft((d) => ({ ...d, [field]: value }))
  }

  // saveDraft writes the current draft to the backend and clears
  // the dirty flag — but does NOT close the panel. Used by the
  // panel's "Save & continue" branch so the user can navigate
  // (tab switch, panel close) without losing edits.
  function saveDraft() {
    updatePreferences(draft)
    onDirtyChangeRef.current?.(false)
  }
  // Stash saveDraft in a ref + register it once, so the parent
  // always invokes the latest closure without us re-registering on
  // every render.
  const saveDraftRef = useRef(saveDraft)
  saveDraftRef.current = saveDraft
  const registerSaveRef = useRef(registerSave)
  useEffect(() => { registerSaveRef.current = registerSave }, [registerSave])
  useEffect(() => {
    registerSaveRef.current?.(() => saveDraftRef.current?.())
    return () => registerSaveRef.current?.(null)
  }, [])

  function handleSave() {
    // Commit only — Save no longer closes the panel. The writer
    // stays on the tab to keep editing or browse other tabs. Close
    // paths remain Cancel / Esc / the X in the panel header.
    updatePreferences(draft)
    onDirtyChange?.(false)
  }
  function handleCancel() {
    onDirtyChange?.(false)  // explicit cancel = explicit discard
    onClose?.()
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <ScopeBanner />

        {loadError && (
          <div className="rounded border border-red-700/50 bg-red-900/20 px-3 py-2 text-xs text-red-200">
            无法加载用户偏好设置：{loadError}
          </div>
        )}
        {saveError && (
          <div className="rounded border border-red-700/50 bg-red-900/20 px-3 py-2 text-xs text-red-200">
            无法保存：{saveError}
          </div>
        )}
        {!loaded && !loadError && loading && (
          <div className="text-xs text-zinc-500">正在加载偏好设置…</div>
        )}

        {loaded && (
          <>
            <StoryMetadataSection prefs={draft} commit={commit} />
            <StructureSection prefs={draft} commit={commit} />
            <ColourSection prefs={draft} commit={commit} />
            <AutosaveSection prefs={draft} commit={commit} />
            <AwarenessRolloverSection prefs={draft} commit={commit} />
            <TimeTrackingSection prefs={draft} commit={commit} />
            <ApplicationSection prefs={draft} commit={commit} />
            <LayoutDefaultSection />
            <FileAssociationSection />
            <ComingSoonSection
              title="种子文件"
              note={
                <>
                  默认种子保存在独立文件中，需在「<span className="font-semibold">默认种子</span>」标签页编辑，而非此处。后续更新会将 <code className="px-1 py-0.5 bg-zinc-700/60 rounded text-[11px]">newProject()</code> 接入该文件，在创建新项目时自动复制默认种子。
                </>
              }
            />
          </>
        )}
      </div>

      <SettingsTabFooter isDirty={isDirty} onSave={handleSave} onCancel={handleCancel} />
    </div>
  )
}

// ── Story metadata ────────────────────────────────────────────────
function StoryMetadataSection({ prefs, commit }) {
  return (
    <section data-help-region="settings:program_story_metadata" className={sectionCls}>
      <header className={sectionHdrCls}>故事元数据</header>

      <div>
        <FieldLabel label="作者姓名" value={prefs.author_name} onReset={() => commit('author_name', null)} />
        <TextInput value={prefs.author_name} placeholder="可选" onCommit={(v) => commit('author_name', v)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel label="时态" value={prefs.default_tense} onReset={() => commit('default_tense', null)} />
          <SelectInput value={prefs.default_tense} options={TENSE_OPTIONS} placeholder="未设置" onCommit={(v) => commit('default_tense', v)} />
        </div>
        <div>
          <FieldLabel label="默认 POV 类型" value={prefs.default_pov_type} onReset={() => commit('default_pov_type', null)} />
          <SelectInput value={prefs.default_pov_type} options={POV_TYPE_OPTIONS} placeholder="未设置" onCommit={(v) => commit('default_pov_type', v)} />
        </div>
      </div>

      <div>
        <FieldLabel label="语言" value={prefs.default_language} onReset={() => commit('default_language', null)} />
        <TextInput value={prefs.default_language} placeholder="可选" onCommit={(v) => commit('default_language', v)} />
      </div>
    </section>
  )
}

// ── Structure ─────────────────────────────────────────────────────
function StructureSection({ prefs, commit }) {
  return (
    <section data-help-region="settings:program_structure" className={sectionCls}>
      <header className={sectionHdrCls}>结构</header>

      <div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <FieldLabel label="章节标签" value={prefs.default_chapter_label} onReset={() => commit('default_chapter_label', null)} />
            <TextInput value={prefs.default_chapter_label} placeholder='默认展示："章节"' onCommit={(v) => commit('default_chapter_label', v)} />
          </div>
          <div>
            <FieldLabel label="幕标签" value={prefs.default_act_label} onReset={() => commit('default_act_label', null)} />
            <TextInput value={prefs.default_act_label} placeholder='默认展示："幕"' onCommit={(v) => commit('default_act_label', v)} />
          </div>
        </div>
        <p className="text-[10px] text-zinc-500 mt-1">
          自定义画布列标题中使用的“章节”和“幕”称呼。留空则默认展示为“章节” / “幕”。
        </p>
      </div>

      <div>
        <div className="flex items-center gap-2">
          <ToggleInput
            value={prefs.default_chapter_tint_behind_nodes}
            defaultValue={true}
            onLabel="章节底色在场景下方"
            offLabel="章节底色覆盖场景"
            onCommit={(v) => commit('default_chapter_tint_behind_nodes', v)}
          />
          {prefs.default_chapter_tint_behind_nodes != null && (
            <ResetBtn onClick={() => commit('default_chapter_tint_behind_nodes', null)} />
          )}
        </div>
        <p className="text-[10px] text-zinc-500 mt-1">
          开启：场景节点绘制在章节列底色之上（默认）。关闭：章节列底色会作为半透明遮罩覆盖在节点之上。
        </p>
      </div>
    </section>
  )
}

// ── Colours ───────────────────────────────────────────────────────
function ColourSection({ prefs, commit }) {
  return (
    <section data-help-region="settings:program_colours" className={sectionCls}>
      <header className={sectionHdrCls}>颜色</header>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={`${labelCls} block mb-1`}>强调色</label>
          <ColourInput
            value={prefs.default_accent_color}
            builtInDefault={BUILT_IN_ACCENT_COLOR}
            onCommit={(v) => commit('default_accent_color', v)}
            onReset={() => commit('default_accent_color', null)}
          />
        </div>
        <div>
          <label className={`${labelCls} block mb-1`}>视角（POV）颜色</label>
          <ColourInput
            value={prefs.default_pov_color}
            builtInDefault={BUILT_IN_POV_COLOR}
            onCommit={(v) => commit('default_pov_color', v)}
            onReset={() => commit('default_pov_color', null)}
          />
        </div>
      </div>
    </section>
  )
}

// ── Auto-save ─────────────────────────────────────────────────────
function AutosaveSection({ prefs, commit }) {
  const autosaveOn = prefs.default_autosave_enabled ?? true

  return (
    <section data-help-region="settings:program_autosave" className={sectionCls}>
      <header className={sectionHdrCls}>自动保存</header>

      <div className="flex items-end gap-4">
        <div className="flex items-center gap-2">
          <ToggleInput
            value={prefs.default_autosave_enabled}
            defaultValue={true}
            onLabel="默认开启"
            offLabel="默认关闭"
            onCommit={(v) => commit('default_autosave_enabled', v)}
          />
          {prefs.default_autosave_enabled != null && (
            <ResetBtn onClick={() => commit('default_autosave_enabled', null)} />
          )}
        </div>
        <div className={autosaveOn ? '' : 'opacity-50 pointer-events-none'}>
          <FieldLabel label="间隔（分钟）" value={prefs.default_autosave_interval_minutes} onReset={() => commit('default_autosave_interval_minutes', null)} />
          <NumberInput
            value={prefs.default_autosave_interval_minutes}
            min={1}
            placeholder={`${BUILT_IN_AUTOSAVE_INTERVAL_MINUTES}`}
            onCommit={(v) => commit('default_autosave_interval_minutes', v)}
          />
        </div>
      </div>
      <p className="text-[11px] text-zinc-500 leading-relaxed">
        写入同一文件夹下名为 <code className="px-1 py-0.5 bg-zinc-700/60 rounded text-[10px]">&lt;name&gt;_autosave.nnz</code> 的同级文件。在项目至少手动保存一次之前会跳过自动保存。
      </p>
    </section>
  )
}

// ── Awareness rollover default (story-level) ───────────────────────
function AwarenessRolloverSection({ prefs, commit }) {
  return (
    <section data-help-region="settings:program_awareness_checks" className={sectionCls}>
      <header className={sectionHdrCls}>认知检查</header>
      <p className="text-[11px] text-zinc-500 leading-relaxed">
        新建故事的默认设置。每个故事可在「故事设置 → 认知检查」中单独覆盖此项。
      </p>
      <div className="flex items-center gap-2">
        <ToggleInput
          value={prefs.default_awareness_rollover_check_enabled}
          defaultValue={true}
          onLabel="默认开启"
          offLabel="默认关闭"
          onCommit={(v) => commit('default_awareness_rollover_check_enabled', v)}
        />
        {prefs.default_awareness_rollover_check_enabled != null && (
          <ResetBtn onClick={() => commit('default_awareness_rollover_check_enabled', null)} />
        )}
      </div>
      <p className="text-[11px] text-zinc-500 leading-relaxed">
        开启时，每当实体链锚点修改涉及已开启认知追踪且至少有一名观察者的值时，会弹出一个小型确认窗口，方便你同步调整观察者对此变更的认知程度。
      </p>
    </section>
  )
}

// ── Time Tracking defaults (Phase 1.23 §7) ──────────────────────
function TimeTrackingSection({ prefs, commit }) {
  const masterOn = prefs.default_time_tracking_enabled ?? false
  const threshold = prefs.default_gap_shift_threshold
  const thresholdValue = Number.isFinite(threshold?.value) ? threshold.value : null
  const thresholdUnit  = threshold?.unit || null

  function commitThresholdValue(nextValue) {
    if (nextValue == null) {
      commit('default_gap_shift_threshold', null)
      return
    }
    commit('default_gap_shift_threshold', {
      unit: thresholdUnit || 'days',
      value: nextValue,
    })
  }
  function commitThresholdUnit(nextUnit) {
    if (thresholdValue == null) {
      // No override yet — just establish the unit by writing a full
      // override using the shipped default value of 1.
      commit('default_gap_shift_threshold', { unit: nextUnit, value: 1 })
      return
    }
    commit('default_gap_shift_threshold', { unit: nextUnit, value: thresholdValue })
  }

  return (
    <section data-help-region="settings:program_time_tracking" className={sectionCls}>
      <header className={sectionHdrCls}>时间追踪</header>
      <p className="text-[11px] text-zinc-500 leading-relaxed">
        新建故事的默认设置。每个故事可在「故事设置 → 时间追踪」中单独覆盖此项。
      </p>

      <div className="flex items-center gap-2">
        <ToggleInput
          value={prefs.default_time_tracking_enabled}
          defaultValue={false}
          onLabel="默认开启"
          offLabel="默认关闭"
          onCommit={(v) => commit('default_time_tracking_enabled', v)}
        />
        {prefs.default_time_tracking_enabled != null && (
          <ResetBtn onClick={() => commit('default_time_tracking_enabled', null)} />
        )}
      </div>

      <div className={masterOn ? 'space-y-3 pt-1' : 'space-y-3 pt-1 opacity-50 pointer-events-none'}>
        {/*
          Phase 1.23 step 14 — "Allow Negative Time (time travel)"
          program-default control parked on v0.1.23.15. The
          UserPreferences.default_allow_negative_time field and the
          backend `_PREFS_TO_STORY` mapping remain in place; the
          default value stays `false` until the feature is unparked.
          Re-enable when the writer-facing surface is delivered.
        <div>
          <div className="flex items-baseline justify-between mb-1">
            <span className={labelCls}>Allow Negative Time (time travel)</span>
            {prefs.default_allow_negative_time != null && (
              <ResetBtn onClick={() => commit('default_allow_negative_time', null)} />
            )}
          </div>
          <ToggleInput
            value={prefs.default_allow_negative_time}
            defaultValue={false}
            onLabel="Allowed by default"
            offLabel="Blocked by default"
            onCommit={(v) => commit('default_allow_negative_time', v)}
          />
        </div>
        */}

        <div>
          <div className="flex items-baseline justify-between mb-1">
            <span className={labelCls}>时间格式</span>
            {prefs.default_time_format != null && (
              <ResetBtn onClick={() => commit('default_time_format', null)} />
            )}
          </div>
          <ToggleInput
            value={prefs.default_time_format === '24h'}
            defaultValue={false}
            onLabel="24 小时制"
            offLabel="12 小时制"
            onCommit={(v) => commit('default_time_format', v ? '24h' : '12h')}
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between mb-1">
            <span className={labelCls}>每周起始日</span>
            {prefs.default_week_start != null && (
              <ResetBtn onClick={() => commit('default_week_start', null)} />
            )}
          </div>
          <ToggleInput
            value={prefs.default_week_start === 'monday'}
            defaultValue={false}
            onLabel="周一"
            offLabel="周日"
            onCommit={(v) => commit('default_week_start', v ? 'monday' : 'sunday')}
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between mb-1">
            <span className={labelCls}>时间间隔变动提醒阈值</span>
            {threshold != null && (
              <ResetBtn onClick={() => commit('default_gap_shift_threshold', null)} />
            )}
          </div>
          <div className="flex items-center gap-2">
            <NumberInput
              value={thresholdValue}
              min={0}
              placeholder="1"
              onCommit={commitThresholdValue}
            />
            <select
              value={thresholdUnit || 'days'}
              onChange={(e) => commitThresholdUnit(e.target.value)}
              className={selectCls + ' w-32'}
            >
              <option value="minutes">分钟</option>
              <option value="hours">小时</option>
              <option value="days">天</option>
              <option value="weeks">周</option>
            </select>
          </div>
        </div>
      </div>
    </section>
  )
}

// ── Application (program-only) ───────────────────────────────────
function ApplicationSection({ prefs, commit }) {
  return (
    <section data-help-region="settings:program_application" className={sectionCls}>
      <header className={sectionHdrCls}>应用程序</header>
      <p className="text-[11px] text-zinc-500 leading-relaxed">
        每次启动时生效的会话偏好设置，不会写入任何项目文件。
      </p>

      <div data-help-region="settings:program_snap_to_grid" className="flex items-center gap-2">
        <ToggleInput
          value={prefs.snap_to_grid_default}
          defaultValue={false}
          onLabel="默认开启对齐网格"
          offLabel="默认关闭对齐网格"
          onCommit={(v) => commit('snap_to_grid_default', v)}
        />
        {prefs.snap_to_grid_default != null && (
          <ResetBtn onClick={() => commit('snap_to_grid_default', null)} />
        )}
      </div>

      <div data-help-region="settings:program_wire_visibility">
        <FieldLabel
          label="默认连线可见性模式"
          value={prefs.default_wire_visibility_mode}
          onReset={() => {
            commit('default_wire_visibility_mode', null)
            commit('default_wire_visibility_types', null)
          }}
        />
        {(() => {
          const { mode: curMode, types: curTypes } = migrateWireVisibility(
            prefs.default_wire_visibility_mode,
            prefs.default_wire_visibility_types,
          )
          return (
            <div className="flex flex-col items-center gap-1.5">
              {[WIRE_VISIBILITY_MODES.slice(0, 2), WIRE_VISIBILITY_MODES.slice(2)].map((row, ri) => (
                <div key={ri} className="flex justify-center gap-1.5">
                  {row.map((m) => {
                    const MIcon = m.Icon
                    const selected = curMode === m.key
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => commit('default_wire_visibility_mode', m.key === 'all' ? null : m.key)}
                        title={m.tip}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] transition-colors ${
                          selected
                            ? 'border-accent-500 bg-accent-700/30 text-zinc-100'
                            : 'border-zinc-700 text-zinc-400 hover:bg-zinc-700/40 hover:text-zinc-200'
                        }`}
                      >
                        <span className="inline-flex items-center justify-center" style={{ width: 16, height: 16 }}>
                          <MIcon />
                        </span>
                        <span>{m.label}</span>
                      </button>
                    )
                  })}
                </div>
              ))}
              {WIRE_VISIBILITY_MODE_HAS_TYPES(curMode) && (
                <div className="flex justify-center gap-3 mt-0.5">
                  {WIRE_VISIBILITY_TYPES.map((t) => (
                    <label key={t.key} className="flex items-center gap-1 text-[11px] text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-accent-500"
                        checked={!!curTypes[t.key]}
                        onChange={(e) => commit('default_wire_visibility_types', { ...curTypes, [t.key]: e.target.checked })}
                      />
                      <span>{t.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )
        })()}
        <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">
          每次启动时画布将以此连线可见性模式开始。会话期间临时切换的模式不会被记住，下次启动将重置为此默认设置。
        </p>
      </div>

      {/* Phase 5.3c — story library master toggle, with the Phase 5.5c
          "show on startup" sub-toggle nested beneath it. */}
      <div data-help-region="settings:program_project_library">
        <ToggleInput
          value={prefs.use_project_library !== false}
          defaultValue={true}
          onLabel="使用项目库"
          offLabel="关闭项目库"
          onCommit={(v) => commit('use_project_library', v)}
        />
        <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">
          打开或保存项目时会将其记录到项目库中，方便日后查找与再次打开。关闭后将不会记录到项目库且保持隐藏。
        </p>
        <div className={`mt-3 ml-4 pl-3 border-l border-zinc-700 ${prefs.use_project_library === false ? 'opacity-40 pointer-events-none' : ''}`}>
          <ToggleInput
            value={prefs.show_library_on_startup !== false}
            defaultValue={true}
            onLabel="启动时显示项目库"
            offLabel="启动时不显示项目库"
            onCommit={(v) => commit('show_library_on_startup', v)}
          />
          <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">
            应用启动时在空白故事上自动打开故事库窗口。你也可以通过项目库左下角的复选框随时切换此项。
          </p>
        </div>
      </div>

      {/* Phase 5.7 — Disable AI integrations. Hides every AI-related UI
          surface so the program can be used purely as a planner. `prefs`
          here is the section's live draft (passed in as prefs={draft}), so
          the controlled toggle reflects the click immediately; the surfaces
          and teardown act on the saved preference once the writer hits
          Save. */}
      <div data-help-region="settings:program_disable_ai">
        <ToggleInput
          value={prefs.disable_ai_integrations === true}
          defaultValue={false}
          onLabel="已禁用 AI 集成"
          offLabel="已启用 AI 集成"
          onCommit={(v) => commit('disable_ai_integrations', v)}
        />
        <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">
          开启后将隐藏所有 AI 功能：MCP 服务控制、AI 对话面板及其开关按钮、“与该角色对话”和“添加为上下文”按钮、编辑器中的 AI 插入工具、MCP 与系统提示词设置标签页，以及导入时的 AI 润色选项。开启时会立即终止当前活动的 AI 会话并停止 MCP 服务；关闭即可恢复全部功能。
        </p>
      </div>

      {/* Deletion confirmation — gate the delete dialog's type-the-name
          step. On by default; off keeps the same dialog but enables the
          delete button immediately. */}
      <div data-help-region="settings:program_require_typed_name_delete">
        <label className={`${labelCls} block mb-1`}>删除前需要输入对象名称进行确认</label>
        <ToggleInput
          value={prefs.require_typed_name_to_delete !== false}
          defaultValue={true}
          onLabel="开启 —— 删除前需输入名称"
          offLabel="关闭 —— 删除按钮直接可用"
          onCommit={(v) => commit('require_typed_name_to_delete', v)}
        />
        <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">
          开启时（默认），删除确认弹窗会要求你先输入对象名称才能激活删除按钮，防止误删。关闭时仍会弹出同一确认弹窗，但删除按钮无需输入名称即可直接点击。
        </p>
      </div>

      {/* Phase 2.9a item 10 — Default editor zoom level. The footer
          slider in the editor panel starts at this value on every
          editor mount and the reset affordance reverts to it.
          Range 50-200 in 10% increments. Pure display zoom; does
          NOT change any document's stored font-size. */}
      <div data-help-region="settings:program_editor_zoom">
        <FieldLabel
          label="默认编辑器缩放比例 (%)"
          value={prefs.editor_default_zoom_level}
          onReset={() => commit('editor_default_zoom_level', null)}
        />
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={EDITOR_ZOOM_MIN}
            max={EDITOR_ZOOM_MAX}
            step={EDITOR_ZOOM_STEP}
            value={prefs.editor_default_zoom_level ?? BUILT_IN_EDITOR_ZOOM}
            onChange={(e) => commit('editor_default_zoom_level', Number(e.target.value))}
            className="flex-1 accent-accent-500"
          />
          <span className="text-xs text-zinc-400 w-12 text-right tabular-nums">
            {prefs.editor_default_zoom_level ?? BUILT_IN_EDITOR_ZOOM}%
          </span>
        </div>
      </div>

      {/* Phase 2.4 — Chat input keybind. Lets the writer flip
          which of Enter / Ctrl+Enter sends vs inserts a newline
          in the AI chat input. Default matches every typical
          chat app (Enter sends). */}
      <div data-help-region="settings:program_chat_keybind">
        <label className={`${labelCls} block mb-1`}>AI 对话输入框发送快捷键</label>
        <div className="flex items-center gap-2">
          <ToggleInput
            value={prefs.chat_send_on_enter}
            defaultValue={true}
            onLabel="Enter 发送，Shift+Enter 换行"
            offLabel="Ctrl+Enter 发送，Enter 换行"
            onCommit={(v) => commit('chat_send_on_enter', v)}
          />
          {prefs.chat_send_on_enter != null && (
            <ResetBtn onClick={() => commit('chat_send_on_enter', null)} />
          )}
        </div>
        <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">
          如果你经常在对话输入框中撰写多行草稿，希望 Enter 像普通文本框一样用于换行，可选择第二种模式。
        </p>
      </div>
    </section>
  )
}

// ── Panel layout default snapshot ────────────────────────────────
// Immediate-action section: the buttons write directly to
// `user_preferences.json` (PUT /settings with the updated
// `default_panel_layout` field) and to localStorage, bypassing the
// surrounding draft / Save / Cancel flow. The layout snapshot is its
// own concern — committing other unrelated preference edits at the
// same time isn't required.
function LayoutDefaultSection() {
  const prefs = useSettingsStore((s) => s.preferences)
  const savedLayout = prefs.default_panel_layout
  const [busy,   setBusy]   = useState(false)
  const [status, setStatus] = useState(null) // 'saved' | 'reset' | 'error' | null
  const [errMsg, setErrMsg] = useState('')

  // Helpful summary of what's currently saved (or "Built-in default" when
  // the writer hasn't saved a custom layout).
  let summary = '正在使用内置默认布局。'
  if (savedLayout) {
    const zoneLabel = (z) => (z === 'bottom' ? '底部' : z === 'right' ? '右侧' : z)
    const editorZ = savedLayout.editor_zone || 'right'
    const chatZ = savedLayout.chat_zone || 'right'
    summary = `已保存：编辑器位于${zoneLabel(editorZ)}停靠区，AI 对话位于${zoneLabel(chatZ)}停靠区。`
  }

  async function saveCurrentAsDefault() {
    setBusy(true)
    setStatus(null)
    setErrMsg('')
    try {
      const snapshot = useUiStore.getState().getCurrentLayoutSnapshot()
      const next = { ...prefs, default_panel_layout: snapshot }
      const { data } = await axios.put('/api/settings', next)
      // The PUT response is the canonical state.
      useSettingsStore.setState({ preferences: { ...useSettingsStore.getState().preferences, ...data } })
      setStatus('saved')
    } catch (err) {
      setStatus('error')
      setErrMsg(err?.response?.data?.detail || err.message || '保存布局默认设置失败。')
    } finally {
      setBusy(false)
    }
  }

  async function resetToDefault() {
    setBusy(true)
    setStatus(null)
    setErrMsg('')
    try {
      const next = { ...prefs, default_panel_layout: null }
      const { data } = await axios.put('/api/settings', next)
      useSettingsStore.setState({ preferences: { ...useSettingsStore.getState().preferences, ...data, default_panel_layout: null } })
      // Wipe localStorage layout keys and revert in-memory uiStore so the
      // canvas reflects the factory defaults immediately.
      useUiStore.getState().resetLayoutToFactoryDefaults()
      setStatus('reset')
    } catch (err) {
      setStatus('error')
      setErrMsg(err?.response?.data?.detail || err.message || '重置布局默认设置失败。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section data-help-region="settings:program_panel_layout" className={sectionCls}>
      <header className={sectionHdrCls}>面板布局</header>
      <p className="text-[11px] text-zinc-500 leading-relaxed">
        将当前编辑器与 AI 对话面板的排列方式（各自停靠区域、展开状态、尺寸大小，以及共处同一区域时的分割比例）保存为默认布局。当本机没有缓存的会话布局时，下次启动将自动应用此默认布局。
      </p>
      <p className="text-[11px] text-zinc-400">{summary}</p>
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={saveCurrentAsDefault}
          disabled={busy}
          className="px-3 py-1.5 text-xs bg-accent-700 hover:bg-accent-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded transition-colors"
        >
          将当前布局设为默认
        </button>
        <button
          type="button"
          onClick={resetToDefault}
          disabled={busy}
          className="px-3 py-1.5 text-xs bg-zinc-700 hover:bg-zinc-600 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-100 rounded transition-colors"
        >
          恢复默认布局
        </button>
        {status === 'saved' && <span className="text-[11px] text-emerald-400">已保存。</span>}
        {status === 'reset' && <span className="text-[11px] text-emerald-400">已恢复为内置默认布局。</span>}
        {status === 'error' && <span className="text-[11px] text-red-400">{errMsg}</span>}
      </div>
    </section>
  )
}

// ── File-type association ────────────────────────────────────────
function FileAssociationSection() {
  const [supported,  setSupported]  = useState(null)
  const [registered, setRegistered] = useState(false)
  const [busy,       setBusy]       = useState(false)
  const [error,      setError]      = useState(null)

  useEffect(() => {
    let cancelled = false
    axios.get('/api/settings/file-association').then((res) => {
      if (cancelled) return
      setSupported(res.data.supported)
      setRegistered(res.data.registered)
    }).catch((e) => {
      if (cancelled) return
      setSupported(false)
      setError(e?.message || '查询文件关联状态失败')
    })
    return () => { cancelled = true }
  }, [])

  if (supported === null) return null
  if (supported === false) return null

  async function toggle() {
    setBusy(true)
    setError(null)
    const url = registered ? '/api/settings/file-association/unregister' : '/api/settings/file-association/register'
    try {
      const res = await axios.post(url)
      setRegistered(res.data.registered)
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || '操作失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section data-help-region="settings:program_file_association" className={sectionCls}>
      <header className={sectionHdrCls}>文件类型关联</header>
      <p className="text-[11px] text-zinc-500 leading-relaxed">
        注册后，在 Windows 资源管理器中双击 <code className="px-1 py-0.5 bg-zinc-700/60 rounded text-[11px]">.nnz</code>{' '}
        文件即可使用 NarrativeNode 打开。该注册仅对当前用户生效，并指向本仓库的{' '}
        <code className="px-1 py-0.5 bg-zinc-700/60 rounded text-[11px]">run.bat</code>。
      </p>
      <div className="flex items-center gap-3 pt-1">
        <span className="flex-1 text-xs text-zinc-300">
          状态：{registered
            ? <span className="text-emerald-400 font-medium">已注册</span>
            : <span className="text-zinc-500">未注册</span>}
        </span>
        <button
          onClick={toggle}
          disabled={busy}
          className={`px-3 py-1 text-xs rounded border ${
            registered
              ? 'border-zinc-600 text-zinc-300 hover:bg-zinc-700/40'
              : 'border-emerald-700 bg-emerald-700/30 text-emerald-100 hover:bg-emerald-700/50'
          } disabled:opacity-50 disabled:cursor-wait`}
        >
          {busy ? '…' : registered ? '取消注册' : '注册'}
        </button>
      </div>
      {error && <div className="text-[11px] text-red-300 pt-1">{error}</div>}
    </section>
  )
}

// ── Shared helpers ───────────────────────────────────────────────

// Label row with an optional ↺ reset button that appears only when a value is set.
function FieldLabel({ label, value, onReset }) {
  const isSet = value != null && value !== ''
  return (
    <div className="flex items-baseline justify-between mb-1">
      <span className={labelCls}>{label}</span>
      {isSet && <ResetBtn onClick={onReset} />}
    </div>
  )
}

function ResetBtn({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[10px] text-zinc-600 hover:text-zinc-400 leading-none"
      title="清除此覆盖项"
    >↺</button>
  )
}

// Controlled text input — commits on blur.
function TextInput({ value, placeholder, onCommit }) {
  const [draft, setDraft] = useState(value || '')
  useEffect(() => {
    const t = setTimeout(() => setDraft(value || ''), 0)
    return () => clearTimeout(t)
  }, [value])

  function handleBlur() {
    const trimmed = draft.trim()
    const next = trimmed === '' ? null : trimmed
    if (next !== (value ?? null)) onCommit(next)
  }

  return (
    <input
      type="text"
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      className={inputCls}
    />
  )
}

// Native select — commits on change.
function SelectInput({ value, options, placeholder, onCommit }) {
  return (
    <select
      value={value || ''}
      onChange={(e) => onCommit(e.target.value === '' ? null : e.target.value)}
      className={selectCls}
    >
      <option value="">{placeholder}</option>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  )
}

// Integer input — commits on blur. Empty = null; invalid reverts.
function NumberInput({ value, min = 0, placeholder, onCommit }) {
  const [draft, setDraft] = useState(value == null ? '' : String(value))
  useEffect(() => {
    const t = setTimeout(() => setDraft(value == null ? '' : String(value)), 0)
    return () => clearTimeout(t)
  }, [value])

  function handleBlur() {
    const trimmed = draft.trim()
    if (trimmed === '') { if (value != null) onCommit(null); return }
    const n = parseInt(trimmed, 10)
    if (!Number.isFinite(n) || n < min) { setDraft(value == null ? '' : String(value)); return }
    if (n !== value) onCommit(n)
  }

  return (
    <input
      type="number"
      value={draft}
      min={min}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      className={inputCls}
    />
  )
}

// Colour swatch + picker + editable hex input + reset button — matching Story Settings layout.
function ColourInput({ value, builtInDefault, onCommit, onReset }) {
  const effective = value || builtInDefault
  const isOverride = !!value
  const anchorRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState(effective)

  useEffect(() => { setDraft(value || builtInDefault) }, [value, builtInDefault])

  function handleHexBlur() {
    const v = draft.trim()
    if (/^#[0-9a-fA-F]{6}$/.test(v) && v !== effective) onCommit(v)
    else setDraft(effective)
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        ref={anchorRef}
        onClick={() => setIsOpen((o) => !o)}
        className="w-7 h-7 rounded border border-zinc-600 cursor-pointer flex-shrink-0"
        style={{ background: effective }}
        aria-label={`颜色：${effective}。点击打开颜色选择器。`}
      />
      <EntityColorPicker
        value={effective}
        onChange={onCommit}
        anchorEl={anchorRef.current}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
      />
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={handleHexBlur}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        className="flex-1 bg-zinc-800 text-xs text-zinc-100 px-2 py-1 rounded border border-zinc-600 focus:outline-none focus:border-accent-500 font-mono"
      />
      <button
        type="button"
        onClick={onReset}
        disabled={!isOverride}
        className="text-[9px] text-zinc-500 hover:text-zinc-300 disabled:text-zinc-700 disabled:cursor-default border border-zinc-600 rounded px-1.5 py-0.5"
        title={isOverride ? '重置为内置默认色' : '当前已使用内置默认色'}
      >↺</button>
    </div>
  )
}

// ── Scope banner ─────────────────────────────────────────────────
function ScopeBanner() {
  return (
    <div className="rounded border border-sky-700/50 bg-sky-900/20 px-3 py-2 text-[11px] text-sky-200 space-y-1.5">
      <div>
        <span className="font-semibold">全局程序设置。</span>{' '}
        这些设置将应用于你创建的每一个<span className="font-semibold">新</span>项目 —— 会自动预填充相关字段，省去每次手动设置的麻烦。
      </div>
      <div>
        现有项目不会受到影响。如需更改已存在项目的设置，请打开该项目并改用{' '}
        <span className="font-semibold">故事设置</span>标签页。
      </div>
      <div className="text-sky-300/80">
        保存在应用旁边的{' '}
        <code className="px-1 py-0.5 bg-sky-950/60 rounded text-[10px]">preferences/user_preferences.json</code>{' '}
        文件中，独立于任何项目。
      </div>
    </div>
  )
}

// ── Coming-soon placeholder ──────────────────────────────────────
function ComingSoonSection({ title, note }) {
  return (
    <section className="rounded border border-zinc-700/60 bg-zinc-900/40 px-3 py-2.5 space-y-1">
      <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">{title}</div>
      <div className="text-[11px] text-zinc-500 leading-relaxed">{note}</div>
    </section>
  )
}
