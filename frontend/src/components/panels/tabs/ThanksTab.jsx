/**
 * Thanks tab. Credits screen listing every open-source library
 * NarrativeNode is built on, with name / license / link / short
 * note. Mirrors the "Credits and open-source libraries" section of
 * `README.md` (canonical source) plus a small handful of direct
 * dependencies the README's user-facing list omits.
 *
 * Each license label is clickable. Click fetches the upstream
 * license text from `GET /third-party-licenses/<file>.txt` (served
 * from the repo's `THIRD_PARTY_LICENSES/` directory) and renders it
 * in a modal. If the fetch fails (file missing, server down, etc.),
 * the modal switches to a fallback message with a direct link to
 * the upstream project page.
 *
 * Audit method:
 * - README.md "Credits and open-source libraries" table.
 * - `frontend/package.json` `dependencies` (TipTap and @uiw color
 *   pieces grouped under their parent packages).
 * - `backend/requirements.txt`.
 */
import { useEffect, useState } from 'react'
import axios from 'axios'

const FRONTEND = [
  { name: 'React',                  url: 'https://react.dev/',                            license: 'MIT', licenseFile: 'react.txt',                  note: 'UI 框架' },
  { name: 'Vite',                   url: 'https://vitejs.dev/',                           license: 'MIT', licenseFile: 'vite.txt',                   note: '构建工具与开发服务器' },
  { name: 'React Flow / xyflow',    url: 'https://reactflow.dev/',                        license: 'MIT', licenseFile: 'react-flow.txt',             note: '节点画布引擎' },
  { name: 'TipTap',                 url: 'https://tiptap.dev/',                           license: 'MIT', licenseFile: 'tiptap.txt',                 note: '富文本编辑器（StarterKit 及字符统计、颜色、高亮、链接、文本对齐、文本样式、下划线扩展）' },
  { name: 'react-easy-crop',        url: 'https://github.com/ValentinH/react-easy-crop',  license: 'MIT', licenseFile: 'react-easy-crop.txt',        note: '头像与封面图片裁剪' },
  { name: 'Tailwind CSS',           url: 'https://tailwindcss.com/',                      license: 'MIT', licenseFile: 'tailwindcss.txt',            note: '原子化 CSS 框架（配合 @tailwindcss/vite 插件）' },
  { name: 'Zustand',                url: 'https://github.com/pmndrs/zustand',             license: 'MIT', licenseFile: 'zustand.txt',                note: '状态管理' },
  { name: 'Axios',                  url: 'https://axios-http.com/',                       license: 'MIT', licenseFile: 'axios.txt',                  note: 'HTTP 客户端' },
  { name: 'Streamdown',             url: 'https://github.com/vercel/streamdown',          license: 'Apache-2.0', licenseFile: 'streamdown.txt',     note: '对话面板流式 Markdown 渲染' },
  { name: '@streamdown/mermaid',    url: 'https://github.com/vercel/streamdown',          license: 'Apache-2.0', licenseFile: 'streamdown-mermaid.txt', note: '对话面板中 Mermaid 转内联 SVG 渲染' },
  { name: 'Mermaid',                url: 'https://mermaid.js.org/',                       license: 'MIT',        licenseFile: 'mermaid.txt',        note: '用于 AI 生成角色 / 剧情 / 场景流向等内联图表的渲染引擎' },
  { name: '@uiw/react-color',       url: 'https://github.com/uiwjs/react-color',          license: 'MIT', licenseFile: 'uiw-react-color.txt',        note: '颜色选择器组件（饱和度面板、色相滑块、可编辑输入框、颜色转换）' },
  { name: 'marked',                 url: 'https://github.com/markedjs/marked',            license: 'MIT', licenseFile: 'marked.txt',                 note: 'Markdown 转 HTML 转换库' },
  { name: 'DOMPurify',              url: 'https://github.com/cure53/DOMPurify',           license: 'Apache-2.0', licenseFile: 'dompurify.txt',       note: '用户富文本的 HTML 安全清理（主要用于 NovelCrafter 正文导入，在 HTML 进入 TipTap 前进行白名单纵深防御过滤）' },
]

const BACKEND = [
  { name: 'FastAPI',                url: 'https://fastapi.tiangolo.com/',                 license: 'MIT',         licenseFile: 'fastapi.txt',          note: '后端 Web 框架' },
  { name: 'Pydantic',               url: 'https://docs.pydantic.dev/',                    license: 'MIT',         licenseFile: 'pydantic.txt',         note: '数据校验与配置管理' },
  { name: 'uvicorn',                url: 'https://uvicorn.dev/',                      license: 'BSD',         licenseFile: 'uvicorn.txt',          note: 'ASGI 服务器' },
  { name: 'python-multipart',       url: 'https://github.com/Kludex/python-multipart',    license: 'Apache 2.0',  licenseFile: 'python-multipart.txt', note: '文件上传 Multipart 表单解析' },
  { name: 'aiofiles',               url: 'https://github.com/Tinche/aiofiles',            license: 'Apache 2.0',  licenseFile: 'aiofiles.txt',         note: '异步文件 I/O' },
  { name: 'ReportLab',              url: 'https://www.reportlab.com/',                    license: 'BSD',         licenseFile: 'reportlab.txt',        note: 'PDF 导出' },
  { name: 'python-docx',            url: 'https://python-docx.readthedocs.io/',           license: 'MIT',         licenseFile: 'python-docx.txt',      note: '.docx 导出' },
  { name: 'keyring',                url: 'https://github.com/jaraco/keyring',             license: 'MIT',         licenseFile: 'keyring.txt',          note: '调用系统钥匙串安全存储 AI 服务商 API 密钥（Windows 凭据管理器 / macOS 钥匙串 / Linux Secret Service）' },
  { name: 'markdown-it-py',         url: 'https://github.com/executablebooks/markdown-it-py', license: 'MIT',     licenseFile: 'markdown-it-py.txt',   note: '用于导出纯文本字段的 Markdown 转 HTML 解析（简介、属性、笔记等）；内置依赖 mdurl (MIT)' },
]

