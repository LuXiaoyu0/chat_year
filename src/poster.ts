import { zipSync } from 'fflate'
import type { YearReport } from './report'
import { formatHour, formatNumber, getHeatmapPeak, typeLabel } from './presentation'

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

export const truncateText = (value: string, maximum: number): string => {
  const characters = [...value]
  if (characters.length <= maximum) return value
  return `${characters.slice(0, Math.max(1, maximum - 1)).join('')}…`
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

const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const WIDTH = 1080
const HEIGHT = 1440
const BASE = 64
const RIGHT = WIDTH - BASE

const FONT_BODY = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
const FONT_DISPLAY = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
const FONT_NUMBER = '"Bahnschrift", "Arial Narrow", "DIN Alternate", sans-serif'
const FONT_SERIF = '"Songti SC", "STSong", "SimSun", serif'

const PALETTE = {
  ink: '#f7f4ff',
  dim: 'rgba(247, 244, 255, 0.58)',
  line: 'rgba(247, 244, 255, 0.16)',
  coral: '#ff5b4d',
  orange: '#ff8a3d',
  yellow: '#ffd84d',
  cyan: '#55e6ff',
  mint: '#58f0b1',
  violet: '#9a7bff',
  pink: '#ff72c6',
  night: '#05070e',
}

const pad2 = (value: number): string => String(value).padStart(2, '0')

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
      ? `${WEEKDAYS[peak.weekday]} ${formatHour(peak.hour)}`
      : '暂无',
    topFriend: truncateText(report.topFriends[0]?.name ?? '暂无', 12),
    topKeyword: truncateText(report.keywords[0]?.word ?? '暂无', 12),
    story: `你和「${truncateText(report.topFriends[0]?.name ?? '熟悉的人', 8)}」聊得最多，「${truncateText(report.keywords[0]?.word ?? '生活', 8)}」反复出现。`,
    heatmap: report.heatmap,
    report,
    pages: POSTER_PAGES.map((page) => ({ ...page })),
  }
}

const linearGradient = (
  context: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: Array<[number, string]>,
): CanvasGradient => {
  const gradient = context.createLinearGradient(x0, y0, x1, y1)
  stops.forEach(([offset, color]) => gradient.addColorStop(offset, color))
  return gradient
}

const paintBackground = (
  context: CanvasRenderingContext2D,
  stops: Array<[number, string]>,
  angle: 'vertical' | 'diagonal' = 'diagonal',
) => {
  context.fillStyle = angle === 'vertical'
    ? linearGradient(context, 0, 0, 0, HEIGHT, stops)
    : linearGradient(context, 0, 0, WIDTH, HEIGHT, stops)
  context.fillRect(0, 0, WIDTH, HEIGHT)
}

const paintGlow = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  fade = 'rgba(0,0,0,0)',
) => {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, color)
  gradient.addColorStop(0.56, color.replace(/[\d.]+(?=\))/, (match) => {
    const value = Number(match)
    return String(Math.max(0, value * 0.42))
  }))
  gradient.addColorStop(1, fade)
  context.fillStyle = gradient
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

const paintTexture = (
  context: CanvasRenderingContext2D,
  color = 'rgba(255,255,255,0.07)',
) => {
  context.save()
  context.strokeStyle = color
  context.lineWidth = 1
  for (let x = 76; x < WIDTH; x += 76) {
    context.beginPath()
    context.moveTo(x, 0)
    context.lineTo(x, HEIGHT)
    context.stroke()
  }
  for (let y = 98; y < HEIGHT; y += 98) {
    context.beginPath()
    context.moveTo(0, y)
    context.lineTo(WIDTH, y)
    context.stroke()
  }
  context.fillStyle = color
  for (let x = 38; x < WIDTH; x += 76) {
    for (let y = 44; y < HEIGHT; y += 98) context.fillRect(x, y, 2, 2)
  }
  context.restore()
}

const drawBrand = (
  context: CanvasRenderingContext2D,
  pageIndex: number,
  label: string,
  color = PALETTE.ink,
) => {
  context.fillStyle = color
  context.font = `900 17px ${FONT_DISPLAY}`
  context.fillText('聊天年度报告', BASE, 70)
  context.globalAlpha = 0.56
  context.font = `700 10px ${FONT_NUMBER}`
  context.fillText(`CHAT YEARBOOK / ${label}`, BASE, 94)
  context.textAlign = 'right'
  context.fillText(`${pad2(pageIndex + 1)} / ${pad2(POSTER_PAGES.length)}`, RIGHT, 72)
  context.textAlign = 'left'
  context.globalAlpha = 1
}

const drawFooter = (
  context: CanvasRenderingContext2D,
  color = PALETTE.ink,
) => {
  context.save()
  context.globalAlpha = 0.28
  context.strokeStyle = color
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(BASE, 1358)
  context.lineTo(RIGHT, 1358)
  context.stroke()
  context.globalAlpha = 0.62
  context.fillStyle = color
  context.font = `700 10px ${FONT_NUMBER}`
  context.fillText('LOCAL ONLY / YOUR CHAT STAYS YOURS', BASE, 1392)
  context.textAlign = 'right'
  context.fillText('CHAT YEARBOOK', RIGHT, 1392)
  context.restore()
  context.textAlign = 'left'
}

