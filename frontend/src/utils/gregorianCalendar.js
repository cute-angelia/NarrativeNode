/**
 * Gregorian Calendar — the default calendar provider for NarrativeNode.
 *
 * This file is pure data: weekday / season / month label sets, the
 * days-per-month table, and standard Earth time-unit names. It plugs
 * into `calendarConventions.js` via `setActiveCalendar()`.
 *
 * To define a custom fantasy calendar (different season counts,
 * different weekday names, 13-month world, "moons" instead of months,
 * etc.), copy the shape of this file into a new module and call
 * `setActiveCalendar(MY_CUSTOM_CALENDAR)` somewhere on app / story
 * load. The accessor API in `calendarConventions.js` doesn't change.
 *
 * Shape contract — every calendar provider must expose:
 *   weekdays:    { long: string[], short: string[] }
 *   seasons:     { long: string[] }
 *   months:      { long: string[], short: string[] }
 *   monthDays:   number[]            (length === months.long.length)
 *   februaryIndex: number | null     (index of the leap-day month, or null)
 *   timeUnits:   { [key: string]: { singular, plural, short } }
 *
 * Storage indices in the SceneNode model are integers into these arrays
 * (0-based for arrays; date_month on the backend is 1-indexed and
 * converts at the read/write boundary). Renaming a label here is purely
 * cosmetic and never invalidates a saved scene.
 */
export const GREGORIAN_CALENDAR = {
  weekdays: {
    long:  ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'],
    short: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
  },
  seasons: {
    // Indices 0..3 are the four temperate seasons; 4..5 are the
    // tropical-climate Wet / Dry pair. Stories set in tropical
    // regions can pick the latter pair without remixing the
    // temperate set. Backend `SceneNode.season` is `Optional[int]`
    // so no model migration is needed.
    long: ['春季', '夏季', '秋季', '冬季', '雨季', '旱季'],
  },
  months: {
    long:  ['一月', '二月', '三月', '四月', '五月', '六月',
            '七月', '八月', '九月', '十月', '十一月', '十二月'],
    short: ['1月', '2月', '3月', '4月', '5月', '6月',
            '7月', '8月', '9月', '10月', '11月', '12月'],
  },
  // Days-per-month base table. February uses 28 (non-leap); the 29th
  // is treated as an explicit per-scene "leap day" assertion that adds
  // one to the count when the writer picks day 29.
  monthDays:     [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
  februaryIndex: 1,
  timeUnits: {
    minute: { singular: '分钟', plural: '分钟', short: '分' },
    hour:   { singular: '小时', plural: '小时', short: '时' },
    day:    { singular: '天',   plural: '天',   short: '天' },
    week:   { singular: '周',   plural: '周',   short: '周' },
  },
}