function CreditRow({ row, onShowLicense }) {
  const { name, url, license, note } = row
  return (
    <div className="grid grid-cols-[160px_1fr_88px] gap-3 items-baseline py-1 text-xs">
      <a
        href={url}
        target="_blank"
        rel="noreferrer noopener"
        className="text-accent-400 hover:text-accent-300 hover:underline truncate"
      >
        {name}
      </a>
      <span className="text-zinc-300 leading-snug">{note}</span>
      <button
        type="button"
        onClick={() => onShowLicense(row)}
        data-help-region="settings:thanks_license"
        className="text-[10px] text-accent-400/80 hover:text-accent-300 hover:underline font-mono text-right"
        title="点击查看许可证文本"
      >
        {license}
      </button>
    </div>
  )
}

function LicenseModal({ row, onClose }) {
  const [state, setState] = useState({ status: 'loading', text: '', error: null })

  useEffect(() => {
    if (!row) return
    let cancelled = false
    setState({ status: 'loading', text: '', error: null })
    axios
      .get(`/api/third-party-licenses/${row.licenseFile}`)
      .then((resp) => {
        if (cancelled) return
        setState({ status: 'ok', text: resp.data || '', error: null })
      })
      .catch((err) => {
        if (cancelled) return
        const msg =
          err?.response?.status === 404
            ? '未找到许可证文件。'
            : (err?.message || '加载许可证失败。')
        setState({ status: 'error', text: '', error: msg })
      })
    return () => { cancelled = true }
  }, [row])

  // Esc to close.
  useEffect(() => {
    if (!row) return undefined
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [row, onClose])

  if (!row) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl w-[680px] max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-700 flex-shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-100 truncate">{row.name}</h3>
            <p className="text-[10px] text-zinc-500 font-mono">{row.license}</p>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-200 text-lg leading-none w-7 h-7 flex items-center justify-center rounded hover:bg-zinc-800"
            title="关闭 (Esc)"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {state.status === 'loading' && (
            <p className="text-xs text-zinc-500 italic">正在加载许可证文本…</p>
          )}
          {state.status === 'ok' && (
            <pre className="text-[11px] text-zinc-300 font-mono whitespace-pre-wrap break-words leading-relaxed">{state.text}</pre>
          )}
          {state.status === 'error' && (
            <div className="text-xs text-zinc-300 space-y-2">
              <p>本地暂不可用此许可证文件。</p>
              <p className="text-zinc-500">{state.error}</p>
              <p>
                你可以在该项目的官方网站查看许可证：&nbsp;
                <a
                  href={row.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-accent-400 hover:text-accent-300 hover:underline break-all"
                >
                  {row.url}
                </a>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function ThanksTab() {
  const [licenseRow, setLicenseRow] = useState(null)

  return (
    <div className="px-6 py-5 overflow-y-auto h-full">
      <h2 className="text-base font-semibold text-zinc-100 mb-1">致谢</h2>
      <p className="text-xs text-zinc-400 mb-5 leading-relaxed">
        NarrativeNode 的实现离不开众多优秀开源贡献者的心血。衷心感谢以下每一个开源库的作者与维护者——没有他们的付出，就没有这款应用。点击任意许可证标签即可查看全文。
      </p>

      <section className="mb-6">
        <h3 className="text-sm font-semibold text-zinc-200 mb-2 uppercase tracking-wider text-[11px]">前端</h3>
        <ul className="border-t border-zinc-700">
          {FRONTEND.map((row) => (
            <li key={row.name} className="border-b border-zinc-800/60">
              <CreditRow row={row} onShowLicense={setLicenseRow} />
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-6">
        <h3 className="text-sm font-semibold text-zinc-200 mb-2 uppercase tracking-wider text-[11px]">后端</h3>
        <ul className="border-t border-zinc-700">
          {BACKEND.map((row) => (
            <li key={row.name} className="border-b border-zinc-800/60">
              <CreditRow row={row} onShowLicense={setLicenseRow} />
            </li>
          ))}
        </ul>
      </section>

      <p className="text-[10px] text-zinc-500 italic leading-relaxed">
        上述开源库本身也依赖了许多其他项目（如 lxml、pillow、charset-normalizer 等），它们各自又有层层上游依赖。此处虽未逐一列出，但我们同样心怀感激！它们随上述父级包一并引入并沿用各自的许可证声明。
      </p>

      <section className="mt-8 mb-6">
        <h3 className="text-sm font-semibold text-zinc-200 mb-2 uppercase tracking-wider text-[11px]">个人致谢</h3>
        <div className="border-t border-zinc-700 pt-3">
          <p className="text-xs text-zinc-400 leading-relaxed">
            感谢 Nova。没错，就是你！谢谢你一直包容我的奇思妙想，并愿意在我所有的项目上倾注时间、精力与宝贵反馈。💜
          </p>
        </div>
      </section>

      <LicenseModal row={licenseRow} onClose={() => setLicenseRow(null)} />
    </div>
  )
}