const wrapLines = (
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
    } else line = candidate
  }
  if (line) lines.push(line)
  return lines
}

const drawParagraph = (
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  lineHeight: number,
  maxLines = 3,
) => {
  const lines = wrapLines(context, text, width).slice(0, maxLines)
  lines.forEach((line, index) => context.fillText(line, x, y + index * lineHeight))
}

const drawGradientText = (
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  stops: Array<[number, string]>,
) => {
  context.save()
  context.fillStyle = linearGradient(context, x, y - 80, x + context.measureText(text).width, y, stops)
  context.fillText(text, x, y)
  context.restore()
}

const drawPill = (
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  color: string,
  fontSize = 18,
) => {
  context.font = `800 ${fontSize}px ${FONT_BODY}`
  const width = context.measureText(text).width + 32
  context.beginPath()
  context.roundRect(x, y - fontSize - 12, width, fontSize + 24, 999)
  context.fillStyle = fill
  context.fill()
  context.fillStyle = color
  context.fillText(text, x + 16, y)
  return width
}

const drawMetric = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  value: string,
  accent: string,
  color = PALETTE.ink,
) => {
  context.fillStyle = accent
  context.font = `800 12px ${FONT_NUMBER}`
  context.fillText(label, x, y)
  context.fillStyle = color
  context.font = `900 68px ${FONT_NUMBER}`
  context.fillText(value, x, y + 78)
}

const drawCover = (context: CanvasRenderingContext2D, model: PosterModel) => {
  paintBackground(context, [[0, '#05060d'], [0.58, '#0c0d22'], [1, '#070a18']])
  paintGlow(context, 850, 480, 560, 'rgba(255,83,72,0.48)')
  paintGlow(context, 160, 1160, 520, 'rgba(84,92,255,0.28)')
  paintTexture(context, 'rgba(255,255,255,0.06)')

  context.save()
  context.strokeStyle = 'rgba(255,255,255,0.12)'
  context.lineWidth = 1.5
  for (const radius of [310, 430, 575]) {
    context.beginPath()
    context.arc(850, 740, radius, 0, Math.PI * 2)
    context.stroke()
  }
  context.restore()
  drawBrand(context, 0, '年度封面')

  context.fillStyle = PALETTE.ink
  context.font = `900 228px ${FONT_NUMBER}`
  context.fillText(String(model.year), 54, 360)
  context.globalAlpha = 0.14
  context.fillStyle = PALETTE.cyan
  context.fillText(String(model.year), 60, 366)
  context.globalAlpha = 1

  context.fillStyle = 'rgba(247,244,255,0.56)'
  context.font = `700 13px ${FONT_NUMBER}`
  context.fillText('A YEAR IN CONVERSATIONS', BASE, 436)

  context.fillStyle = PALETTE.ink
  context.font = `900 76px ${FONT_DISPLAY}`
  context.fillText('把这一年的聊天，', BASE, 552)
  context.font = `900 82px ${FONT_DISPLAY}`
  drawGradientText(context, '翻成一页故事。', BASE, 646, [
    [0, PALETTE.coral],
    [0.55, PALETTE.yellow],
    [1, PALETTE.cyan],
  ])

  context.fillStyle = PALETTE.dim
  context.font = `500 20px ${FONT_BODY}`
  drawParagraph(context, model.story, BASE, 718, 590, 34, 2)

  context.save()
  context.beginPath()
  context.arc(842, 808, 188, 0, Math.PI * 2)
  context.fillStyle = 'rgba(255,255,255,0.055)'
  context.fill()
  context.strokeStyle = linearGradient(context, 654, 620, 1030, 996, [
    [0, PALETTE.coral],
    [0.5, PALETTE.yellow],
    [1, PALETTE.cyan],
  ])
  context.lineWidth = 3
  context.stroke()
  context.beginPath()
  context.arc(842, 808, 154, 0, Math.PI * 2)
  context.strokeStyle = 'rgba(255,255,255,0.14)'
  context.lineWidth = 1
  context.stroke()
  context.restore()

  context.textAlign = 'center'
  context.fillStyle = PALETTE.dim
  context.font = `700 12px ${FONT_NUMBER}`
  context.fillText('FRIEND MESSAGES / 好友消息', 842, 754)
  context.fillStyle = PALETTE.ink
  context.font = `900 74px ${FONT_NUMBER}`
  context.fillText(formatNumber(model.totalMessages), 842, 844)
  context.fillStyle = PALETTE.yellow
  context.font = `800 18px ${FONT_BODY}`
  context.fillText('条消息', 842, 890)
  context.textAlign = 'left'

  context.fillStyle = 'rgba(247,244,255,0.62)'
  context.font = `700 11px ${FONT_NUMBER}`
  context.fillText('MOST TALKED WITH / 最常聊', BASE, 1000)
  context.fillStyle = PALETTE.ink
  context.font = `900 30px ${FONT_DISPLAY}`
  context.fillText(model.topFriend, BASE, 1046)
  context.fillStyle = 'rgba(247,244,255,0.62)'
  context.font = `700 11px ${FONT_NUMBER}`
  context.fillText('FRIEND WORD / 好友关键词', BASE, 1114)
  context.fillStyle = PALETTE.yellow
  context.font = `900 30px ${FONT_DISPLAY}`
  context.fillText(model.topKeyword, BASE, 1160)

  context.fillStyle = PALETTE.dim
  context.font = `500 15px ${FONT_BODY}`
  context.fillText(
    `发送 ${formatNumber(model.sentMessages)}  ·  接收 ${formatNumber(model.receivedMessages)}`,
    BASE,
    1274,
  )
  drawFooter(context)
}

