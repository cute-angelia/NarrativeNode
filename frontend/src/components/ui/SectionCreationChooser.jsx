/**
 * SectionCreationChooser — floating menu for the editor's content
 * area. Opens from two places:
 *
 *   - the editor formatting toolbar's "+ Block" button (anchored
 *     below the button) — creation-only mode (no clipboard rows).
 *   - a right-click in the editor's prose content area (anchored
 *     at the click point, not over existing Section chrome) —
 *     includes Cut / Copy / Paste rows above the creation items,
 *     since we suppress the browser's default context menu in the
 *     editor and mouse-first writers still need clipboard access.
 *
 * Section creation items (always shown):
 *   - **Section** — wired. Label adapts: "Create Section from
 *     selection" when text is highlighted, "Insert empty Section"
 *     otherwise. Either path uses a fresh "Section (N)" default
 *     name computed via `computeNextSectionName`.
 *   - **Inline Prompt Block** — disabled stub. Wires up in Phase
 *     2.9c. Renders in the menu so the design is telegraphed to
 *     the writer immediately.
 *
 * Clipboard items (right-click only, gated on `showClipboardActions`):
 *   - **Cut** — copies the current selection to the clipboard then
 *     deletes it from the doc. Disabled when no selection or when
 *     the editor is read-only.
 *   - **Copy** — copies the current selection to the clipboard.
 *     Disabled when no selection.
 *   - **Paste** — reads text from the clipboard and inserts at the
 *     current cursor / selection. Disabled when read-only. May
 *     prompt for clipboard read permission on first use.
 *
 * Closes on outside click, Escape, or after a wired action fires.
 */

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { createSection } from './SectionExtension'
import { useIpbStore } from '../../store/ipbStore'
import { useEditorSurface } from './EditorSurfaceContext'

export default function SectionCreationChooser({
  editor,
  position,
  onClose,
  showClipboardActions = false,
  readOnly = false,
}) {
  const menuRef = useRef(null)

  // Outside-click + Escape close handlers.
  useEffect(() => {
    function onMouseDown(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onClose()
      }
    }
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  // Store / context reads for Inline Prompt Block creation. Hoisted above the
  // early return so these hooks run on every render (Rules of Hooks).
  const ipbOpen = useIpbStore((s) => s.open)
  const editorSurface = useEditorSurface()

  if (!editor || !position) return null

  // Selection state at the moment the chooser was opened. ProseMirror's
  // selection.empty is true when only a caret is present (no range
  // selected) — in that case we'll insert an empty Section at the
  // cursor instead of wrapping. The same flag gates Cut + Copy.
  const hasSelection = !editor.state.selection.empty

  const handleCreateSection = () => {
    createSection(editor)
    onClose()
  }

  // Phase 2.9c item 2 — Inline Prompt Block creation from this
  // chooser. Position the chrome at the right-click point (the
  // chooser's own `position`) so the IPB lands where the writer
  // invoked it; for the toolbar-button entry point the cascade in
  // `RichTextEditor.handleIpbToolbarClick` is used instead.
  const handleCreateIpb = () => {
    ipbOpen({
      chromePos: { left: position.left, top: position.top },
      surface_type: editorSurface?.surface_type || null,
      surface_host_id: editorSurface?.surface_host_id || null,
    })
    onClose()
  }

  const sectionLabel = hasSelection
    ? '将选中内容创建为分节'
    : '插入空分节'

  // Clipboard actions. Cut + Copy read the editor's current selection
  // as plain text (block boundaries become `\n`) and write to the
  // system clipboard via the modern async Clipboard API. Paste reads
  // text from the clipboard and inserts at the cursor / selection
  // through TipTap's standard insertContent pipeline.
  const handleCopy = async () => {
    if (!hasSelection) { onClose(); return }
    const { from, to } = editor.state.selection
    const text = editor.state.doc.textBetween(from, to, '\n')
    try {
      if (navigator?.clipboard?.writeText) await navigator.clipboard.writeText(text)
    } catch { /* permission denied — silent */ }
    onClose()
  }

  const handleCut = async () => {
    if (!hasSelection || readOnly) { onClose(); return }
    const { from, to } = editor.state.selection
    const text = editor.state.doc.textBetween(from, to, '\n')
    try {
      if (navigator?.clipboard?.writeText) await navigator.clipboard.writeText(text)
    } catch { /* permission denied — silent */ }
    editor.chain().focus().deleteSelection().run()
    onClose()
  }

  const handlePaste = async () => {
    if (readOnly) { onClose(); return }
    try {
      if (navigator?.clipboard?.readText) {
        const text = await navigator.clipboard.readText()
        if (text) editor.chain().focus().insertContent(text).run()
      }
    } catch { /* permission denied / non-secure context — silent */ }
    onClose()
  }

  // The portal places the menu in <body> so it isn't clipped by the
  // editor's overflow container. position { left, top } is viewport-
  // relative (set by the caller from event.clientX/Y or the toolbar
  // button's getBoundingClientRect()).
  return createPortal(
    <div
      ref={menuRef}
      className="fixed z-50 min-w-[14rem] rounded border border-zinc-700 bg-zinc-900 shadow-lg py-1"
      style={{ left: position.left, top: position.top }}
      onMouseDown={(e) => e.stopPropagation()}
      data-help-region="editor-block-menu:menu"
    >
      {showClipboardActions && (
        <>
          <ClipboardRow
            label="剪切"
            disabled={!hasSelection || readOnly}
            onClick={handleCut}
            disabledTitle={readOnly ? '编辑器为只读状态' : '请先选中要剪切的文本'}
            enabledTitle="将选中文本剪切至剪贴板"
          />
          <ClipboardRow
            label="复制"
            disabled={!hasSelection}
            onClick={handleCopy}
            disabledTitle="请先选中要复制的文本"
            enabledTitle="将选中文本复制至剪贴板"
          />
          <ClipboardRow
            label="粘贴"
            disabled={readOnly}
            onClick={handlePaste}
            disabledTitle="编辑器为只读状态"
            enabledTitle="从剪贴板粘贴"
          />
          <div className="my-1 border-t border-zinc-700/60" />
        </>
      )}
      <button
        type="button"
        className="w-full text-left px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700"
        onClick={handleCreateSection}
        title={sectionLabel}
        data-help-region="editor-block-menu:create_section"
      >
        {sectionLabel}
      </button>
      <button
        type="button"
        className="w-full text-left px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700"
        onClick={handleCreateIpb}
        title="在此处插入行内提示块"
        data-help-region="editor-block-menu:create_inline_prompt"
      >
        插入行内提示块
      </button>
      {showClipboardActions && (
        <>
          <div className="my-1 border-t border-zinc-700/60" />
          <div
            className="px-3 py-1 text-[10px] text-zinc-500 leading-snug"
            title="浏览器未向网页应用开放拼写检查建议，因此无法在此菜单中提供。按住 Shift 并右键点击可绕过此菜单，使用浏览器原生右键菜单。"
          >
            提示：按住 Shift + 右键点击可打开浏览器拼写检查菜单。
          </div>
        </>
      )}
    </div>,
    document.body,
  )
}

function ClipboardRow({ label, disabled, onClick, disabledTitle, enabledTitle }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
      title={disabled ? disabledTitle : enabledTitle}
      className={
        disabled
          ? 'w-full text-left px-3 py-1.5 text-xs text-zinc-600 cursor-not-allowed'
          : 'w-full text-left px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-700'
      }
    >
      {label}
    </button>
  )
}
