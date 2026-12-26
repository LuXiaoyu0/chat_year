import { zipSync } from 'fflate'
import type { YearReport } from './report'
import { formatHour, formatNumber, formatPeakDay, getHeatmapPeak, typeLabel } from './presentation'

export type PosterPageKind =
  | 'cover'
  | 'overview'
  | 'rhythm'
  | 'milestones'
  | 'words'
  | 'friends'
  | 'groups'
  | 'monthly'
  | 'mix'
  | 'closing'

export type PosterPage = {
  kind: PosterPageKind
  label: string
}

export type PosterModel = {
  year: number
  accountLabel: string
  totalMessages: number
  sentMessages: number
  receivedMessages: number
  activeDays: number
  directFriendCount: number
  peakTime: string
  topFriend: string
  topKeyword: string
  story: string
  heatmap: number[][]
  report: YearReport
  pages: PosterPage[]
}

const POSTER_PAGES: PosterPage[] = [
  { kind: 'cover', label: '年度封面' },
  { kind: 'overview', label: '全年总览' },
  { kind: 'rhythm', label: '聊天节奏' },
  { kind: 'milestones', label: '高光时刻' },
  { kind: 'words', label: '文字与关键词' },
  { kind: 'friends', label: '年度好友' },
  { kind: 'groups', label: '群聊温度' },
  { kind: 'monthly', label: '十二个月' },
  { kind: 'mix', label: '消息构成' },
  { kind: 'closing', label: '年度收尾' },
]

export const truncateText = (value: string, maximum: number): string => {
  const characters = [...value]
  if (characters.length <= maximum) return value
  return `${characters.slice(0, Math.max(1, maximum - 1)).join('')}…`
}

const weekdayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export const buildPosterModel = (
  report: YearReport,
  accountLabel: string,
): PosterModel => {
  const peak = getHeatmapPeak(report.heatmap)
  return {
    year: report.year,
    accountLabel: truncateText(accountLabel, 16),
    totalMessages: report.totalMessages,
    sentMessages: report.sentMessages,
    receivedMessages: report.receivedMessages,
    activeDays: report.activeDays,
    directFriendCount: report.directFriendCount,
    peakTime: peak.count > 0
      ? `${weekdayNames[peak.weekday]} ${formatHour(peak.hour)}`
      : '暂无',
    topFriend: truncateText(report.topFriends[0]?.name ?? '暂无', 12),
    topKeyword: truncateText(report.keywords[0]?.word ?? '暂无', 12),
    story: `你和「${truncateText(report.topFriends[0]?.name ?? '熟悉的人', 8)}」聊得最多，「${truncateText(report.keywords[0]?.word ?? '生活', 8)}」反复出现。`,
    heatmap: report.heatmap,
    report,
    pages: POSTER_PAGES.map((page) => ({ ...page })),
  }
}

const roundedRect = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
  stroke?: string,
) => {
  context.beginPath()
  context.roundRect(x, y, width, height, radius)
  context.fillStyle = fill
  context.fill()
  if (stroke) {
    context.strokeStyle = stroke
    context.lineWidth = 2
    context.stroke()
  }
}