const drawOverview = (context: CanvasRenderingContext2D, model: PosterModel) => {
  paintBackground(context, [[0, '#07112f'], [0.48, '#0b2f96'], [1, '#06112d']])
  paintGlow(context, 900, 240, 520, 'rgba(85,230,255,0.28)')
  paintGlow(context, 90, 1200, 520, 'rgba(154,123,255,0.26)')
  paintTexture(context)
  drawBrand(context, 1, '全年总览')

  context.fillStyle = PALETTE.cyan
  context.font = `800 16px ${FONT_NUMBER}`
  context.fillText('FRIEND MESSAGES / 好友消息', BASE, 190)
  context.fillStyle = PALETTE.ink
  context.font = `900 156px ${FONT_NUMBER}`
  const totalText = formatNumber(model.totalMessages)
  context.fillText(totalText, 56, 380)
  const totalWidth = context.measureText(totalText).width
  context.fillStyle = PALETTE.yellow
  context.font = `900 28px ${FONT_BODY}`
  context.fillText('条', 56 + totalWidth + 18, 380)

  context.strokeStyle = 'rgba(247,244,255,0.22)'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(BASE, 520)
  context.lineTo(RIGHT, 520)
  context.stroke()

  const stats = [
    ['SENT / 发出', formatNumber(model.sentMessages), PALETTE.coral],
    ['RECEIVED / 接收', formatNumber(model.receivedMessages), PALETTE.cyan],
    ['ACTIVE DAYS / 活跃', formatNumber(model.activeDays), PALETTE.yellow],
    ['FRIENDS / 单聊好友', formatNumber(model.directFriendCount), PALETTE.mint],
  ] as const
  stats.forEach(([label, value, accent], index) => {
    const x = BASE + index * 244
    if (index > 0) {
      context.strokeStyle = 'rgba(247,244,255,0.12)'
      context.beginPath()
      context.moveTo(x - 22, 590)
      context.lineTo(x - 22, 764)
      context.stroke()
    }
    drawMetric(context, x, 594, label, value, accent)
  })

  context.fillStyle = PALETTE.ink
  context.font = `900 48px ${FONT_DISPLAY}`
  context.fillText('每一次发送，', BASE, 920)
  context.fillStyle = PALETTE.cyan
  context.fillText('都是某个时刻的你。', BASE, 984)
  context.fillStyle = PALETTE.dim
  context.font = `500 17px ${FONT_BODY}`
  context.fillText(
    `共 ${formatNumber(model.report.activeConversations)} 个活跃好友会话 · 方向未知 ${formatNumber(model.report.unknownDirectionMessages)} 条`,
    BASE,
    1050,
  )
  context.font = `900 190px ${FONT_NUMBER}`
  context.fillStyle = 'rgba(247,244,255,0.055)'
  context.textAlign = 'right'
  context.fillText(String(model.year), RIGHT, 1190)
  context.textAlign = 'left'
  drawFooter(context)
}

