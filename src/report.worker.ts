import {
  analyzeYear,
  buildDataset,
  getOverview,
  type Dataset,
  type TextFile,
} from './report'
import type { WorkerRequest, WorkerResponse } from './worker-client'

let dataset: Dataset | null = null

const post = (response: WorkerResponse) => {
  self.postMessage(response)
}

const readFiles = async (files: File[]): Promise<TextFile[]> =>
  Promise.all(
    files.map(async (file) => {
      try {
        return { name: file.name, content: await file.text() }
      } catch {
        return { name: file.name, content: '' }
      }
    }),
  )

self.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data

  try {
    if (request.type === 'parse') {
      dataset = buildDataset(await readFiles(request.files))
      post({
        type: 'parsed',
        requestId: request.requestId,
        overview: getOverview(dataset),
      })
      return
    }

    if (!dataset) throw new Error('请先导入聊天文件')
    const report = analyzeYear(dataset, request.accountId, request.year)
    if (report.totalMessages === 0) {
      throw new Error('该账号和年份没有可分析的消息')
    }
    post({ type: 'report', requestId: request.requestId, report })
  } catch (error) {
    post({
      type: 'error',
      requestId: request.requestId,
      message: error instanceof Error ? error.message : '处理失败，请重试',
    })
  }
})