const wrappedLines = (
  context: CanvasRenderingContext2D,
  text: string,
  maximumWidth: number,
): string[] => {
  const lines: string[] = []
  let line = ''

  for (const character of [...text]) {
    if (character === '\n') {
      lines.push(line)
      line = ''
      continue
    }
    const candidate = line + character
    if (line && context.measureText(candidate).width > maximumWidth) {
      lines.push(line)
      line = character
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

const drawWrappedText = (
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maximumWidth: number,
  lineHeight: number,
  maximumLines: number,
) => {
  const lines = wrappedLines(context, text, maximumWidth)
  const visible = lines.slice(0, maximumLines)
  if (lines.length > maximumLines) {
    visible[maximumLines - 1] = truncateText(visible[maximumLines - 1], Math.max(2, visible[maximumLines - 1].length + 1))
  }
  visible.forEach((line, index) => context.fillText(line, x, y + index * lineHeight))
}

const drawMiniHeatmap = (
  context: CanvasRenderingContext2D,
  heatmap: number[][],
  x: number,
  y: number,
) => {
  const maximum = Math.max(1, ...heatmap.flat())
  const cell = 11
  const gap = 4
  heatmap.forEach((row, weekday) => {
    row.forEach((count, hour) => {
      const intensity = count === 0 ? 0.06 : 0.18 + (count / maximum) * 0.82
      context.fillStyle = `rgba(255, 107, 53, ${intensity})`
      context.fillRect(x + hour * (cell + gap), y + weekday * (cell + gap), cell, cell)
    })
  })
}

const drawMetricsCard = (
  context: CanvasRenderingContext2D,
  x: number,
  label: string,
  value: string,
  fill: string,
) => {
  roundedRect(context, x, 920, 220, 150, 20, fill, '#171612')
  context.fillStyle = '#171612'
  context.font = '700 18px "Cascadia Mono", Consolas, monospace'
  context.fillText(label, x + 20, 956)
  context.font = '700 46px "Songti SC", "STSong", serif'
  context.fillText(value, x + 20, 1027)
}

const drawPoster = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
) => {
  const width = 1080
  context.clearRect(0, 0, width, 1440)
  context.fillStyle = '#f4efe5'
  context.fillRect(0, 0, width, 1440)

  context.save()
  context.globalAlpha = 0.08
  context.fillStyle = '#171612'
  for (let x = 24; x < width; x += 32) {
    for (let y = 24; y < 1440; y += 32) context.fillRect(x, y, 1.5, 1.5)
  }
  context.restore()

  roundedRect(context, 64, 58, 66, 66, 16, '#f5c84c', '#171612')
  context.fillStyle = '#171612'
  context.font = '700 34px "Songti SC", "STSong", serif'
  context.fillText('年', 84, 103)
  context.font = '700 19px "Microsoft YaHei", sans-serif'
  context.fillText('聊天年度报告', 148, 86)
  context.font = '12px "Cascadia Mono", Consolas, monospace'
  context.fillStyle = '#726b60'
  context.fillText(`CHAT YEARBOOK / ${model.accountLabel}`, 148, 108)

  context.fillStyle = '#171612'
  context.font = '900 220px "Cascadia Mono", Consolas, monospace'
  context.fillText(String(model.year), 54, 345)

  context.fillStyle = '#ff6b35'
  context.beginPath()
  context.arc(920, 167, 86, 0, Math.PI * 2)
  context.fill()
  context.strokeStyle = '#171612'
  context.lineWidth = 2
  context.stroke()
  context.fillStyle = '#171612'
  context.textAlign = 'center'
  context.font = '800 19px "Cascadia Mono", Consolas, monospace'
  context.fillText('YEAR', 920, 160)
  context.font = '700 11px "Cascadia Mono", Consolas, monospace'
  context.fillText('LOCAL ONLY', 920, 181)
  context.textAlign = 'left'

  context.fillStyle = '#171612'
  context.font = '700 68px "Songti SC", "STSong", serif'
  context.fillText('这一年的聊天，', 64, 423)
  context.fillText('都写在这里。', 64, 495)
  context.fillStyle = '#5b554d'
  context.font = '22px "Microsoft YaHei", sans-serif'
  drawWrappedText(context, model.story, 64, 535, 650, 34, 2)

  roundedRect(context, 64, 610, 952, 270, 28, '#171612')
  context.fillStyle = '#f5c84c'
  context.font = '700 14px "Cascadia Mono", Consolas, monospace'
  context.fillText('TOTAL MESSAGES / 全年消息', 100, 657)

  context.fillStyle = '#fffaf0'
  context.font = '700 118px "Songti SC", "STSong", serif'
  const totalLabel = formatNumber(model.totalMessages)
  context.fillText(totalLabel, 94, 790)
  const totalWidth = context.measureText(totalLabel).width
  context.fillStyle = '#f5c84c'
  context.font = '700 22px "Microsoft YaHei", sans-serif'
  context.fillText('条', 94 + totalWidth + 12, 787)

  context.fillStyle = 'rgba(255, 250, 240, 0.6)'
  context.font = '16px "Microsoft YaHei", sans-serif'
  context.fillText(`发出 ${formatNumber(model.sentMessages)}`, 102, 833)
  context.fillText(`接收 ${formatNumber(model.receivedMessages)}`, 248, 833)

  context.fillStyle = '#fffaf0'
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText('MESSAGE RHYTHM', 650, 657)
  drawMiniHeatmap(context, model.heatmap, 650, 682)
  context.fillStyle = 'rgba(255, 250, 240, 0.48)'
  context.font = '12px "Microsoft YaHei", sans-serif'
  context.fillText('一周 × 24 小时', 650, 830)

  drawMetricsCard(context, 64, 'SENT / 发出', formatNumber(model.sentMessages), '#fffaf0')
  drawMetricsCard(context, 308, 'RECEIVED / 接收', formatNumber(model.receivedMessages), '#fffaf0')
  drawMetricsCard(context, 552, 'ACTIVE DAYS / 活跃', formatNumber(model.activeDays), '#fffaf0')
  drawMetricsCard(context, 796, 'FRIENDS / 好友', formatNumber(model.directFriendCount), '#f5c84c')

  roundedRect(context, 64, 1100, 610, 216, 22, '#fffaf0', '#171612')
  context.fillStyle = '#726b60'
  context.font = '700 14px "Cascadia Mono", Consolas, monospace'
  context.fillText('MOST TALKED WITH / 联系最多', 90, 1143)
  context.fillStyle = '#171612'
  context.font = '700 46px "Songti SC", "STSong", serif'
  context.fillText(model.topFriend, 90, 1205)
  context.fillStyle = '#726b60'
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText('YEARLY WORD / 年度关键词', 90, 1254)
  context.fillStyle = '#127d73'
  context.font = '700 32px "Songti SC", "STSong", serif'
  context.fillText(model.topKeyword, 90, 1287)

  roundedRect(context, 698, 1100, 318, 216, 22, '#127d73', '#171612')
  context.fillStyle = '#f5c84c'
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText('PEAK TIME / 高峰时刻', 726, 1147)
  context.fillStyle = '#fffaf0'
  context.font = '700 31px "Songti SC", "STSong", serif'
  context.fillText(model.peakTime, 726, 1204)
  context.fillStyle = 'rgba(255, 250, 240, 0.66)'
  context.font = '15px "Microsoft YaHei", sans-serif'
  context.fillText('聊天会沉底，', 726, 1252)
  context.fillText('但这一年不会。', 726, 1278)

  context.strokeStyle = 'rgba(23, 22, 18, 0.2)'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(64, 1362)
  context.lineTo(1016, 1362)
  context.stroke()
  context.fillStyle = '#726b60'
  context.font = '11px "Cascadia Mono", Consolas, monospace'
  context.fillText('LOCAL PROCESSING / YOUR DATA STAYS YOURS', 64, 1395)
  context.textAlign = 'right'
  context.fillText('CHAT YEARBOOK', 1016, 1395)
  context.textAlign = 'left'
}

const posterWeekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const pad2 = (value: number): string => String(value).padStart(2, '0')

type PosterPalette = {
  background: string
  ink: string
  accent: string
  muted: string
  card: string
}

const drawPageChrome = (
  context: CanvasRenderingContext2D,
  pageIndex: number,
  label: string,
  title: string,
  palette: PosterPalette,
) => {
  context.clearRect(0, 0, 1080, 1440)
  context.fillStyle = palette.background
  context.fillRect(0, 0, 1080, 1440)
  context.save()
  context.globalAlpha = 0.07
  context.fillStyle = palette.ink
  for (let x = 24; x < 1080; x += 32) {
    for (let y = 24; y < 1440; y += 32) context.fillRect(x, y, 1.5, 1.5)
  }
  context.restore()

  context.fillStyle = palette.ink
  context.font = '700 18px "Songti SC", "STSong", serif'
  context.fillText('聊天年度报告', 64, 72)
  context.font = '12px "Cascadia Mono", Consolas, monospace'
  context.fillStyle = palette.muted
  context.fillText(`CHAT YEARBOOK / ${label}`, 64, 100)
  context.textAlign = 'right'
  context.fillText(
    `${pad2(pageIndex + 1)} / ${pad2(POSTER_PAGES.length)}`,
    1016,
    76,
  )
  context.textAlign = 'left'

  context.fillStyle = palette.ink
  context.font = '700 58px "Songti SC", "STSong", serif'
  drawWrappedText(context, title, 64, 190, 952, 66, 2)

  context.strokeStyle = palette.muted
  context.globalAlpha = 0.35
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(64, 1352)
  context.lineTo(1016, 1352)
  context.stroke()
  context.globalAlpha = 1
  context.fillStyle = palette.muted
  context.font = '11px "Cascadia Mono", Consolas, monospace'
  context.fillText('LOCAL PROCESSING / YOUR DATA STAYS YOURS', 64, 1387)
  context.textAlign = 'right'
  context.fillText('CHAT YEARBOOK', 1016, 1387)
  context.textAlign = 'left'
}

const drawStatCard = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  value: string,
  palette: PosterPalette,
  emphasis = false,
) => {
  roundedRect(
    context,
    x,
    y,
    width,
    height,
    24,
    emphasis ? palette.accent : palette.card,
    palette.ink,
  )
  context.fillStyle = palette.ink
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText(label, x + 24, y + 42)
  context.font = '700 38px "Songti SC", "STSong", serif'
  drawWrappedText(context, value, x + 24, y + height - 38, width - 48, 42, 2)
}

const drawOverviewPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    1,
    '全年总览',
    '这一年，你在微信里留下了多少痕迹？',
    palette,
  )
  roundedRect(context, 64, 300, 952, 250, 28, '#171612')
  context.fillStyle = '#f5c84c'
  context.font = '700 14px "Cascadia Mono", Consolas, monospace'
  context.fillText('TOTAL MESSAGES / 全年消息', 100, 347)
  context.fillStyle = '#fffaf0'
  context.font = '700 138px "Songti SC", "STSong", serif'
  context.fillText(formatNumber(model.totalMessages), 94, 506)
  context.fillStyle = '#f5c84c'
  context.font = '700 20px "Microsoft YaHei", sans-serif'
  context.fillText('条', 100, 420)

  const cardWidth = 226
  const gap = 16
  const y = 610
  drawStatCard(context, 64, y, cardWidth, 230, 'SENT / 发出', formatNumber(model.sentMessages), palette, true)
  drawStatCard(context, 64 + (cardWidth + gap), y, cardWidth, 230, 'RECEIVED / 接收', formatNumber(model.receivedMessages), palette)
  drawStatCard(context, 64 + (cardWidth + gap) * 2, y, cardWidth, 230, 'ACTIVE DAYS / 活跃', formatNumber(model.activeDays), palette)
  drawStatCard(context, 64 + (cardWidth + gap) * 3, y, cardWidth, 230, 'FRIENDS / 好友', formatNumber(model.directFriendCount), palette)

  context.fillStyle = palette.muted
  context.font = '18px "Microsoft YaHei", sans-serif'
  context.fillText(
    `共 ${formatNumber(model.report.activeConversations)} 个活跃会话  ·  ${formatNumber(model.report.unknownDirectionMessages)} 条方向未知`,
    64,
    920,
  )
  context.fillStyle = palette.ink
  context.font = '700 34px "Songti SC", "STSong", serif'
  context.fillText('每个数字，都是这一年真实发生过的对话。', 64, 1030)
}

const drawRhythmPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    2,
    '聊天节奏',
    '你的聊天，什么时候最热闹？',
    palette,
  )
  const peak = getHeatmapPeak(model.heatmap)
  roundedRect(context, 64, 300, 952, 128, 24, '#f5c84c')
  context.fillStyle = '#171612'
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText('PEAK TIME / 年度高峰', 96, 346)
  context.font = '700 44px "Songti SC", "STSong", serif'
  context.fillText(
    peak.count > 0 ? `${posterWeekdays[peak.weekday]} ${formatHour(peak.hour)}` : '暂无',
    96,
    400,
  )
  context.textAlign = 'right'
  context.font = '700 20px "Microsoft YaHei", sans-serif'
  context.fillText(`${formatNumber(peak.count)} 条消息`, 984, 400)
  context.textAlign = 'left'

  const cell = 23
  const cellGap = 6
  const startX = 116
  const startY = 520
  const maximum = Math.max(1, ...model.heatmap.flat())
  model.heatmap.forEach((row, weekday) => {
    context.fillStyle = palette.muted
    context.font = '14px "Microsoft YaHei", sans-serif'
    context.fillText(posterWeekdays[weekday], 64, startY + weekday * (cell + cellGap) + 17)
    row.forEach((count, hour) => {
      const intensity = count === 0 ? 0.08 : 0.2 + (count / maximum) * 0.8
      context.fillStyle = `rgba(245, 200, 76, ${intensity})`
      context.fillRect(
        startX + hour * (cell + cellGap),
        startY + weekday * (cell + cellGap),
        cell,
        cell,
      )
    })
  })
  context.fillStyle = palette.muted
  context.font = '15px "Microsoft YaHei", sans-serif'
  context.fillText('00:00', startX, 830)
  context.fillText('12:00', startX + 12 * (cell + cellGap), 830)
  context.textAlign = 'right'
  context.fillText('23:00', 1016, 830)
  context.textAlign = 'left'
  context.fillStyle = palette.ink
  context.font = '700 34px "Songti SC", "STSong", serif'
  context.fillText('颜色越亮，说明那个时刻的你，越想说话。', 64, 1010)
}

const drawMilestonesPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    3,
    '高光时刻',
    '这一年，最难忘的是哪几天？',
    palette,
  )
  const cards = [
    ['最热闹的一天', formatPeakDay(model.report.peakDay)],
    ['最长连续聊天', `${formatNumber(model.report.longestStreak ?? 0)} 天`],
    ['活跃天数', `${formatNumber(model.activeDays)} 天`],
    ['群聊消息', `${formatNumber(model.report.groupMessages ?? 0)} 条`],
  ]
  cards.forEach(([label, value], index) => {
    const column = index % 2
    const row = Math.floor(index / 2)
    drawStatCard(
      context,
      64 + column * 488,
      320 + row * 260,
      464,
      230,
      label,
      value,
      palette,
      index === 0,
    )
  })
  context.fillStyle = palette.ink
  context.font = '700 32px "Songti SC", "STSong", serif'
  context.fillText('日子会被翻过去，聊天会把它留下来。', 64, 970)
}

const drawWordsPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    4,
    '文字与关键词',
    '说过的话，原来有这么多。',
    palette,
  )
  drawStatCard(
    context,
    64,
    310,
    464,
    220,
    '我发出的文字',
    `${formatNumber(model.report.sentCharacters ?? 0)} 字`,
    palette,
    true,
  )
  drawStatCard(
    context,
    552,
    310,
    464,
    220,
    '收到的文字',
    `${formatNumber(model.report.receivedCharacters ?? 0)} 字`,
    palette,
  )

  context.fillStyle = palette.muted
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText('YEARLY WORDS / 年度关键词', 64, 620)
  const keywords = model.report.keywords.slice(0, 8)
  if (keywords.length === 0) {
    context.fillStyle = palette.ink
    context.font = '700 30px "Songti SC", "STSong", serif'
    context.fillText('这一年，没有留下足够的关键词。', 64, 690)
  } else {
    keywords.forEach((item, index) => {
      const column = index % 2
      const row = Math.floor(index / 2)
      const x = 64 + column * 488
      const y = 660 + row * 132
      roundedRect(context, x, y, 464, 106, 18, palette.card, palette.ink)
      context.fillStyle = palette.ink
      context.font = '700 28px "Songti SC", "STSong", serif'
      context.fillText(truncateText(item.word, 13), x + 24, y + 45)
      context.fillStyle = palette.accent
      context.font = '700 14px "Cascadia Mono", Consolas, monospace'
      context.fillText(`${formatNumber(item.count)} 次`, x + 24, y + 78)
    })
  }
}

const drawFriendsPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    5,
    '年度好友',
    '这一年，谁最常出现在你的对话框？',
    palette,
  )
  const top = model.report.topFriends[0]
  roundedRect(context, 64, 300, 952, 230, 28, '#171612')
  context.fillStyle = '#f5c84c'
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText('TOP FRIEND / 联系最多', 96, 344)
  context.fillStyle = '#fffaf0'
  context.font = '700 64px "Songti SC", "STSong", serif'
  context.fillText(truncateText(top?.name ?? '暂无', 10), 96, 436)
  context.fillStyle = '#f5c84c'
  context.font = '700 24px "Microsoft YaHei", sans-serif'
  context.fillText(top ? `${formatNumber(top.count)} 条消息` : '这一年还没有好友私聊', 96, 486)

  const friends = model.report.topFriends.slice(0, 5)
  const maximum = Math.max(1, friends[0]?.count ?? 0)
  friends.forEach((friend, index) => {
    const y = 610 + index * 126
    context.fillStyle = palette.muted
    context.font = '700 14px "Cascadia Mono", Consolas, monospace'
    context.fillText(pad2(index + 1), 64, y + 30)
    context.fillStyle = palette.ink
    context.font = '700 30px "Songti SC", "STSong", serif'
    context.fillText(truncateText(friend.name, 12), 118, y + 32)
    context.textAlign = 'right'
    context.font = '700 20px "Microsoft YaHei", sans-serif'
    context.fillText(`${formatNumber(friend.count)} 条`, 1016, y + 32)
    context.textAlign = 'left'
    roundedRect(context, 118, y + 50, 898, 22, 11, palette.card, palette.ink)
    roundedRect(
      context,
      118,
      y + 50,
      Math.max(24, 898 * (friend.count / maximum)),
      22,
      11,
      index === 0 ? palette.accent : palette.ink,
    )
  })
}

const drawGroupsPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    6,
    '群聊温度',
    '群聊，是另一片热闹。',
    palette,
  )
  const cards = [
    ['群聊消息', formatNumber(model.report.groupMessages ?? 0)],
    ['活跃群聊', formatNumber(model.report.groupActiveCount ?? model.report.topGroups?.length ?? 0)],
    ['群里说过话的人', formatNumber(model.report.groupActiveSpeakers ?? 0)],
    ['群聊活跃天数', `${formatNumber(model.report.groupActiveDays ?? 0)} 天`],
  ]
  cards.forEach(([label, value], index) => {
    drawStatCard(
      context,
      64 + index * 244,
      310,
      220,
      190,
      label,
      value,
      palette,
      index === 0,
    )
  })

  context.fillStyle = palette.muted
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText('TOP GROUPS / 最活跃的群', 64, 585)
  const groups = model.report.topGroups?.slice(0, 6) ?? []
  if (groups.length === 0) {
    context.fillStyle = palette.ink
    context.font = '700 30px "Songti SC", "STSong", serif'
    context.fillText('这一年还没有读到群聊消息。', 64, 670)
    return
  }
  const maximum = Math.max(1, groups[0]?.count ?? 0)
  groups.forEach((group, index) => {
    const y = 650 + index * 108
    context.fillStyle = palette.muted
    context.font = '700 14px "Cascadia Mono", Consolas, monospace'
    context.fillText(pad2(index + 1), 64, y + 28)
    context.fillStyle = palette.ink
    context.font = '700 28px "Songti SC", "STSong", serif'
    context.fillText(truncateText(group.name, 12), 118, y + 30)
    context.textAlign = 'right'
    context.font = '700 18px "Microsoft YaHei", sans-serif'
    context.fillText(`${formatNumber(group.count)} 条`, 1016, y + 30)
    context.textAlign = 'left'
    roundedRect(context, 118, y + 48, 898, 18, 9, palette.card, palette.ink)
    roundedRect(
      context,
      118,
      y + 48,
      Math.max(24, 898 * (group.count / maximum)),
      18,
      9,
      index === 0 ? palette.accent : palette.ink,
    )
  })
}

const drawMonthlyPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    7,
    '十二个月',
    '十二个月，十二个常聊的人。',
    palette,
  )
  const monthly = model.report.monthlyTopFriends ?? []
  for (let month = 1; month <= 12; month += 1) {
    const index = month - 1
    const column = index % 3
    const row = Math.floor(index / 3)
    const x = 64 + column * 316
    const y = 330 + row * 190
    const winner = monthly.find((item) => item.month === month)
    roundedRect(context, x, y, 300, 164, 20, palette.card, palette.ink)
    context.fillStyle = palette.muted
    context.font = '700 13px "Cascadia Mono", Consolas, monospace'
    context.fillText(`${pad2(month)} 月`, x + 22, y + 36)
    context.fillStyle = palette.ink
    context.font = '700 26px "Songti SC", "STSong", serif'
    context.fillText(winner ? truncateText(winner.name, 8) : '—', x + 22, y + 98)
    if (winner) {
      context.fillStyle = palette.accent
      context.font = '700 14px "Cascadia Mono", Consolas, monospace'
      context.fillText(`${formatNumber(winner.count)} 条`, x + 22, y + 132)
    }
  }
}

const drawMixPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    8,
    '消息构成',
    '聊天不只有文字，还有表情、图片和语音。',
    palette,
  )
  const types = model.report.typeCounts.slice(0, 6)
  const maximum = Math.max(1, types[0]?.count ?? 0)
  types.forEach((item, index) => {
    const y = 390 + index * 116
    context.fillStyle = palette.ink
    context.font = '700 26px "Songti SC", "STSong", serif'
    context.fillText(typeLabel(item.type), 64, y + 28)
    context.textAlign = 'right'
    context.font = '700 17px "Cascadia Mono", Consolas, monospace'
    context.fillText(formatNumber(item.count), 1016, y + 28)
    context.textAlign = 'left'
    roundedRect(context, 240, y + 4, 760, 24, 12, palette.card, palette.ink)
    roundedRect(
      context,
      240,
      y + 4,
      Math.max(26, 760 * (item.count / maximum)),
      24,
      12,
      index === 0 ? palette.accent : palette.ink,
    )
  })
  roundedRect(context, 64, 1140, 952, 116, 24, '#127d73')
  context.fillStyle = '#fffaf0'
  context.font = '700 28px "Songti SC", "STSong", serif'
  context.fillText(
    model.report.unknownDirectionMessages > 0
      ? `有 ${formatNumber(model.report.unknownDirectionMessages)} 条消息方向未知`
      : '所有消息方向已识别',
    96,
    1210,
  )
}

const drawClosingPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  palette: PosterPalette,
) => {
  drawPageChrome(
    context,
    9,
    '年度收尾',
    '这一年，被好好记住了。',
    palette,
  )
  const topFriend = model.report.topFriends[0]
  const keyword = model.report.keywords[0]
  roundedRect(context, 64, 330, 952, 200, 26, '#fffaf0')
  context.fillStyle = '#171612'
  context.font = '700 13px "Cascadia Mono", Consolas, monospace'
  context.fillText('年度搭子', 96, 375)
  context.font = '700 46px "Songti SC", "STSong", serif'
  context.fillText(truncateText(topFriend?.name ?? '暂无', 12), 96, 454)
  context.fillStyle = '#127d73'
  context.font = '700 28px "Songti SC", "STSong", serif'
  context.fillText(keyword ? `年度关键词：${truncateText(keyword.word, 12)}` : '年度关键词：暂无', 96, 495)

  context.fillStyle = palette.ink
  context.font = '700 42px "Songti SC", "STSong", serif'
  context.fillText('聊天会沉底，但这一年不会。', 64, 720)
  context.fillStyle = palette.muted
  context.font = '20px "Microsoft YaHei", sans-serif'
  context.fillText('你的聊天，只属于你。', 64, 780)
  context.font = '700 68px "Cascadia Mono", Consolas, monospace'
  context.fillStyle = palette.accent
  context.fillText(String(model.year), 64, 1000)
}