const drawRhythm = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
) => {
  paintBackground(context, [[0, '#031316'], [0.56, '#072d2c'], [1, '#041518']], 'vertical')
  paintGlow(context, 820, 410, 520, 'rgba(88,240,177,0.24)')
  paintTexture(context, 'rgba(88,240,177,0.07)')
  drawBrand(context, 2, '聊天节奏')
  const peak = getHeatmapPeak(model.heatmap)

  context.fillStyle = PALETTE.ink
  context.font = `900 74px ${FONT_DISPLAY}`
  context.fillText('你和好友的聊天，', BASE, 220)
  context.fillStyle = PALETTE.mint
  context.fillText('什么时候最热闹？', BASE, 300)

  context.fillStyle = 'rgba(247,244,255,0.56)'
  context.font = `700 12px ${FONT_NUMBER}`
  context.fillText('PEAK TIME / 年度高峰', BASE, 372)
  context.fillStyle = PALETTE.yellow
  context.font = `900 58px ${FONT_NUMBER}`
  context.fillText(
    peak.count > 0 ? `${WEEKDAYS[peak.weekday]} ${formatHour(peak.hour)}` : '暂无',
    BASE,
    438,
  )
  context.textAlign = 'right'
  context.fillStyle = PALETTE.ink
  context.font = `900 30px ${FONT_NUMBER}`
  context.fillText(`${formatNumber(peak.count)} 条`, RIGHT, 438)
  context.textAlign = 'left'

  const cell = 24
  const gap = 6
  const startX = 166
  const startY = 560
  const maximum = Math.max(1, ...model.heatmap.flat())
  ;[0, 6, 12, 18, 23].forEach((hour) => {
    context.fillStyle = 'rgba(247,244,255,0.48)'
    context.font = `600 10px ${FONT_NUMBER}`
    context.fillText(`${pad2(hour)}:00`, startX + hour * (cell + gap), 532)
  })
  model.heatmap.forEach((row, weekday) => {
    context.fillStyle = 'rgba(247,244,255,0.56)'
    context.font = `600 14px ${FONT_BODY}`
    context.fillText(WEEKDAYS[weekday], BASE, startY + weekday * (cell + gap) + 18)
    row.forEach((count, hour) => {
      const ratio = count / maximum
      context.fillStyle = count === 0
        ? 'rgba(88,240,177,0.08)'
        : ratio > 0.66
          ? PALETTE.yellow
          : ratio > 0.3
            ? PALETTE.cyan
            : 'rgba(88,240,177,0.58)'
      context.globalAlpha = count === 0 ? 1 : 0.48 + ratio * 0.52
      context.beginPath()
      context.roundRect(
        startX + hour * (cell + gap),
        startY + weekday * (cell + gap),
        cell,
        cell,
        5,
      )
      context.fill()
    })
  })
  context.globalAlpha = 1

  context.strokeStyle = 'rgba(247,244,255,0.18)'
  context.beginPath()
  context.moveTo(BASE, 1046)
  context.lineTo(RIGHT, 1046)
  context.stroke()
  context.fillStyle = PALETTE.ink
  context.font = `900 44px ${FONT_DISPLAY}`
  context.fillText('颜色越亮，越想说话。', BASE, 1128)
  context.fillStyle = PALETTE.dim
  context.font = `500 17px ${FONT_BODY}`
  context.fillText('它记录的不是作息表，是你把时间交给了谁。', BASE, 1180)
  drawFooter(context)
}

const shortDate = (date: string | undefined): string => {
  if (!date) return '—'
  const [, month, day] = date.split('-').map(Number)
  return month && day ? `${pad2(month)}.${pad2(day)}` : '—'
}

const drawMilestones = (
  context: CanvasRenderingContext2D,
  model: PosterModel,
) => {
  paintBackground(context, [[0, '#ff3f3d'], [0.52, '#f42e6f'], [1, '#b51678']])
  paintGlow(context, 860, 250, 480, 'rgba(255,232,91,0.3)')
  paintTexture(context, 'rgba(255,255,255,0.09)')
  drawBrand(context, 3, '高光时刻')

  context.fillStyle = 'rgba(255,255,255,0.72)'
  context.font = `800 13px ${FONT_NUMBER}`
  context.fillText('BIGGEST DAY / 最热闹的一天', BASE, 180)
  context.fillStyle = PALETTE.ink
  context.font = `900 172px ${FONT_NUMBER}`
  context.fillText(shortDate(model.report.peakDay?.date), BASE, 390)
  context.fillStyle = PALETTE.yellow
  context.font = `900 76px ${FONT_NUMBER}`
  context.fillText(
    model.report.peakDay ? `${formatNumber(model.report.peakDay.count)} 条` : '暂无',
    BASE,
    488,
  )

  context.fillStyle = 'rgba(255,255,255,0.11)'
  context.font = `900 330px ${FONT_NUMBER}`
  context.textAlign = 'right'
  context.fillText('DAY', RIGHT, 430)
  context.textAlign = 'left'

  context.strokeStyle = 'rgba(255,255,255,0.34)'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(BASE, 670)
  context.lineTo(RIGHT, 670)
  context.stroke()

  const stats = [
    ['最长连续聊天', `${formatNumber(model.report.longestStreak ?? 0)} 天`],
    ['私聊活跃天数', `${formatNumber(model.activeDays)} 天`],
    ['好友消息', `${formatNumber(model.totalMessages)} 条`],
  ]
  stats.forEach(([label, value], index) => {
    const y = 760 + index * 144
    context.fillStyle = 'rgba(255,255,255,0.6)'
    context.font = `700 13px ${FONT_BODY}`
    context.fillText(label, BASE, y)
    context.fillStyle = PALETTE.ink
    context.font = `900 52px ${FONT_DISPLAY}`
    context.fillText(value, BASE, y + 62)
    if (index < stats.length - 1) {
      context.strokeStyle = 'rgba(255,255,255,0.16)'
      context.beginPath()
      context.moveTo(BASE, y + 92)
      context.lineTo(RIGHT, y + 92)
      context.stroke()
    }
  })

  context.fillStyle = 'rgba(255,255,255,0.62)'
  context.font = `500 18px ${FONT_BODY}`
  context.fillText('日子会被翻过去，聊天把它留下来。', BASE, 1248)
  drawFooter(context)
}

