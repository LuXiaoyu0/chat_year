import { describe, expect, it } from 'vitest'
import type { DatasetOverview, YearReport } from './report'
import {
  createWorkerClient,
  type WorkerLike,
  type WorkerRequest,
  type WorkerResponse,
} from './worker-client'

class FakeWorker implements WorkerLike {
  requests: WorkerRequest[] = []
  private listeners = new Set<(event: MessageEvent<WorkerResponse>) => void>()
  mode: 'success' | 'error' = 'success'

  postMessage(message: WorkerRequest) {
    this.requests.push(message)
    queueMicrotask(() => {
      if (this.mode === 'error') {
        this.emit({
          type: 'error',
          requestId: message.requestId,
          message: '测试失败',
        })
        return
      }

      if (message.type === 'parse') {
        this.emit({
          type: 'parsed',
          requestId: message.requestId,
          overview: overview,
        })
      } else {
        this.emit({
          type: 'report',
          requestId: message.requestId,
          report,
        })
      }
    })
  }

  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerResponse>) => void,
  ) {
    if (type === 'message') this.listeners.add(listener)
  }

  removeEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerResponse>) => void,
  ) {
    if (type === 'message') this.listeners.delete(listener)
  }

  private emit(data: WorkerResponse) {
    const event = { data } as MessageEvent<WorkerResponse>
    this.listeners.forEach((listener) => listener(event))
  }
}

const overview: DatasetOverview = {
  accounts: [{ id: 'wxid_me', label: '微信账号 1', years: [2025], messageCount: 3 }],
  warnings: [],
  parsedFiles: 1,
  totalFiles: 1,
  messageCount: 3,
  conversationCount: 1,
}

const report: YearReport = {
  year: 2025,
  totalMessages: 3,
  sentMessages: 2,
  receivedMessages: 1,
  unknownDirectionMessages: 0,
  activeDays: 1,
  activeConversations: 1,
  directFriendCount: 1,
  heatmap: Array.from({ length: 7 }, () => Array<number>(24).fill(0)),
  typeCounts: [{ type: 'text', count: 3 }],
  topFriends: [{ id: 'wxid_friend', name: '小林', count: 3, sent: 2, received: 1 }],
  keywords: [{ word: '实验', count: 2 }],
}

describe('worker client', () => {
  it('parses files and resolves the account overview', async () => {
    const worker = new FakeWorker()
    const client = createWorkerClient(worker)
    const files = [{ name: 'a.json' }] as File[]

    await expect(client.parseFiles(files)).resolves.toEqual(overview)
    expect(worker.requests[0]).toMatchObject({ type: 'parse', files })
  })

  it('requests a report for a selected account and year', async () => {
    const worker = new FakeWorker()
    const client = createWorkerClient(worker)

    await expect(client.requestReport('wxid_me', 2025)).resolves.toEqual(report)
    expect(worker.requests[0]).toMatchObject({
      type: 'analyze',
      accountId: 'wxid_me',
      year: 2025,
    })
  })

  it('rejects the matching request when the worker returns an error', async () => {
    const worker = new FakeWorker()
    worker.mode = 'error'
    const client = createWorkerClient(worker)

    await expect(client.requestReport('wxid_me', 2025)).rejects.toThrow('测试失败')
  })
})
