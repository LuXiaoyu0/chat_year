import type { YearReport } from './report'
import { formatHour, formatNumber, getHeatmapPeak } from './presentation'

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
}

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
  context.fillText(formatNumber(model.totalMessages), 94, 790)
  context.font = '700 22px "Microsoft YaHei", sans-serif'
  const totalWidth = context.measureText(formatNumber(model.totalMessages)).width
  context.fillStyle = '#f5c84c'
  context.fillText('条', 105 + Math.min(760, totalWidth + 150), 787)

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

export const downloadPoster = async (model: PosterModel): Promise<void> => {
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持生成海报')

  drawPoster(context, model)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => {
      if (value) resolve(value)
      else reject(new Error('海报生成失败，请重试'))
    }, 'image/png')
  })

  const downloadUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = downloadUrl
  anchor.download = `${model.year}-聊天年度报告.png`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
}
