export type ConversationType =
  | 'direct'
  | 'group'
  | 'official'
  | 'system'

export type TextFile = {
  name: string
  content: string
}

export type ImportedMessage = {
  accountId: string
  conversationId: string
  conversationName: string
  conversationType: ConversationType
  id: string
  timestamp: number
  direction: 0 | 1 | 2
  senderName: string
  category: string
  kind: string
  text: string
}

export type ImportedConversation = {
  accountId: string
  messages: ImportedMessage[]
}

export type ImportWarning = {
  file: string
  message: string
}

export type AccountInfo = {
  id: string
  label: string
  years: number[]
  messageCount: number
}

export type Dataset = {
  messages: ImportedMessage[]
  precomputedReports: PrecomputedReport[]
  accounts: AccountInfo[]
  warnings: ImportWarning[]
  parsedFiles: number
  totalFiles: number
}

export type DatasetOverview = {
  accounts: AccountInfo[]
  warnings: ImportWarning[]
  parsedFiles: number
  totalFiles: number
  messageCount: number
  conversationCount: number
}

export type CountItem = {
  type: string
  count: number
}

export type FriendRank = {
  id: string
  name: string
  count: number
  sent: number
  received: number
}

export type GroupRank = FriendRank

export type WordCount = {
  word: string
  count: number
}

export type SenderResolutionCounts = Record<string, number>

export type NativeFailedMessageDb = {
  db: string
  table?: string
  message: string
}

export type NativeDataQuality = {
  selfIdentityResolved: boolean
  failedMessageDbs: NativeFailedMessageDb[]
}

export type PeakDay = {
  date: string
  count: number
}

export type MonthlyTopFriend = {
  month: number
  id: string
  name: string
  count: number
}

export type YearReport = {
  year: number
  totalMessages: number
  sentMessages: number
  receivedMessages: number
  unknownDirectionMessages: number
  activeDays: number
  activeConversations: number
  directFriendCount: number
  heatmap: number[][]
  typeCounts: CountItem[]
  topFriends: FriendRank[]
  keywords: WordCount[]
  senderResolutionCounts?: SenderResolutionCounts
  peakDay?: PeakDay | null
  longestStreak?: number
  sentCharacters?: number
  receivedCharacters?: number
  groupMessages?: number
  groupSentMessages?: number
  groupReceivedMessages?: number
  groupUnknownDirectionMessages?: number
  groupActiveDays?: number
  groupActiveCount?: number
  groupActiveSpeakers?: number
  topGroups?: GroupRank[]
  friendMessages?: number
  friendSentMessages?: number
  friendReceivedMessages?: number
  friendUnknownDirectionMessages?: number
  friendActiveDays?: number
  monthlyTopFriends?: MonthlyTopFriend[]
}

export type PrecomputedReport = {
  accountId: string
  accountLabel: string
  generatedAt: string
  reports: YearReport[]
  dataQuality?: NativeDataQuality
}

type RawRecord = Record<string, unknown>

export const NATIVE_REPORT_FORMATS = [
  'chat-yearbook-native-v1',
  'chat-yearbook-native-v2',
  'chat-yearbook-native-v3',
] as const

export const NATIVE_REPORT_FORMAT = NATIVE_REPORT_FORMATS[2]

const stopWords = new Set([
  '我们',
  '你们',
  '他们',
  '这个',
  '那个',
  '什么',
  '怎么',
  '可以',
  '就是',
  '还是',
  '然后',
  '但是',
  '因为',
  '所以',
  '一个',
  '不是',
  '没有',
  '自己',
  '现在',
  '已经',
  '如果',
  '真的',
  '感觉',
  '今天',
  '明天',
  '昨天',
  '哈哈',
  '哈哈哈',
  '哈哈哈哈哈',
  '好的',
  '谢谢',
  '没事',
])

const asRecord = (value: unknown): RawRecord =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as RawRecord
    : {}

const asString = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : ''

