import { describe, expect, it } from 'vitest'
import type { YearReport } from './report'
import {
  buildReportStory,
  formatDataQualityNote,
  formatHour,
  formatPeakDay,
  getHeatmapPeak,
  typeLabel,
} from './presentation'

const report: YearReport = {
  year: 2025,
  totalMessages: 1280,
  sentMessages: 620,
  receivedMessages: 660,
  unknownDirectionMessages: 0,
  activeDays: 188,
  activeConversations: 12,
  directFriendCount: 8,
  heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
  typeCounts: [{ type: 'text', count: 1000 }],
  topFriends: [{ id: 'wxid_a', name: '小林', count: 321, sent: 160, received: 161 }],
  keywords: [{ word: '实验', count: 30 }],
}

describe('presentation helpers', () => {
  it('translates known message types and preserves unknown types', () => {
    expect(typeLabel('text')).toBe('文字')
    expect(typeLabel('link')).toBe('链接')
    expect(typeLabel('app')).toBe('应用消息')
    expect(typeLabel('custom_event')).toBe('custom_event')
  })

  it('finds the busiest weekday and hour cell', () => {
    report.heatmap[2][21] = 40
    expect(getHeatmapPeak(report.heatmap)).toEqual({
      weekday: 2,
      hour: 21,
      count: 40,
    })
    expect(formatHour(21)).toBe('21:00')
  })

  it('creates a personal one-line story from the strongest signals', () => {
    expect(buildReportStory(report)).toContain('小林')
    expect(buildReportStory(report)).toContain('实验')
    expect(buildReportStory(report)).toContain('21:00')
  })

  it('warns when message directions could not be resolved', () => {
    expect(formatDataQualityNote({
      ...report,
      unknownDirectionMessages: 3,
    })).toContain('3')
    expect(formatDataQualityNote(report)).toBeNull()
  })

  it('formats the busiest day for the yearly highlights', () => {
    expect(formatPeakDay({ date: '2025-03-08', count: 42 }))
      .toBe('3月8日 · 42 条')
    expect(formatPeakDay(null)).toBe('暂无')
  })
})
