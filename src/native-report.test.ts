import { describe, expect, it } from 'vitest'
import {
  analyzeYear,
  buildDataset,
  getOverview,
  parseNativeReport,
  type YearReport,
} from './report'

const report: YearReport = {
  year: 2025,
  totalMessages: 120,
  sentMessages: 45,
  receivedMessages: 75,
  unknownDirectionMessages: 0,
  activeDays: 32,
  activeConversations: 7,
  directFriendCount: 3,
  heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
  typeCounts: [
    { type: 'text', count: 90 },
    { type: 'image', count: 30 },
  ],
  topFriends: [
    { id: 'friend-1', name: '小林', count: 50, sent: 20, received: 30 },
  ],
  keywords: [{ word: '实验', count: 12 }],
}

const nativeFile = {
  format: 'chat-yearbook-native-v1',
  account_id: 'native-account-a',
  account_label: '我的微信',
  generated_at: '2026-12-08T00:00:00.000Z',
  reports: [report],
}

const nativeV2File = {
  ...nativeFile,
  format: 'chat-yearbook-native-v2',
  data_quality: {
    self_identity_resolved: true,
    failed_message_dbs: [],
  },
  reports: [{
    ...report,
    senderResolutionCounts: {
      resolved: 118,
      unmapped_sender_id: 2,
    },
  }],
}

const nativeHighlightsFile = {
  ...nativeV2File,
  reports: [{
    ...nativeV2File.reports[0],
    peakDay: { date: '2025-03-08', count: 42 },
    longestStreak: 12,
    sentCharacters: 1234,
    receivedCharacters: 5678,
    groupMessages: 20,
    topGroups: [
      { id: 'group-1', name: '项目群', count: 18, sent: 6, received: 12 },
    ],
    friendMessages: 100,
    friendSentMessages: 40,
    friendReceivedMessages: 58,
    friendUnknownDirectionMessages: 2,
    friendActiveDays: 20,
    groupSentMessages: 6,
    groupReceivedMessages: 12,
    groupUnknownDirectionMessages: 2,
    groupActiveDays: 10,
    groupActiveCount: 2,
    groupActiveSpeakers: 8,
    monthlyTopFriends: [
      { month: 1, id: 'friend-1', name: '小林', count: 50 },
      { month: 2, id: 'friend-1', name: '小林', count: 38 },
    ],
  }],
}

describe('native report import', () => {
  it('accepts report-only JSON without raw chat messages', () => {
    const parsed = parseNativeReport('native.json', JSON.stringify(nativeFile))

    expect(parsed).toMatchObject({
      accountId: 'native-account-a',
      accountLabel: '我的微信',
      reports: [{ year: 2025, totalMessages: 120 }],
    })
  })

  it('uses a native report directly instead of recounting messages', () => {
    const dataset = buildDataset([
      { name: 'native.json', content: JSON.stringify(nativeFile) },
    ])

    expect(dataset.messages).toHaveLength(0)
    expect(getOverview(dataset)).toMatchObject({
      messageCount: 120,
      conversationCount: 7,
      accounts: [{ id: 'native-account-a', label: '我的微信', years: [2025] }],
    })
    expect(analyzeYear(dataset, 'native-account-a', 2025)).toEqual(report)
  })

  it('preserves v2 sender quality diagnostics', () => {
    const parsed = parseNativeReport('native-v2.json', JSON.stringify(nativeV2File))

    expect(parsed).toMatchObject({
      dataQuality: {
        selfIdentityResolved: true,
        failedMessageDbs: [],
      },
      reports: [{
        senderResolutionCounts: {
          resolved: 118,
          unmapped_sender_id: 2,
        },
      }],
    })
  })

  it('surfaces failed message databases as import warnings', () => {
    const dataset = buildDataset([{
      name: 'native-v2.json',
      content: JSON.stringify({
        ...nativeV2File,
        data_quality: {
          self_identity_resolved: true,
          failed_message_dbs: [{
            db: 'message/message_9.db',
            message: 'HMAC check failed',
          }],
        },
      }),
    }])

    expect(dataset.warnings).toContainEqual({
      file: 'native-v2.json',
      message: '消息库 message/message_9.db 读取失败：HMAC check failed',
    })
  })

  it('preserves yearly story highlights', () => {
    const parsed = parseNativeReport(
      'native-highlights.json',
      JSON.stringify(nativeHighlightsFile),
    )

    expect(parsed.reports[0]).toMatchObject({
      peakDay: { date: '2025-03-08', count: 42 },
      longestStreak: 12,
      sentCharacters: 1234,
      receivedCharacters: 5678,
      groupMessages: 20,
      topGroups: [
        { id: 'group-1', name: '项目群', count: 18, sent: 6, received: 12 },
      ],
      friendMessages: 100,
      friendActiveDays: 20,
      groupActiveDays: 10,
      groupActiveCount: 2,
      groupActiveSpeakers: 8,
      monthlyTopFriends: [
        { month: 1, id: 'friend-1', name: '小林', count: 50 },
        { month: 2, id: 'friend-1', name: '小林', count: 38 },
      ],
    })
  })

  it('rejects a malformed native report', () => {
    expect(() =>
      parseNativeReport('bad.json', JSON.stringify({
        format: 'chat-yearbook-native-v1',
        account_id: 'native-account-a',
        reports: [{ year: 2025 }],
      })),
    ).toThrow('reports[0]')
  })
})