const normalizeTimestamp = (value: unknown): number | null => {
  if (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value.trim())) {
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return null
  return numeric < 1_000_000_000_000 ? numeric * 1000 : numeric
}

const normalizeDirection = (value: unknown): 0 | 1 | 2 => {
  const direction = Number(value)
  return direction === 1 || direction === 2 ? direction : 0
}

export const getConversationType = (id: string): ConversationType => {
  if (id.endsWith('@chatroom')) return 'group'
  if (id.startsWith('gh_')) return 'official'
  if (id === 'filehelper') return 'system'
  return 'direct'
}

export const parseWeFlowFile = (
  fileName: string,
  content: string,
): ImportedConversation => {
  let raw: unknown
  try {
    raw = JSON.parse(content)
  } catch {
    throw new Error(`${fileName} 不是有效的 JSON`)
  }

  const root = asRecord(raw)
  const accountId = asString(root.account_id)
  const conversation = asRecord(root.conversation)
  const conversationId = asString(conversation.id)
  const rawMessages = root.messages

  if (!accountId) throw new Error(`${fileName} 缺少 account_id`)
  if (!conversationId) throw new Error(`${fileName} 缺少 conversation.id`)
  if (!Array.isArray(rawMessages)) throw new Error(`${fileName} 缺少 messages 数组`)

  const conversationName = asString(conversation.display_name) || conversationId
  const conversationType = getConversationType(conversationId)
  const messages: ImportedMessage[] = []

  for (const value of rawMessages) {
    const item = asRecord(value)
    const timestamp = normalizeTimestamp(item.sent_at_unix_ms ?? item.time)
    if (timestamp === null) continue

    const direction = normalizeDirection(item.direction)
    const category = asString(item.category)
    const kind = asString(item.kind)
    const text = asString(item.text) || asString(item.display_text)
    const id = asString(
      item.id ?? item.local_id ?? item.platform_message_id ?? item.server_id,
    )

    messages.push({
      accountId,
      conversationId,
      conversationName,
      conversationType,
      id,
      timestamp,
      direction,
      senderName: asString(item.sender_name)
        || (direction === 2 ? '我' : conversationName),
      category,
      kind,
      text,
    })
  }

  return { accountId, messages }
}

const parseNonNegativeInteger = (value: unknown, path: string): number => {
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(`${path} 必须是非负整数`)
  }
  return number
}

const parseStringArray = (value: unknown, path: string): unknown[] => {
  if (!Array.isArray(value)) throw new Error(`${path} 必须是数组`)
  return value
}

const parseCountItem = (value: unknown, path: string): CountItem => {
  const item = asRecord(value)
  const type = asString(item.type)
  if (!type) throw new Error(`${path}.type 不能为空`)
  return {
    type,
    count: parseNonNegativeInteger(item.count, `${path}.count`),
  }
}

const parseSenderResolutionCounts = (
  value: unknown,
  path: string,
): SenderResolutionCounts | undefined => {
  if (value === undefined) return undefined
  const item = asRecord(value)
  const entries = Object.entries(item)
  return Object.fromEntries(entries.map(([status, count]) => {
    if (!status.trim()) throw new Error(`${path} 包含空的发送者状态`)
    return [
      status,
      parseNonNegativeInteger(count, `${path}.${status}`),
    ]
  }))
}

const parseDataQuality = (
  value: unknown,
  path: string,
): NativeDataQuality | undefined => {
  if (value === undefined) return undefined
  const item = asRecord(value)
  if (typeof item.self_identity_resolved !== 'boolean') {
    throw new Error(`${path}.self_identity_resolved 必须是布尔值`)
  }
  if (!Array.isArray(item.failed_message_dbs)) {
    throw new Error(`${path}.failed_message_dbs 必须是数组`)
  }
  return {
    selfIdentityResolved: item.self_identity_resolved,
    failedMessageDbs: item.failed_message_dbs.map((entry, index) => {
      const failure = asRecord(entry)
      const db = asString(failure.db)
      const message = asString(failure.message)
      if (!db) throw new Error(`${path}.failed_message_dbs[${index}].db 不能为空`)
      if (!message) throw new Error(`${path}.failed_message_dbs[${index}].message 不能为空`)
      const table = asString(failure.table)
      return table ? { db, table, message } : { db, message }
    }),
  }
}

