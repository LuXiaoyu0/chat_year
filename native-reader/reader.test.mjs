import { describe, expect, it } from 'vitest'
import {
  classifySender,
  safeErrorMessage,
  stripGroupPrefix,
} from './sender-identity.mjs'
import { contactExcludedTerms, keywordTokens } from './keyword-filter.mjs'
import { performance } from 'node:perf_hooks'

const names = new Map([
  [2, 'wxid_friend'],
  [7, 'wxid_self'],
])

describe('classifySender', () => {
  it('maps a stable self username to sent even when the rowid differs', () => {
    expect(classifySender({
      senderId: 7,
      senderMap: names,
      selfId: 99,
      selfUsername: 'wxid_self',
      conversationUsername: 'wxid_friend',
      conversationType: 'direct',
    })).toEqual({
      senderUsername: 'wxid_self',
      senderStatus: 'resolved',
      direction: 'sent',
    })
  })

  it('marks an unmapped real_sender_id as unknown instead of received', () => {
    expect(classifySender({
      senderId: 42,
      senderMap: names,
      selfId: 7,
      selfUsername: 'wxid_self',
      conversationUsername: 'wxid_friend',
      conversationType: 'direct',
    })).toEqual({
      senderUsername: '',
      senderStatus: 'unmapped_sender_id',
      direction: 'unknown',
    })
  })

  it('does not silently accept a third party in a private chat', () => {
    expect(classifySender({
      senderId: 2,
      senderMap: new Map([[2, 'wxid_other']]),
      selfId: 7,
      selfUsername: 'wxid_self',
      conversationUsername: 'wxid_friend',
      conversationType: 'direct',
    })).toEqual({
      senderUsername: 'wxid_other',
      senderStatus: 'unexpected_private_sender',
      direction: 'unknown',
    })
  })

  it('does not guess direction when the local account identity is missing', () => {
    expect(classifySender({
      senderId: 2,
      senderMap: names,
      selfId: null,
      selfUsername: '',
      conversationUsername: 'wxid_friend',
      conversationType: 'direct',
    })).toEqual({
      senderUsername: 'wxid_friend',
      senderStatus: 'self_unknown',
      direction: 'unknown',
    })
  })

  it('treats a resolved group member as received', () => {
    expect(classifySender({
      senderId: 2,
      senderMap: names,
      selfId: 7,
      selfUsername: 'wxid_self',
      conversationUsername: '123@chatroom',
      conversationType: 'group',
    })).toEqual({
      senderUsername: 'wxid_friend',
      senderStatus: 'resolved',
      direction: 'received',
    })
  })

  it('strips a group prefix only when it matches the resolved sender', () => {
    expect(stripGroupPrefix('wxid_friend:\n收到', 'wxid_friend')).toBe('收到')
    expect(stripGroupPrefix('wxid_other:\n收到', 'wxid_friend')).toBe('wxid_other:\n收到')
    expect(stripGroupPrefix('普通文本', 'wxid_friend')).toBe('普通文本')
  })

  it('removes local filesystem paths from report diagnostics', () => {
    expect(safeErrorMessage(new Error(
      'open D:\\Users\\zhouy\\Documents\\xwechat_files\\message_0.db failed',
    ))).toBe('open <本地路径> failed')
  })
})

describe('keywordTokens', () => {
  it('drops measure words and empty conversational filler', () => {
    const words = keywordTokens('一份一个这样的实验，可以继续；论文一份。不是没有。')

    expect(words).toContain('实验')
    expect(words).toContain('论文')
    expect(words).not.toContain('一份')
    expect(words).not.toContain('一个')
    expect(words).not.toContain('这样')
    expect(words).not.toContain('可以')
    expect(words).not.toContain('不是')
    expect(words).not.toContain('没有')
  })

  it('drops low-value form and administrative words without hiding real topics', () => {
    const words = keywordTokens('福利 实验')

    expect(words).toEqual(['实验'])
  })

  it('ignores an entire annual-report keyword extraction for a form template', () => {
    const words = keywordTokens(
      '填写请假 姓名 时间 品晶 王思 若楠 白雨 甜甜 福利',
    )

    expect(words).toEqual([])
  })

  it('keeps real topics in a normal sentence that mentions two administrative words', () => {
    const words = keywordTokens('姓名只是代号，时间会证明实验有价值')

    expect(words).toContain('实验')
  })

  it('ignores a roster made only of short Chinese names', () => {
    const words = keywordTokens('品晶 王思 若楠 白雨 甜甜')

    expect(words).toEqual([])
  })

  it('removes excluded contact names while keeping the surrounding topic', () => {
    const excludedTerms = contactExcludedTerms(new Map([
      ['wxid_friend', { display: '王思若楠' }],
    ]))
    const words = keywordTokens('王思若楠做了实验', {
      excludedTerms,
    })

    expect(words).toContain('实验')
    expect(words).not.toContain('王思')
    expect(words).not.toContain('若楠')
    expect(words).not.toContain('王思若楠')
  })

  it('reuses a large contact exclusion set without rebuilding it for every message', () => {
    const excludedTerms = contactExcludedTerms(new Map(
      Array.from({ length: 12_000 }, (_, index) => {
        const suffix = Array.from({ length: 3 }, (_, position) =>
          String.fromCharCode(97 + Math.floor(index / (26 ** position)) % 26),
        ).join('')
        return [`wxid_${index}`, { display: `contact${suffix}` }]
      }),
    ))
    expect(excludedTerms.size).toBe(12_000)

    const startedAt = performance.now()
    for (let index = 0; index < 1_000; index += 1) {
      expect(keywordTokens('论文实验数据', { excludedTerms })).toEqual([
        '论文',
        '实验',
        '数据',
      ])
    }
    const elapsed = performance.now() - startedAt

    expect(elapsed).toBeLessThan(500)
  })
})