const drawPosterPage = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
  page: PosterPage,
  pageIndex: number,
) => {
  const palettes: Record<PosterPageKind, PosterPalette> = {
    cover: { background: '#f4efe5', ink: '#171612', accent: '#ff6b35', muted: '#726b60', card: '#fffaf0' },
    overview: { background: '#f4efe5', ink: '#171612', accent: '#ff6b35', muted: '#726b60', card: '#fffaf0' },
    rhythm: { background: '#163832', ink: '#fffaf0', accent: '#ff6b35', muted: '#9fb0da', card: '#254c46' },
    milestones: { background: '#f5c84c', ink: '#171612', accent: '#ff6b35', muted: '#5b554d', card: '#fffaf0' },
    words: { background: '#fffaf0', ink: '#171612', accent: '#127d73', muted: '#726b60', card: '#f4efe5' },
    friends: { background: '#f5c84c', ink: '#171612', accent: '#ff6b35', muted: '#5b554d', card: '#fffaf0' },
    groups: { background: '#163832', ink: '#fffaf0', accent: '#f5c84c', muted: '#9fb0da', card: '#254c46' },
    monthly: { background: '#f4efe5', ink: '#171612', accent: '#127d73', muted: '#726b60', card: '#fffaf0' },
    mix: { background: '#163832', ink: '#fffaf0', accent: '#f5c84c', muted: '#9fb0da', card: '#254c46' },
    closing: { background: '#171612', ink: '#fffaf0', accent: '#f5c84c', muted: '#a59e93', card: '#fffaf0' },
  }
  const palette = palettes[page.kind]
  if (page.kind === 'cover') {
    drawPoster(context, model)
    return
  }
  if (page.kind === 'overview') drawOverviewPage(context, model, palette)
  else if (page.kind === 'rhythm') drawRhythmPage(context, model, palette)
  else if (page.kind === 'milestones') drawMilestonesPage(context, model, palette)
  else if (page.kind === 'words') drawWordsPage(context, model, palette)
  else if (page.kind === 'friends') drawFriendsPage(context, model, palette)
  else if (page.kind === 'groups') drawGroupsPage(context, model, palette)
  else if (page.kind === 'monthly') drawMonthlyPage(context, model, palette)
  else if (page.kind === 'mix') drawMixPage(context, model, palette)
  else drawClosingPage(context, model, palette)
}

export const downloadPoster = async (model: PosterModel): Promise<void> => {
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持生成海报')

  const files: Record<string, Uint8Array> = {}
  for (const [index, page] of model.pages.entries()) {
    drawPosterPage(context, model, page, index)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => {
        if (value) resolve(value)
        else reject(new Error(`第 ${index + 1} 页海报生成失败，请重试`))
      }, 'image/png')
    })
    files[`${pad2(index + 1)}-${page.kind}.png`] = new Uint8Array(await blob.arrayBuffer())
  }

  const archive = zipSync(files, { level: 0 })
  const archiveBuffer = archive.buffer.slice(
    archive.byteOffset,
    archive.byteOffset + archive.byteLength,
  ) as ArrayBuffer
  const blob = new Blob([archiveBuffer], { type: 'application/zip' })
  const downloadUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = downloadUrl
  anchor.download = `${model.year}-聊天年度报告-10页.zip`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
}