const parseFriendRank = (value: unknown, path: string): FriendRank => {
  const item = asRecord(value)
  const id = asString(item.id)
  if (!id) throw new Error(`${path}.id 不能为空`)
  return {
    id,
    name: asString(item.name) || id,
    count: parseNonNegativeInteger(item.count, `${path}.count`),
    sent: parseNonNegativeInteger(item.sent, `${path}.sent`),
    received: parseNonNegativeInteger(item.received, `${path}.received`),
  }
}

const parseWordCount = (value: unknown, path: string): WordCount => {
  const item = asRecord(value)
  const word = asString(item.word)
  if (!word) throw new Error(`${path}.word 不能为空`)
  return {
    word,
    count: parseNonNegativeInteger(item.count, `${path}.count`),
  }
}

const parseOptionalNonNegativeInteger = (
  value: unknown,
  path: string,
): number | undefined => (
  value === undefined ? undefined : parseNonNegativeInteger(value, path)
)

const parsePeakDay = (value: unknown, path: string): PeakDay | null | undefined => {
  if (value === undefined) return undefined
  if (value === null) return null
  const item = asRecord(value)
  const date = asString(item.date)
  if (!date) throw new Error(`${path}.date 不能为空`)
  return {
    date,
    count: parseNonNegativeInteger(item.count, `${path}.count`),
  }
}

const parseMonthlyTopFriend = (
  value: unknown,
  path: string,
): MonthlyTopFriend => {
  const item = asRecord(value)
  const month = parseNonNegativeInteger(item.month, `${path}.month`)
  if (month < 1 || month > 12) throw new Error(`${path}.month 必须在 1 到 12 之间`)
  const id = asString(item.id)
  if (!id) throw new Error(`${path}.id 不能为空`)
  return {
    month,
    id,
    name: asString(item.name) || id,
    count: parseNonNegativeInteger(item.count, `${path}.count`),
  }
}

