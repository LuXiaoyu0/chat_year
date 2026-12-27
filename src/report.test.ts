import { describe, expect, it } from 'vitest'
import {
  analyzeYear,
  buildDataset,
  getOverview,
  parseWeFlowFile,
} from './report'

const message = (
  id: string,
  timestamp: number,
  direction: number,
  text: string,
  category = 'text',
) => ({
  id,
  sent_at_unix_ms: timestamp,
  direction,
  sender_name: direction === 2 ? '我' : '小林',
  category,
  kind: 'text',
  text,
  display_text: text,
})

const conversationFile = (
  accountId: string,
  conversationId: string,
  displayName: string,
  messages: unknown[],
) => JSON.stringify({
  account_id: accountId,
  conversation: {
    id: conversationId,
    display_name: displayName,
    kind: 1,
  },
  messages,
  version: '2',
})

const at = (year: number, month: number, day: number, hour: number) =>
  new Date(year, month - 1, day, hour, 30).getTime()

describe('parseWeFlowFile', () => {
  it('normalizes the real WeFlow conversation and message fields', () => {
    const parsed = parseWeFlowFile(
      '小林.json',
      conversationFile('wxid_me', 'wxid_friend', '小林', [
        message('m1', at(2025, 1, 6, 9), 2, '早上好'),
      ]),
    )

    expect(parsed.accountId).toBe('wxid_me')
    expect(parsed.messages[0]).toMatchObject({
      conversationId: 'wxid_friend',
      conversationName: '小林',
      conversationType: 'direct',
      timestamp: at(2025, 1, 6, 9),
      direction: 2,
      text: '早上好',
    })
  })

  it('classifies group, official and system conversations by conversation id', () => {
    const parsed = parseWeFlowFile(
      'mixed.json',
      JSON.stringify({
        account_id: 'wxid_me',
        conversation: { id: '123@chatroom', display_name: '项目群' },
        messages: [
          { id: 'g1', sent_at_unix_ms: at(2025, 3, 1, 10), direction: 1 },
          { id: 'o1', sent_at_unix_ms: at(2025, 3, 1, 11), direction: 1 },
          { id: 's1', sent_at_unix_ms: at(2025, 3, 1, 12), direction: 1 },
        ],
      }),
    )

    expect(parsed.messages[0].conversationType).toBe('group')
    expect(
      parseWeFlowFile(
        'official.json',
        JSON.stringify({
          account_id: 'wxid_me',
          conversation: { id: 'gh_123', display_name: '公众号' },
          messages: [{ id: '1', sent_at_unix_ms: at(2025, 1, 1, 1), direction: 1 }],
        }),
      ).messages[0].conversationType,
    ).toBe('official')
    expect(
      parseWeFlowFile(
        'system.json',
        JSON.stringify({
          account_id: 'wxid_me',
          conversation: { id: 'filehelper', display_name: '文件传输助手' },
          messages: [{ id: '1', sent_at_unix_ms: at(2025, 1, 1, 1), direction: 1 }],
        }),
      ).messages[0].conversationType,
    ).toBe('system')
  })

  it('accepts timestamps in seconds and unknown directions safely', () => {
    const parsed = parseWeFlowFile(
      'seconds.json',
      conversationFile('wxid_me', 'wxid_friend', '小林', [
        {
          id: 'm1',
          sent_at_unix_ms: 1735689600,
          direction: 9,
          display_text: '旧格式时间',
        },
      ]),
    )

    expect(parsed.messages[0].timestamp).toBe(1735689600000)
    expect(parsed.messages[0].direction).toBe(0)
  })
})

