const stopWords = new Set([
  '我们', '你们', '他们', '她们', '它们', '咱们', '大家', '自己',
  '这个', '那个', '哪个', '这些', '那些', '这里', '那里', '这边', '那边',
  '什么', '怎么', '怎样', '为什么', '如何', '哪里', '哪些',
  '可以', '就是', '还是', '然后', '但是', '因为', '所以', '如果',
  '虽然', '而且', '不过', '只是', '可能', '应该', '需要', '比较',
  '非常', '特别', '其实', '也许', '大概', '好像', '于是', '以及',
  '关于', '对于', '通过', '为了', '还有', '或者', '已经', '现在',
  '不是', '没有', '不能', '不会', '不要', '不用', '是不是', '有没有',
  '今天', '明天', '昨天', '当时', '之后', '之前', '以后', '以前',
  '感觉', '真的', '好的', '谢谢', '没事', '知道', '觉得', '继续',
  '做了', '来说', '来看', '的话', '一下儿',
  '一个', '一份', '一些', '一种', '一次', '一下', '一点', '一起',
  '一直', '一样', '一边', '一边儿', '一会儿', '有点', '有些',
  '哈哈', '哈哈哈', '哈哈哈哈哈',
  '填写', '请假', '姓名', '时间', '日期', '事由', '备注', '提交',
  '表格', '名单', '接龙', '报名', '登记', '通知', '公告', '福利',
  '信息', '手机', '电话', '学号', '班级', '学院', '专业', '部门',
  '地点', '地址', '联系人', '方式', '截止', '统计', '收集', '汇总',
  '确认', '收到', '请假单', '请假条', '报名表', '登记表',
])

const formMarkers = [
  '填写', '请假', '姓名', '时间', '日期', '事由', '备注', '提交',
  '表格', '名单', '接龙', '报名', '登记', '学号', '班级', '学院',
  '专业', '部门', '电话', '手机', '地点', '地址', '截止', '统计',
  '收集', '汇总', '请假单', '请假条', '报名表', '登记表',
]

const formMarkerPattern = new RegExp(
  [...formMarkers].sort((a, b) => b.length - a.length).join('|'),
  'gu',
)
const wordSegmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh-CN', { granularity: 'word' })
  : null
const contactExclusionCache = new WeakMap()

const measureWordPattern =
  /^[一二三四五六七八九十百千万亿两数几每各某]?(?:个|份|张|条|只|件|次|下|点|套|批|位|名|台|本|段|场|双|对|些|种|样|边|面|里|处|回|遍|趟|杯|碗|箱|包|袋|盒|瓶|支|根|棵|片|块|把|辆|架|座|间|层|页|行|句|声|步|岁|年|月|天|周|日|小时|分钟)$/u

const demonstrativePattern =
  /^(?:这|那|哪|每|各|某|其|另)(?:个|份|张|条|只|件|次|些|种|样|边|面|里|时|回|天|年|月|周|日)$/u

function normalizedTerm(value) {
  return cleanKeywordText(value).toLowerCase()
}

function segmentWords(cleaned) {
  if (wordSegmenter) {
    return [...wordSegmenter.segment(cleaned)]
      .filter((part) => part.isWordLike)
      .map((part) => part.segment.trim().toLowerCase())
  }
  return cleaned.split(/\s+/u).map((word) => word.toLowerCase())
}

function isFormOrRosterText(text) {
  const raw = String(text || '').trim()
  if (!raw) return false

  const markers = new Set()
  for (const match of raw.matchAll(formMarkerPattern)) {
    markers.add(match[0])
    if (markers.size >= 3) return true
  }

  const items = raw
    .split(/[\s,，、;；/|]+/u)
    .map((item) => item.trim())
    .filter(Boolean)
  if (items.length < 4) return false
  return items.every((item) => /^[\p{Script=Han}]{2,4}$/u.test(item))
}

export function contactExcludedTerms(contacts) {
  if (!contacts) return new Set()
  if (contactExclusionCache.has(contacts)) {
    return contactExclusionCache.get(contacts)
  }

  const terms = new Set()
  for (const [username, contact] of contacts) {
    if (
      !username
      || username.endsWith('@chatroom')
      || username.startsWith('gh_')
      || username === 'filehelper'
    ) continue
    for (const value of [contact?.display, contact?.remark, contact?.nick]) {
      const cleaned = normalizedTerm(value)
      if (cleaned.length < 2 || /^wxid_/iu.test(cleaned)) continue
      for (const term of segmentWords(cleaned)) {
        if (term.length >= 2) terms.add(term)
      }
    }
  }
  contactExclusionCache.set(contacts, terms)
  return terms
}

export function cleanKeywordText(text) {
  if (!text || text.includes('<')) return ''
  return text
    .replace(/https?:\/\/\S+/giu, ' ')
    .replace(/\[[^\]]{1,16}\]/gu, ' ')
    .replace(/&[a-z]+;/giu, ' ')
    .replace(/[@#]\S+/gu, ' ')
    .replace(/[^\p{Script=Han}\p{L}\s]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
}

export function keywordTokens(text, options = {}) {
  if (isFormOrRosterText(text)) return []
  const cleaned = cleanKeywordText(text)
  if (!cleaned) return []
  const excludedTerms = options.excludedTerms instanceof Set
    ? options.excludedTerms
    : new Set(options.excludedTerms || [])

  return segmentWords(cleaned).filter((word) =>
    word.length >= 2
    && !stopWords.has(word)
    && !excludedTerms.has(word)
    && !measureWordPattern.test(word)
    && !demonstrativePattern.test(word)
    && !/^\d+$/u.test(word))
}