const parseYearReport = (value: unknown, index: number): YearReport => {
  const item = asRecord(value)
  const path = `reports[${index}]`
  if (item.year === undefined) throw new Error(`${path} 缺少 year`)

  const year = parseNonNegativeInteger(item.year, `${path}.year`)
  if (year < 1970 || year > 9999) throw new Error(`${path}.year 不在合理范围内`)

  const rawHeatmap = parseStringArray(item.heatmap, `${path}.heatmap`)
  if (rawHeatmap.length !== 7 || rawHeatmap.some((row) => !Array.isArray(row))) {
    throw new Error(`${path}.heatmap 必须是 7 行 × 24 列数组`)
  }
  const heatmap = rawHeatmap.map((row, weekday) => {
    const cells = row as unknown[]
    if (cells.length !== 24) {
      throw new Error(`${path}.heatmap[${weekday}] 必须是 24 列`)
    }
    return cells.map((cell, hour) =>
      parseNonNegativeInteger(cell, `${path}.heatmap[${weekday}][${hour}]`),
    )
  })

  return {
    year,
    totalMessages: parseNonNegativeInteger(item.totalMessages, `${path}.totalMessages`),
    sentMessages: parseNonNegativeInteger(item.sentMessages, `${path}.sentMessages`),
    receivedMessages: parseNonNegativeInteger(item.receivedMessages, `${path}.receivedMessages`),
    unknownDirectionMessages: item.unknownDirectionMessages === undefined
      ? 0
      : parseNonNegativeInteger(
        item.unknownDirectionMessages,
        `${path}.unknownDirectionMessages`,
      ),
    activeDays: parseNonNegativeInteger(item.activeDays, `${path}.activeDays`),
    activeConversations: parseNonNegativeInteger(
      item.activeConversations,
      `${path}.activeConversations`,
    ),
    directFriendCount: parseNonNegativeInteger(
      item.directFriendCount,
      `${path}.directFriendCount`,
    ),
    heatmap,
    typeCounts: parseStringArray(item.typeCounts, `${path}.typeCounts`)
      .map((entry, entryIndex) => parseCountItem(entry, `${path}.typeCounts[${entryIndex}]`)),
    topFriends: parseStringArray(item.topFriends, `${path}.topFriends`)
      .map((entry, entryIndex) => parseFriendRank(entry, `${path}.topFriends[${entryIndex}]`)),
    keywords: parseStringArray(item.keywords, `${path}.keywords`)
      .map((entry, entryIndex) => parseWordCount(entry, `${path}.keywords[${entryIndex}]`)),
    senderResolutionCounts: parseSenderResolutionCounts(
      item.senderResolutionCounts,
      `${path}.senderResolutionCounts`,
    ),
    peakDay: parsePeakDay(item.peakDay, `${path}.peakDay`),
    longestStreak: parseOptionalNonNegativeInteger(
      item.longestStreak,
      `${path}.longestStreak`,
    ),
    sentCharacters: parseOptionalNonNegativeInteger(
      item.sentCharacters,
      `${path}.sentCharacters`,
    ),
    receivedCharacters: parseOptionalNonNegativeInteger(
      item.receivedCharacters,
      `${path}.receivedCharacters`,
    ),
    groupMessages: parseOptionalNonNegativeInteger(
      item.groupMessages,
      `${path}.groupMessages`,
    ),
    groupSentMessages: parseOptionalNonNegativeInteger(
      item.groupSentMessages,
      `${path}.groupSentMessages`,
    ),
    groupReceivedMessages: parseOptionalNonNegativeInteger(
      item.groupReceivedMessages,
      `${path}.groupReceivedMessages`,
    ),
    groupUnknownDirectionMessages: parseOptionalNonNegativeInteger(
      item.groupUnknownDirectionMessages,
      `${path}.groupUnknownDirectionMessages`,
    ),
    groupActiveDays: parseOptionalNonNegativeInteger(
      item.groupActiveDays,
      `${path}.groupActiveDays`,
    ),
    groupActiveCount: parseOptionalNonNegativeInteger(
      item.groupActiveCount,
      `${path}.groupActiveCount`,
    ),
    groupActiveSpeakers: parseOptionalNonNegativeInteger(
      item.groupActiveSpeakers,
      `${path}.groupActiveSpeakers`,
    ),
    topGroups: item.topGroups === undefined
      ? undefined
      : parseStringArray(item.topGroups, `${path}.topGroups`)
        .map((entry, entryIndex) => parseFriendRank(
          entry,
          `${path}.topGroups[${entryIndex}]`,
        )),
    friendMessages: parseOptionalNonNegativeInteger(
      item.friendMessages,
      `${path}.friendMessages`,
    ),
    friendSentMessages: parseOptionalNonNegativeInteger(
      item.friendSentMessages,
      `${path}.friendSentMessages`,
    ),
    friendReceivedMessages: parseOptionalNonNegativeInteger(
      item.friendReceivedMessages,
      `${path}.friendReceivedMessages`,
    ),
    friendUnknownDirectionMessages: parseOptionalNonNegativeInteger(
      item.friendUnknownDirectionMessages,
      `${path}.friendUnknownDirectionMessages`,
    ),
    friendActiveDays: parseOptionalNonNegativeInteger(
      item.friendActiveDays,
      `${path}.friendActiveDays`,
    ),
    monthlyTopFriends: item.monthlyTopFriends === undefined
      ? undefined
      : parseStringArray(item.monthlyTopFriends, `${path}.monthlyTopFriends`)
        .map((entry, entryIndex) => parseMonthlyTopFriend(
          entry,
          `${path}.monthlyTopFriends[${entryIndex}]`,
        )),
  }
}

