/**
 * 内部枚举值 → 简体中文展示文案映射表
 *
 * 所有持久化/接口枚举值（如 character、Past、1st Person、docx 等）必须保持英文原值，
 * UI 层通过本模块的映射展示简体中文，避免破坏项目存档与后端协议。
 */

export const ENTITY_TYPE_LABELS = {
  character: '角色',
  location: '地点',
  item: '物品',
  faction: '阵营',
  custom: '自定义',
}

export const ENTITY_TYPE_PLURAL_LABELS = {
  character: '角色',
  location: '地点',
  item: '物品',
  faction: '阵营',
  custom: '自定义实体',
  knowledge: '知识',
  relationship: '关系',
  scene: '场景',
  chapter: '章节',
  act: '幕',
}

export const AWARENESS_LEVEL_LABELS = {
  0: '未知晓',
  1: '略有耳闻',
  2: '部分知晓',
  3: '完全知晓',
}

export const TENSE_LABELS = {
  '': '未设置',
  Past: '过去时',
  Present: '现在时',
  past: '过去时',
  present: '现在时',
}

export const POV_TYPE_LABELS = {
  '': '未设置',
  '1st Person': '第一人称',
  '2nd Person': '第二人称',
  '3rd Person': '第三人称',
  '3rd Person (Limited)': '第三人称（限知视角）',
  '3rd Person (Omniscient)': '第三人称（全知视角）',
}

export const ATTRIBUTE_TYPE_LABELS = {
  text: '文本',
  media: '媒体',
  preset: '预设',
  text_list: '文本列表',
  entity_list: '实体列表',
}

export const EXPORT_FORMAT_LABELS = {
  pdf: 'PDF',
  docx: 'Word (.docx)',
  markdown: 'Markdown (.md)',
  html: 'HTML 网页',
  txt: '纯文本 (.txt)',
}

export function labelEntityType(type) {
  return ENTITY_TYPE_LABELS[type] || type || ''
}

export function labelAwarenessLevel(level) {
  return AWARENESS_LEVEL_LABELS[level] ?? String(level ?? '')
}

export function labelTense(tense) {
  return TENSE_LABELS[tense ?? ''] || tense || '未设置'
}

export function labelPovType(povType) {
  return POV_TYPE_LABELS[povType ?? ''] || povType || '未设置'
}

export function labelAttributeType(attrType) {
  return ATTRIBUTE_TYPE_LABELS[attrType] || attrType || ''
}
