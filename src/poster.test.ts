import { describe, expect, it } from 'vitest'
import type { YearReport } from './report'
import { buildPosterModel, truncateText } from './poster'

const report: YearReport = {
  year: 2025,
  totalMessages: 12345,
  sentMessages: 6000,
  receivedMessages: 6345,
  unknownDirectionMessages: 0,
  activeDays: 266,
  activeConversations: 18,
  directFriendCount: 11,
  heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
  typeCounts: [{ type: 'text', count: 12000 }],
  topFriends: [{ id: 'a', name: '一个名字特别特别长的好朋友', count: 999, sent: 500, received: 499 }],
  keywords: [{ word: '一个特别特别长的年度关键词', count: 80 }],
}

describe('poster model', () => {
  it('collects the values shown on the downloadable poster', () => {
    report.heatmap[5][20] = 88
    const model = buildPosterModel(report, '微信账号 1')

    expect(model).toMatchObject({
      year: 2025,
      accountLabel: '微信账号 1',
      totalMessages: 12345,
      sentMessages: 6000,
      receivedMessages: 6345,
      activeDays: 266,
      peakTime: '周六 20:00',
    })
    expect(model.topFriend.length).toBeLessThanOrEqual(12)
    expect(model.topKeyword.length).toBeLessThanOrEqual(12)
    expect(model.pages).toHaveLength(10)
    expect(model.pages.map((page) => page.kind)).toEqual([
      'cover',
      'overview',
      'rhythm',
      'milestones',
      'words',
      'friends',
      'groups',
      'monthly',
      'mix',
      'closing',
    ])
  })

  it('truncates long labels with an ellipsis', () => {
    expect(truncateText('短名字', 5)).toBe('短名字')
    expect(truncateText('1234567890', 6)).toBe('12345…')
  })
})