export const parseNativeReport = (
  fileName: string,
  content: string,
): PrecomputedReport => {
  let raw: unknown
  try {
    raw = JSON.parse(content)
  } catch {
    throw new Error(`${fileName} 不是有效的 JSON`)
  }

  const root = asRecord(raw)
  if (!NATIVE_REPORT_FORMATS.includes(asString(root.format) as typeof NATIVE_REPORT_FORMATS[number])) {
    throw new Error(`${fileName} 不是原生年度报告`)
  }

  const accountId = asString(root.account_id)
  if (!accountId) throw new Error(`${fileName} 缺少 account_id`)

  const rawReports = root.reports
  if (!Array.isArray(rawReports)) throw new Error(`${fileName} 缺少 reports 数组`)

  const reports = rawReports.map((entry, index) => parseYearReport(entry, index))
  return {
    accountId,
    accountLabel: asString(root.account_label) || accountId,
    generatedAt: asString(root.generated_at),
    reports,
    dataQuality: parseDataQuality(root.data_quality, `${fileName}.data_quality`),
  }
}

export const buildDataset = (files: TextFile[]): Dataset => {
  const messages: ImportedMessage[] = []
  const precomputedByAccount = new Map<string, PrecomputedReport>()
  const warnings: ImportWarning[] = []
  const seenMessages = new Set<string>()
  const seenReports = new Set<string>()
  let parsedFiles = 0

  for (const file of files) {
    try {
      let raw: unknown
      try {
        raw = JSON.parse(file.content)
      } catch {
        throw new Error(`${file.name} 不是有效的 JSON`)
      }

      const root = asRecord(raw)
      const sourceFormat = asString(root.format)
      if (NATIVE_REPORT_FORMATS.includes(
        sourceFormat as typeof NATIVE_REPORT_FORMATS[number],
      )) {
        const parsed = parseNativeReport(file.name, file.content)
        parsedFiles += 1
        if (sourceFormat !== NATIVE_REPORT_FORMAT) {
          warnings.push({
            file: file.name,
            message: '这是旧版统计口径，可能包含群聊和公众号消息；请用最新版读取器重新生成',
          })
        }

        for (const failure of parsed.dataQuality?.failedMessageDbs ?? []) {
          warnings.push({
            file: file.name,
            message: `消息库 ${failure.db} 读取失败：${failure.message}`,
          })
        }

        if (parsed.reports.length === 0) {
          warnings.push({ file: file.name, message: '文件里没有年度报告' })
          continue
        }

        const accountReport = precomputedByAccount.get(parsed.accountId) ?? {
          ...parsed,
          reports: [],
        }
        for (const report of parsed.reports) {
          const key = `${parsed.accountId}\u0000${report.year}`
          if (seenReports.has(key)) {
            warnings.push({
              file: file.name,
              message: `跳过重复报告：${report.year} 年`,
            })
            continue
          }
          seenReports.add(key)
          accountReport.reports.push(report)
        }
        precomputedByAccount.set(parsed.accountId, accountReport)
        continue
      }

      const parsed = parseWeFlowFile(file.name, file.content)
      parsedFiles += 1
      if (parsed.messages.length === 0) {
        warnings.push({ file: file.name, message: '文件里没有可分析的消息' })
        continue
      }

      for (const item of parsed.messages) {
        if (item.id) {
          const key = `${item.accountId}\u0000${item.conversationId}\u0000${item.id}`
          if (seenMessages.has(key)) continue
          seenMessages.add(key)
        }
        messages.push(item)
      }
    } catch (error) {
      warnings.push({
        file: file.name,
        message: error instanceof Error ? error.message : '无法解析该文件',
      })
    }
  }

  const precomputedReports = [...precomputedByAccount.values()]
    .filter((report) => report.reports.length > 0)
    .map((report) => ({
      ...report,
      reports: [...report.reports].sort((a, b) => b.year - a.year),
    }))

  const accountMap = new Map<string, {
    years: Set<number>
    count: number
    label: string
  }>()
  for (const item of messages) {
    if (item.conversationType !== 'direct') continue
    const account = accountMap.get(item.accountId) ?? {
      years: new Set<number>(),
      count: 0,
      label: '',
    }
    account.years.add(new Date(item.timestamp).getFullYear())
    account.count += 1
    accountMap.set(item.accountId, account)
  }
  for (const report of precomputedReports) {
    const account = accountMap.get(report.accountId) ?? {
      years: new Set<number>(),
      count: 0,
      label: '',
    }
    account.label = report.accountLabel || account.label
    for (const yearReport of report.reports) {
      account.years.add(yearReport.year)
      account.count += yearReport.totalMessages
    }
    accountMap.set(report.accountId, account)
  }

  const accounts: AccountInfo[] = [...accountMap.entries()]
    .map(([id, value], index) => ({
      id,
      label: value.label || `微信账号 ${index + 1}`,
      years: [...value.years].sort((a, b) => b - a),
      messageCount: value.count,
    }))
    .sort((a, b) => b.messageCount - a.messageCount)

  return {
    messages,
    precomputedReports,
    accounts,
    warnings,
    parsedFiles,
    totalFiles: files.length,
  }
}

