import { describe, expect, it, vi } from 'vitest'
import type { YearReport } from './report'
import {
  consumeSharedReportParam,
  decodeReportFromUrl,
  encodeReportForUrl,
} from './share'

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
  typeCounts: [{ type: 'text', count: 120 }],
  topFriends: [{ id: 'friend-1', name: '小林', count: 50, sent: 20, received: 30 }],
  keywords: [{ word: '实验', count: 12 }],
  peakDay: { date: '2025-03-08', count: 42 },
  longestStreak: 12,
  sentCharacters: 1234,
  receivedCharacters: 5678,
  groupMessages: 20,
  monthlyTopFriends: [{ month: 1, id: 'friend-1', name: '小林', count: 50 }],
}

describe('share report links', () => {
  it('round-trips a report through the URL fragment', () => {
    const encoded = encodeReportForUrl(report)
    const decoded = decodeReportFromUrl(encoded)

    expect(decoded).toMatchObject({
      year: 2025,
      totalMessages: 120,
      peakDay: { date: '2025-03-08', count: 42 },
      monthlyTopFriends: [{ month: 1, name: '小林' }],
    })
  })

  it('rejects malformed share payloads', () => {
    expect(() => decodeReportFromUrl('not-valid-base64')).toThrow()
  })

  it('takes report data out of the visible URL before analytics can load', () => {
    const replaceState = vi.fn()

    expect(
      consumeSharedReportParam(
        '#report=encoded-report%2Fvalue',
        replaceState,
        '/chat_year/?from=github',
      ),
    ).toBe('encoded-report/value')
    expect(replaceState).toHaveBeenCalledWith('/chat_year/?from=github')
  })

  it('leaves ordinary fragments alone', () => {
    const replaceState = vi.fn()

    expect(
      consumeSharedReportParam('#section', replaceState, '/chat_year/'),
    ).toBeNull()
    expect(replaceState).not.toHaveBeenCalled()
  })
})
