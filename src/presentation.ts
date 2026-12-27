import type { PeakDay, YearReport } from './report'

const labels: Record<string, string> = {
  text: '文字',
  link: '链接',
  xml: '结构化消息',
  image: '图片',
  video: '视频',
  voice: '语音',
  file: '文件',
  emoji: '表情',
  sticker: '表情包',
  system: '系统消息',
  quote: '引用',
  card: '名片',
  location: '位置',
  red_packet: '红包',
  transfer: '转账',
  mini_program: '小程序',
  app: '应用消息',
}

export const typeLabel = (type: string): string =>
  labels[type.toLowerCase()] ?? type

export const formatHour = (hour: number): string =>
  `${String(hour).padStart(2, '0')}:00`

export const formatNumber = (value: number): string =>
  new Intl.NumberFormat('zh-CN').format(value)

export const formatDataQualityNote = (report: YearReport): string | null => {
  if (report.unknownDirectionMessages <= 0) return null
  return `有 ${formatNumber(report.unknownDirectionMessages)} 条好友消息方向未知，未计入发送或接收。`
}

export const formatPeakDay = (peakDay: PeakDay | null | undefined): string => {
  if (!peakDay) return '暂无'
  const [, month, day] = peakDay.date.split('-').map(Number)
  if (!month || !day) return `${peakDay.date} · ${formatNumber(peakDay.count)} 条`
  return `${month}月${day}日 · ${formatNumber(peakDay.count)} 条`
}

export const getHeatmapPeak = (heatmap: number[][]) => {
  let peak = { weekday: 0, hour: 0, count: 0 }
  heatmap.forEach((row, weekday) => {
    row.forEach((count, hour) => {
      if (count > peak.count) peak = { weekday, hour, count }
    })
  })
  return peak
}

const weekdayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export const buildReportStory = (report: YearReport): string => {
  const parts: string[] = []
  const topFriend = report.topFriends[0]
  const keyword = report.keywords[0]
  const peak = getHeatmapPeak(report.heatmap)

  if (topFriend) parts.push(`你和「${topFriend.name}」聊得最多`)
  if (keyword) parts.push(`「${keyword.word}」反复出现在好友对话里`)
  if (peak.count > 0) {
    parts.push(`最活跃的时刻是${weekdayNames[peak.weekday]} ${formatHour(peak.hour)}`)
  }

  return parts.length > 0 ? `${parts.join('，')}。` : '这一年，你的聊天记录很安静。'
}