const drawWords = (context: CanvasRenderingContext2D, model: PosterModel) => {
  paintBackground(context, [[0, '#090626'], [0.5, '#1a1554'], [1, '#120b2e']])
  paintGlow(context, 890, 560, 500, 'rgba(154,123,255,0.36)')
  paintGlow(context, 150, 1130, 500, 'rgba(255,114,198,0.2)')
  paintTexture(context, 'rgba(154,123,255,0.08)')
  drawBrand(context, 4, '文字与关键词')

  context.fillStyle = PALETTE.ink
  context.font = `900 70px ${FONT_DISPLAY}`
  context.fillText('你说过的话，', BASE, 220)
  context.fillStyle = PALETTE.violet
  context.fillText('比想象中更多。', BASE, 300)

  context.fillStyle = 'rgba(247,244,255,0.52)'
  context.font = `700 12px ${FONT_NUMBER}`
  context.fillText('FRIEND CHARACTERS / 我发出的好友文字', BASE, 398)
  context.fillStyle = PALETTE.yellow
  context.font = `900 116px ${FONT_NUMBER}`
  const sentCharacters = formatNumber(model.report.sentCharacters ?? 0)
  context.fillText(sentCharacters, 56, 520)
  const sentWidth = context.measureText(sentCharacters).width
  context.fillStyle = PALETTE.ink
  context.font = `800 20px ${FONT_BODY}`
  context.fillText('字', 56 + sentWidth + 16, 520)

  context.fillStyle = 'rgba(247,244,255,0.52)'
  context.font = `700 12px ${FONT_NUMBER}`
  context.fillText('RECEIVED / 好友发来的文字', BASE, 628)
  context.fillStyle = PALETTE.cyan
  context.font = `900 52px ${FONT_NUMBER}`
  const receivedCharacters = formatNumber(model.report.receivedCharacters ?? 0)
  context.fillText(receivedCharacters, BASE, 692)
  const receivedWidth = context.measureText(receivedCharacters).width
  context.fillStyle = PALETTE.dim
  context.font = `500 16px ${FONT_BODY}`
  context.fillText('字', BASE + receivedWidth + 12, 688)

  context.fillStyle = PALETTE.ink
  context.font = `900 34px ${FONT_DISPLAY}`
  context.fillText('好友年度关键词', BASE, 790)
  const colors = [PALETTE.yellow, PALETTE.cyan, PALETTE.pink, PALETTE.mint, PALETTE.violet]
  const keywords = model.report.keywords.slice(0, 10)
  if (keywords.length === 0) {
    context.fillStyle = PALETTE.dim
    context.font = `500 20px ${FONT_BODY}`
    context.fillText('这一年还没有提取到关键词。', BASE, 870)
  } else {
    const maximum = Math.max(1, keywords[0]?.count ?? 0)
    let x = BASE
    let y = 870
    keywords.forEach((item, index) => {
      const size = 26 + Math.round((item.count / maximum) * 32)
      context.font = `900 ${size}px ${FONT_DISPLAY}`
      const word = truncateText(item.word, 9)
      const width = context.measureText(word).width
      if (x + width > RIGHT - 40) {
        x = BASE
        y += 94
      }
      context.fillStyle = colors[index % colors.length]
      context.globalAlpha = index < 3 ? 1 : 0.76
      context.fillText(word, x, y)
      context.globalAlpha = 0.52
      context.fillStyle = PALETTE.ink
      context.font = `600 12px ${FONT_NUMBER}`
      context.fillText(`${item.count} 次`, x + width + 10, y - 2)
      context.globalAlpha = 1
      x += width + 44
    })
  }
  drawFooter(context)
}