export const getOverview = (dataset: Dataset): DatasetOverview => {
  const directMessages = dataset.messages.filter(
    (item) => item.conversationType === 'direct',
  )
  const precomputedMessageCount = dataset.precomputedReports.reduce(
    (total, account) => total
      + account.reports.reduce((sum, report) => sum + report.totalMessages, 0),
    0,
  )
  const precomputedConversationCount = dataset.precomputedReports.reduce(
    (total, account) => total
      + account.reports.reduce((sum, report) => sum + report.activeConversations, 0),
    0,
  )

  return {
    accounts: dataset.accounts,
    warnings: dataset.warnings,
    parsedFiles: dataset.parsedFiles,
    totalFiles: dataset.totalFiles,
    messageCount: directMessages.length + precomputedMessageCount,
    conversationCount: new Set(
      directMessages.map((item) => item.accountId + '\u0000' + item.conversationId),
    ).size + precomputedConversationCount,
  }
}

const localDayKey = (timestamp: number): string => {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

const messageType = (item: ImportedMessage): string =>
  item.category || item.kind || '文本'

const cleanKeywordText = (text: string): string => {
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

const collectWords = (text: string): string[] => {
  const cleaned = cleanKeywordText(text)
  if (!cleaned) return []

  if (typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
    return [...segmenter.segment(cleaned)]
      .filter((part) => part.isWordLike)
      .map((part) => part.segment.trim().toLowerCase())
      .filter((word) => word.length >= 2)
  }

  return cleaned
    .split(/\s+/u)
    .map((word) => word.toLowerCase())
    .filter((word) => word.length >= 2)
}

const extractKeywords = (
  messages: ImportedMessage[],
  limit = 12,
): WordCount[] => {
  const counts = new Map<string, number>()

  for (const item of messages) {
    for (const word of collectWords(item.text)) {
      if (/^\d+$/u.test(word) || stopWords.has(word)) continue
      counts.set(word, (counts.get(word) ?? 0) + 1)
    }
  }

  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'zh-CN'))
    .slice(0, limit)
}