describe('buildDataset', () => {
  it('continues after bad files and reports their names', () => {
    const dataset = buildDataset([
      { name: 'bad.json', content: '{oops' },
      {
        name: 'good.json',
        content: conversationFile('wxid_me', 'wxid_friend', '小林', [
          message('m1', at(2025, 1, 6, 9), 2, '你好'),
        ]),
      },
    ])

    expect(dataset.messages).toHaveLength(1)
    expect(dataset.warnings[0]).toMatchObject({ file: 'bad.json' })
    expect(dataset.parsedFiles).toBe(1)
    expect(dataset.totalFiles).toBe(2)
  })

  it('deduplicates the same message across repeated exports', () => {
    const content = conversationFile('wxid_me', 'wxid_friend', '小林', [
      message('m1', at(2025, 1, 6, 9), 2, '你好'),
    ])
    const dataset = buildDataset([
      { name: 'a.json', content },
      { name: 'b.json', content },
    ])

    expect(dataset.messages).toHaveLength(1)
  })

  it('builds an account overview with available years', () => {
    const dataset = buildDataset([
      {
        name: 'a.json',
        content: conversationFile('wxid_me', 'wxid_friend', '小林', [
          message('m1', at(2024, 1, 1, 9), 2, '旧年'),
          message('m2', at(2025, 1, 1, 9), 2, '新年'),
        ]),
      },
    ])

    expect(getOverview(dataset)).toMatchObject({
      messageCount: 2,
      conversationCount: 1,
      accounts: [{ id: 'wxid_me', messageCount: 2, years: [2025, 2024] }],
    })
  })
})

describe('analyzeYear', () => {
  const dataset = buildDataset([
    {
      name: 'direct.json',
      content: conversationFile('wxid_me', 'wxid_friend', '小林', [
        message('d1', at(2025, 1, 6, 9), 2, '论文论文实验'),
        message('d2', at(2025, 1, 6, 10), 1, '实验成功了'),
        message('d3', at(2025, 1, 7, 23), 2, '[图片] https://example.com/a'),
        message('d4', at(2024, 1, 7, 23), 2, '去年消息'),
      ]),
    },
    {
      name: 'group.json',
      content: conversationFile('wxid_me', '123@chatroom', '项目群', [
        message('g1', at(2025, 1, 8, 12), 1, '群聊专属关键词'),
      ]),
    },
    {
      name: 'official.json',
      content: conversationFile('wxid_me', 'gh_1', '公众号', [
        message('o1', at(2025, 1, 8, 13), 1, '公众号专属关键词'),
      ]),
    },
  ])

  const report = analyzeYear(dataset, 'wxid_me', 2025)

  it('calculates the selected year, directions and activity totals', () => {
    expect(report).toMatchObject({
      year: 2025,
      totalMessages: 3,
      sentMessages: 2,
      receivedMessages: 1,
      unknownDirectionMessages: 0,
      activeDays: 2,
      activeConversations: 1,
      directFriendCount: 1,
      friendMessages: 3,
      groupMessages: 1,
      groupSentMessages: 0,
      groupReceivedMessages: 1,
      groupUnknownDirectionMessages: 0,
    })
  })

  it('builds a Monday-first weekday and hour heatmap from friend chats only', () => {
    expect(report.heatmap[0][9]).toBe(1)
    expect(report.heatmap[0][10]).toBe(1)
    expect(report.heatmap[1][23]).toBe(1)
    expect(report.heatmap[2][12]).toBe(0)
  })

  it('ranks direct friends but excludes group and official chats', () => {
    expect(report.topFriends).toEqual([
      { id: 'wxid_friend', name: '小林', count: 3, sent: 2, received: 1 },
    ])
  })

  it('keeps group activity separate and ignores official account messages', () => {
    expect(report).toMatchObject({
      groupActiveDays: 1,
      groupActiveCount: 1,
      groupActiveSpeakers: 1,
      topGroups: [{
        id: '123@chatroom',
        name: '项目群',
        count: 1,
        sent: 0,
        received: 1,
      }],
    })
  })

  it('counts friend message categories without turning placeholders into keywords', () => {
    expect(report.typeCounts.find((item) => item.type === 'text')?.count).toBe(3)
    expect(report.keywords.map((item) => item.word)).not.toContain('图片')
    expect(report.keywords.map((item) => item.word)).not.toContain('example')
    expect(report.keywords.map((item) => item.word)).not.toContain('群聊')
    expect(report.keywords.map((item) => item.word)).not.toContain('专属')
    expect(report.keywords.map((item) => item.word)).not.toContain('公众号')
  })
})