const drawFriends = (context: CanvasRenderingContext2D, model: PosterModel) => {
  paintBackground(context, [[0, '#ffd343'], [0.58, '#ffab37'], [1, '#ff5d47']])
  paintGlow(context, 900, 120, 460, 'rgba(255,255,255,0.35)')
  paintTexture(context, 'rgba(10,10,16,0.07)')
  drawBrand(context, 5, '私聊好友', '#171612')

  const top = model.report.topFriends[0]
  context.fillStyle = '#171612'
  context.font = `900 18px ${FONT_NUMBER}`
  context.fillText('TOP FRIEND / 年度好友', BASE, 182)
  context.font = `900 146px ${FONT_DISPLAY}`
  context.fillText(truncateText(top?.name ?? '暂无', 8), BASE, 350)
  context.font = `900 46px ${FONT_NUMBER}`
  context.fillText(top ? `${formatNumber(top.count)} 条消息` : '还没有好友私聊', BASE, 430)

  context.fillStyle = 'rgba(23,22,18,0.62)'
  context.font = `600 14px ${FONT_BODY}`
  context.fillText(
    `私聊消息 ${formatNumber(model.report.friendMessages ?? 0)}  ·  活跃 ${formatNumber(model.report.friendActiveDays ?? 0)} 天  ·  发出 ${formatNumber(model.report.friendSentMessages ?? 0)}  ·  收到 ${formatNumber(model.report.friendReceivedMessages ?? 0)}`,
    BASE,
    492,
  )

  const friends = model.report.topFriends.slice(0, 6)
  const maximum = Math.max(1, friends[0]?.count ?? 0)
  friends.forEach((friend, index) => {
    const y = 604 + index * 106
    context.fillStyle = 'rgba(23,22,18,0.46)'
    context.font = `800 14px ${FONT_NUMBER}`
    context.fillText(pad2(index + 1), BASE, y + 28)
    context.fillStyle = '#171612'
    context.font = `900 32px ${FONT_DISPLAY}`
    context.fillText(truncateText(friend.name, 11), 118, y + 30)
    context.textAlign = 'right'
    context.font = `800 18px ${FONT_NUMBER}`
    context.fillText(`${formatNumber(friend.count)} 条`, RIGHT, y + 30)
    context.textAlign = 'left'
    context.strokeStyle = 'rgba(23,22,18,0.58)'
    context.lineWidth = 12
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(118, y + 54)
    context.lineTo(RIGHT, y + 54)
    context.stroke()
    context.strokeStyle = index === 0 ? '#171612' : 'rgba(23,22,18,0.28)'
    context.beginPath()
    context.moveTo(118, y + 54)
    context.lineTo(118 + (RIGHT - 118) * (friend.count / maximum), y + 54)
    context.stroke()
  })
  context.lineCap = 'butt'
  drawFooter(context, '#171612')
}

const drawGroups = (context: CanvasRenderingContext2D, model: PosterModel) => {
  paintBackground(context, [[0, '#4a3dff'], [0.48, '#263bd8'], [1, '#081a68']])
  paintGlow(context, 820, 430, 500, 'rgba(85,230,255,0.28)')
  paintGlow(context, 170, 1150, 500, 'rgba(255,114,198,0.24)')
  paintTexture(context, 'rgba(255,255,255,0.07)')
  drawBrand(context, 6, '群聊温度')

  context.fillStyle = PALETTE.ink
  context.font = `900 70px ${FONT_DISPLAY}`
  context.fillText('群聊，', BASE, 220)
  context.fillStyle = PALETTE.cyan
  context.fillText('是另一片热闹。', BASE, 300)

  const groups = model.report.topGroups?.slice(0, 6) ?? []
  const topGroup = groups[0]
  context.fillStyle = 'rgba(247,244,255,0.56)'
  context.font = `700 12px ${FONT_NUMBER}`
  context.fillText('TOP GROUP / 最活跃的群', BASE, 390)
  context.fillStyle = PALETTE.ink
  context.font = `900 82px ${FONT_DISPLAY}`
  context.fillText(truncateText(topGroup?.name ?? '暂无群聊', 9), BASE, 484)

  context.fillStyle = 'rgba(247,244,255,0.55)'
  context.font = `700 12px ${FONT_NUMBER}`
  context.fillText('GROUP MESSAGES / 群聊消息', BASE, 590)
  context.fillStyle = PALETTE.yellow
  context.font = `900 122px ${FONT_NUMBER}`
  context.fillText(formatNumber(model.report.groupMessages ?? 0), 58, 710)
  context.fillStyle = PALETTE.ink
  context.font = `700 15px ${FONT_BODY}`
  context.fillText(
    `活跃群聊 ${formatNumber(model.report.groupActiveCount ?? groups.length)}  ·  群里说过话的人 ${formatNumber(model.report.groupActiveSpeakers ?? 0)}  ·  活跃 ${formatNumber(model.report.groupActiveDays ?? 0)} 天`,
    BASE,
    768,
  )

  context.save()
  for (const [x, y, radius, fill, stroke] of [
    [842, 850, 128, 'rgba(255,255,255,0.08)', PALETTE.cyan],
    [706, 1035, 86, 'rgba(255,216,77,0.14)', PALETTE.yellow],
    [940, 1046, 64, 'rgba(255,114,198,0.14)', PALETTE.pink],
  ] as const) {
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fillStyle = fill
    context.fill()
    context.strokeStyle = stroke
    context.lineWidth = 2
    context.stroke()
  }
  context.restore()
  context.textAlign = 'center'
  context.fillStyle = PALETTE.ink
  context.font = `900 34px ${FONT_NUMBER}`
  context.fillText('群聊', 842, 840)
  context.font = `700 14px ${FONT_BODY}`
  context.fillStyle = PALETTE.cyan
  context.fillText('热闹的另一边', 842, 872)
  context.textAlign = 'left'

  groups.slice(0, 3).forEach((group, index) => {
    const y = 1000 + index * 96
    context.fillStyle = 'rgba(247,244,255,0.56)'
    context.font = `700 13px ${FONT_NUMBER}`
    context.fillText(pad2(index + 1), BASE, y + 26)
    context.fillStyle = PALETTE.ink
    context.font = `800 27px ${FONT_DISPLAY}`
    context.fillText(truncateText(group.name, 10), 112, y + 28)
    context.textAlign = 'right'
    context.font = `700 18px ${FONT_NUMBER}`
    context.fillText(`${formatNumber(group.count)} 条`, 610, y + 28)
    context.textAlign = 'left'
  })
  drawFooter(context)
}

