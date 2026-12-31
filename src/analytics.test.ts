import { describe, expect, it, vi } from 'vitest'
import {
  BAIDU_TONGJI_SCRIPT_BASE,
  initAnalytics,
  trackAnalyticsEvent,
} from './analytics'

const makeDocument = (existing = false) => {
  const script = {
    async: false,
    defer: false,
    src: '',
    dataset: {} as Record<string, string>,
  } as unknown as HTMLScriptElement
  const appendChild = vi.fn()
  const querySelector = vi.fn(() => existing ? script : null)
  const documentRef = {
    querySelector,
    createElement: vi.fn(() => script),
    head: { appendChild },
  } as unknown as Document
  return { documentRef, script, appendChild, querySelector }
}

describe('analytics', () => {
  it('does not load a third-party script without a valid website id', () => {
    const { documentRef, querySelector } = makeDocument()

    expect(initAnalytics('', { documentRef })).toBe(false)
    expect(initAnalytics('not a valid id', { documentRef })).toBe(false)
    expect(querySelector).not.toHaveBeenCalled()
  })

  it('loads Baidu Tongji with the configured site id', () => {
    const websiteId = 'abcdef1234567890abcdef1234567890'
    const { documentRef, script, appendChild } = makeDocument()
    const windowRef = {} as Window

    expect(initAnalytics(websiteId, { documentRef, windowRef })).toBe(true)
    expect(script.src).toBe(`${BAIDU_TONGJI_SCRIPT_BASE}${websiteId}`)
    expect(script.async).toBe(true)
    expect(script.dataset).toMatchObject({
      analytics: 'chat-yearbook',
    })
    expect((windowRef as Window & { _hmt?: unknown[] })._hmt).toEqual([])
    expect(appendChild).toHaveBeenCalledWith(script)
  })

  it('does not inject the analytics script more than once', () => {
    const websiteId = 'abcdef1234567890abcdef1234567890'
    const { documentRef, appendChild } = makeDocument(true)

    expect(initAnalytics(websiteId, { documentRef, windowRef: {} as Window })).toBe(true)
    expect(appendChild).not.toHaveBeenCalled()
  })

  it('queues only category and event name without report data', () => {
    const windowRef = { _hmt: [] } as unknown as Window

    trackAnalyticsEvent('download_reader', windowRef)
    expect((windowRef as Window & { _hmt: unknown[] })._hmt).toEqual([
      ['_trackEvent', 'chat-yearbook', 'download_reader'],
    ])
    expect(() => trackAnalyticsEvent('download_reader', {} as Window)).not.toThrow()
  })
})