export const analyzeYear = (
  dataset: Dataset,
  accountId: string,
  year: number,
): YearReport => {
  const precomputed = dataset.precomputedReports
    .find((account) => account.accountId === accountId)
    ?.reports.find((report) => report.year === year)
  if (precomputed) return precomputed

  const messages = dataset.messages.filter(
    (item) =>
      item.accountId === accountId
      && new Date(item.timestamp).getFullYear() === year,
  )

  const days = new Set<string>()
  const conversations = new Set<string>()
  const friends = new Set<string>()
  const heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  const typeMap = new Map<string, number>()
  const friendMap = new Map<string, FriendRank>()
  const groupMap = new Map<string, FriendRank>()
  const groupDays = new Set<string>()
  const groupConversations = new Set<string>()
  const groupSpeakers = new Set<string>()
  const directMessages: ImportedMessage[] = []
  let friendMessages = 0
  let friendSentMessages = 0
  let friendReceivedMessages = 0
  let friendUnknownDirectionMessages = 0
  let groupMessages = 0
  let groupSentMessages = 0
  let groupReceivedMessages = 0
  let groupUnknownDirectionMessages = 0
  let sentCharacters = 0
  let receivedCharacters = 0
  let sentMessages = 0
  let receivedMessages = 0
  let unknownDirectionMessages = 0

  for (const item of messages) {
    if (item.conversationType === 'official' || item.conversationType === 'system') continue

    const date = new Date(item.timestamp)
    const day = localDayKey(item.timestamp)

    if (item.conversationType === 'group') {
      groupMessages += 1
      groupDays.add(day)
      groupConversations.add(item.conversationId)
      if (item.direction === 2) groupSentMessages += 1
      else if (item.direction === 1) {
        groupReceivedMessages += 1
        if (item.senderName && item.senderName !== '我') {
          groupSpeakers.add(item.senderName)
        }
      } else groupUnknownDirectionMessages += 1

      const rank = groupMap.get(item.conversationId) ?? {
        id: item.conversationId,
        name: item.conversationName,
        count: 0,
        sent: 0,
        received: 0,
      }
      rank.count += 1
      if (item.direction === 2) rank.sent += 1
      if (item.direction === 1) rank.received += 1
      groupMap.set(item.conversationId, rank)
      continue
    }

    days.add(day)
    conversations.add(item.conversationId)
    friends.add(item.conversationId)
    directMessages.push(item)
    friendMessages += 1
    if (item.direction === 2) {
      sentMessages += 1
      friendSentMessages += 1
    } else if (item.direction === 1) {
      receivedMessages += 1
      friendReceivedMessages += 1
    } else {
      unknownDirectionMessages += 1
      friendUnknownDirectionMessages += 1
    }

    const isTextMessage = item.category === 'text' || item.kind === 'text'
    if (isTextMessage) {
      const characterCount = [...item.text.replace(/\s/gu, '')].length
      if (item.direction === 2) sentCharacters += characterCount
      if (item.direction === 1) receivedCharacters += characterCount
    }
    const weekday = (date.getDay() + 6) % 7
    heatmap[weekday][date.getHours()] += 1

    const type = messageType(item)
    typeMap.set(type, (typeMap.get(type) ?? 0) + 1)

    const rank = friendMap.get(item.conversationId) ?? {
      id: item.conversationId,
      name: item.conversationName,
      count: 0,
      sent: 0,
      received: 0,
    }
    rank.count += 1
    if (item.direction === 2) rank.sent += 1
    if (item.direction === 1) rank.received += 1
    friendMap.set(item.conversationId, rank)
  }

  const typeCounts = [...typeMap.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))

  const topFriends = [...friendMap.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, 8)
  const topGroups = [...groupMap.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, 8)

  return {
    year,
    totalMessages: friendMessages,
    sentMessages,
    receivedMessages,
    unknownDirectionMessages,
    activeDays: days.size,
    activeConversations: conversations.size,
    directFriendCount: friends.size,
    heatmap,
    typeCounts,
    topFriends,
    keywords: extractKeywords(directMessages),
    sentCharacters,
    receivedCharacters,
    friendMessages,
    friendSentMessages,
    friendReceivedMessages,
    friendUnknownDirectionMessages,
    friendActiveDays: days.size,
    groupMessages,
    groupSentMessages,
    groupReceivedMessages,
    groupUnknownDirectionMessages,
    groupActiveDays: groupDays.size,
    groupActiveCount: groupConversations.size,
    groupActiveSpeakers: groupSpeakers.size,
    topGroups,
  }
}