const drawMonthly = (context: CanvasRenderingContext2D, model: PosterModel) => {
  paintBackground(context, [[0, '#060818'], [0.5, '#111943'], [1, '#080b23']])
  paintGlow(context, 870, 300, 520, 'rgba(154,123,255,0.3)')
  paintGlow(context, 100, 1200, 460, 'rgba(85,230,255,0.2)')
  paintTexture(context, 'rgba(255,255,255,0.06)')
  drawBrand(context, 7, '十二个月')

  context.fillStyle = PALETTE.ink
  context.font = `900 68px ${FONT_DISPLAY}`
  context.fillText('十二个月，', BASE, 220)
  context.fillStyle = PALETTE.pink
  context.fillText('十二种陪伴。', BASE, 300)

  const monthly = model.report.monthlyTopFriends ?? []
  const colors = [PALETTE.coral, PALETTE.yellow, PALETTE.cyan, PALETTE.violet]
  for (let month = 1; month <= 12; month += 1) {
    const index = month - 1
    const column = index % 4
    const row = Math.floor(index / 4)
    const x = 174 + column * 244
    const y = 486 + row * 242
    const winner = monthly.find((item) => item.month === month)
    const accent = colors[index % colors.length]
    context.save()
    context.beginPath()
    context.arc(x, y, 94, 0, Math.PI * 2)
    context.fillStyle = 'rgba(255,255,255,0.055)'
    context.fill()
    context.strokeStyle = accent
    context.globalAlpha = winner ? 0.9 : 0.28
    context.lineWidth = 2
    context.stroke()
    context.restore()

    context.textAlign = 'center'
    context.fillStyle = accent
    context.font = `800 12px ${FONT_NUMBER}`
    context.fillText(`${pad2(month)} 月`, x, y - 32)
    context.fillStyle = winner ? PALETTE.ink : 'rgba(247,244,255,0.32)'
    context.font = `900 25px ${FONT_DISPLAY}`
    context.fillText(winner ? truncateText(winner.name, 5) : '—', x, y + 12)
    if (winner) {
      context.fillStyle = PALETTE.dim
      context.font = `600 12px ${FONT_NUMBER}`
      context.fillText(`${formatNumber(winner.count)} 条`, x, y + 42)
    }
    context.textAlign = 'left'
  }
  context.fillStyle = PALETTE.dim
  context.font = `500 16px ${FONT_BODY}`
  context.fillText('每个月，都有人和你把日子聊成了故事。', BASE, 1220)
  drawFooter(context)
}

const drawMix = (context: CanvasRenderingContext2D, model: PosterModel) => {
  paintBackground(context, [[0, '#0b0319'], [0.55, '#27104d'], [1, '#6c145c']])
  paintGlow(context, 820, 680, 520, 'rgba(255,114,198,0.3)')
  paintGlow(context, 180, 280, 430, 'rgba(85,230,255,0.2)')
  paintTexture(context, 'rgba(255,255,255,0.06)')
  drawBrand(context, 8, '消息构成')

  context.fillStyle = PALETTE.ink
  context.font = `900 64px ${FONT_DISPLAY}`
  context.fillText('聊天不只有文字，', BASE, 220)
  context.fillStyle = PALETTE.pink
  context.fillText('还有表情、图片和声音。', BASE, 292)

  const types = model.report.typeCounts.slice(0, 6)
  const total = Math.max(1, model.report.totalMessages)
  const colors = [PALETTE.coral, PALETTE.yellow, PALETTE.cyan, PALETTE.violet, PALETTE.pink, PALETTE.mint]
  const centerX = 768
  const centerY = 726
  const radius = 174
  let angle = -Math.PI / 2
  types.forEach((item, index) => {
    const sweep = (item.count / total) * Math.PI * 2
    context.beginPath()
    context.arc(centerX, centerY, radius, angle, angle + sweep - 0.018)
    context.strokeStyle = colors[index % colors.length]
    context.lineWidth = 52
    context.lineCap = 'butt'
    context.stroke()
    angle += sweep
  })
  context.textAlign = 'center'
  context.fillStyle = PALETTE.ink
  context.font = `900 52px ${FONT_NUMBER}`
  context.fillText(formatNumber(model.totalMessages), centerX, centerY + 8)
  context.fillStyle = PALETTE.dim
  context.font = `500 14px ${FONT_BODY}`
  context.fillText('条好友消息', centerX, centerY + 42)
  context.textAlign = 'left'

  types.forEach((item, index) => {
    const y = 470 + index * 94
    context.fillStyle = colors[index % colors.length]
    context.beginPath()
    context.arc(BASE + 8, y - 7, 7, 0, Math.PI * 2)
    context.fill()
    context.fillStyle = PALETTE.ink
    context.font = `800 26px ${FONT_DISPLAY}`
    context.fillText(typeLabel(item.type), BASE + 30, y)
    context.fillStyle = PALETTE.dim
    context.font = `700 15px ${FONT_NUMBER}`
    context.fillText(formatNumber(item.count), BASE + 30, y + 26)
  })

  context.strokeStyle = 'rgba(247,244,255,0.18)'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(BASE, 1090)
  context.lineTo(RIGHT, 1090)
  context.stroke()
  context.fillStyle = PALETTE.ink
  context.font = `900 30px ${FONT_DISPLAY}`
  context.fillText(
    model.report.unknownDirectionMessages > 0
      ? `${formatNumber(model.report.unknownDirectionMessages)} 条好友消息方向未知`
      : '所有好友消息方向已识别',
    BASE,
    1164,
  )
  context.fillStyle = PALETTE.dim
  context.font = `500 16px ${FONT_BODY}`
  context.fillText('类型占比按本地记录统计，结果只作为年度娱乐画像。', BASE, 1212)
  drawFooter(context)
}

