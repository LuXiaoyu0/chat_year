import type { DatasetOverview, YearReport } from './report'

export type WorkerCommand =
  | { type: 'parse'; files: File[] }
  | { type: 'analyze'; accountId: string; year: number }

export type WorkerRequest = WorkerCommand & { requestId: number }

export type WorkerResponse =
  | { type: 'parsed'; requestId: number; overview: DatasetOverview }
  | { type: 'report'; requestId: number; report: YearReport }
  | { type: 'error'; requestId: number; message: string }

export type WorkerLike = {
  postMessage(message: WorkerRequest): void
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerResponse>) => void,
  ): void
  removeEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerResponse>) => void,
  ): void
}

type Pending = {
  resolve: (value: DatasetOverview | YearReport) => void
  reject: (reason: Error) => void
}

export type WorkerClient = {
  parseFiles(files: File[]): Promise<DatasetOverview>
  requestReport(accountId: string, year: number): Promise<YearReport>
  dispose(): void
}

export const createWorkerClient = (worker: WorkerLike): WorkerClient => {
  let nextRequestId = 0
  const pending = new Map<number, Pending>()

  const onMessage = (event: MessageEvent<WorkerResponse>) => {
    const response = event.data
    const request = pending.get(response.requestId)
    if (!request) return
    pending.delete(response.requestId)

    if (response.type === 'error') {
      request.reject(new Error(response.message))
    } else if (response.type === 'parsed') {
      request.resolve(response.overview)
    } else {
      request.resolve(response.report)
    }
  }

  worker.addEventListener('message', onMessage)

  const send = <T>(request: WorkerCommand): Promise<T> => {
    const requestId = ++nextRequestId
    return new Promise<T>((resolve, reject) => {
      pending.set(requestId, {
        resolve: resolve as Pending['resolve'],
        reject,
      })
      worker.postMessage({ ...request, requestId } as WorkerRequest)
    })
  }

  return {
    parseFiles: (files) => send<DatasetOverview>({ type: 'parse', files }),
    requestReport: (accountId, year) =>
      send<YearReport>({ type: 'analyze', accountId, year }),
    dispose: () => {
      worker.removeEventListener('message', onMessage)
      pending.clear()
    },
  }
}

