import { describe, expect, it } from 'vitest'
import {
  classifySender,
  safeErrorMessage,
  stripGroupPrefix,
} from './sender-identity.mjs'
import { keywordTokens } from './keyword-filter.mjs'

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
})