const drawClosing = (context: CanvasRenderingContext2D, model: PosterModel) => {
  paintBackground(
    context,
    [[0, '#04050a'], [0.62, '#0f0b22'], [1, '#080511']],
    'vertical',
  )
  paintGlow(context, 800, 880, 480, 'rgba(255,91,77,0.42)')
  paintGlow(context, 880, 860, 280, 'rgba(255,216,77,0.35)')
  paintTexture(context, 'rgba(255,255,255,0.06)')
  drawBrand(context, 9, '年度收尾')

  context.fillStyle = PALETTE.ink
  context.font = `900 84px ${FONT_DISPLAY}`
  context.fillText('这一年，', BASE, 264)
  context.fillStyle = PALETTE.yellow
  context.fillText('被好好记住了。', BASE, 368)
  context.fillStyle = PALETTE.dim
  context.font = `500 20px ${FONT_BODY}`
  context.fillText('聊天会沉底，但这一年不会。', BASE, 434)

  context.save()
  context.beginPath()
  context.arc(806, 862, 244, 0, Math.PI * 2)
  context.fillStyle = linearGradient(context, 562, 618, 1050, 1106, [
    [0, 'rgba(255,91,77,0.72)'],
    [0.6, 'rgba(255,138,61,0.62)'],
    [1, 'rgba(255,216,77,0.42)'],
  ])
  context.fill()
  context.strokeStyle = 'rgba(247,244,255,0.16)'
  context.lineWidth = 2
  context.stroke()
  context.restore()

  context.textAlign = 'center'
  context.fillStyle = 'rgba(247,244,255,0.74)'
  context.font = `800 14px ${FONT_NUMBER}`
  context.fillText('CHAT YEARBOOK', 806, 812)
  context.fillStyle = PALETTE.ink
  context.font = `900 104px ${FONT_NUMBER}`
  context.fillText(String(model.year), 806, 910)
  context.fillStyle = 'rgba(247,244,255,0.64)'
  context.font = `600 16px ${FONT_BODY}`
  context.fillText('你的聊天，只属于你', 806, 962)
  context.textAlign = 'left'

  context.fillStyle = PALETTE.dim
  context.font = `700 12px ${FONT_NUMBER}`
  context.fillText('PEOPLE / 年度好友', BASE, 642)
  context.fillStyle = PALETTE.ink
  context.font = `900 48px ${FONT_DISPLAY}`
  context.fillText(model.topFriend, BASE, 706)
  context.fillStyle = PALETTE.dim
  context.font = `700 12px ${FONT_NUMBER}`
  context.fillText('WORD / 好友年度关键词', BASE, 790)
  context.fillStyle = PALETTE.yellow
  context.font = `900 42px ${FONT_DISPLAY}`
  context.fillText(model.topKeyword, BASE, 846)

  context.fillStyle = 'rgba(247,244,255,0.08)'
  context.font = `900 280px ${FONT_NUMBER}`
  context.fillText(String(model.year), -20, 1340)
  drawFooter(context)
}

const renderers: Record<PosterPageKind, (context: CanvasRenderingContext2D, model: PosterModel) => void> = {
  cover: drawCover,
  overview: drawOverview,
  rhythm: drawRhythm,
  milestones: drawMilestones,
  words: drawWords,
  friends: drawFriends,
  groups: drawGroups,
  monthly: drawMonthly,
  mix: drawMix,
  closing: drawClosing,
}

export const downloadPoster = async (model: PosterModel): Promise<void> => {
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持生成海报')

  const files: Record<string, Uint8Array> = {}
  for (const [index, page] of model.pages.entries()) {
    renderers[page.kind](context, model)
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
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 10000)
}
