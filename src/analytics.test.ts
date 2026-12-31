import { describe, expect, it, vi } from 'vitest'
import {
  initAnalytics,
  trackAnalyticsEvent,
  UMAMI_SCRIPT_URL,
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
    expect(initAnalytics('not-a-website-id', { documentRef })).toBe(false)
    expect(querySelector).not.toHaveBeenCalled()
  })

  it('loads Umami without sending URL hashes, search terms or DNT visitors', () => {
    const websiteId = '12345678-1234-4234-8234-123456789abc'
    const { documentRef, script, appendChild } = makeDocument()

    expect(initAnalytics(websiteId, { documentRef })).toBe(true)
    expect(script.src).toBe(UMAMI_SCRIPT_URL)
    expect(script.async).toBe(true)
    expect(script.defer).toBe(true)
    expect(script.dataset).toMatchObject({
      websiteId,
      doNotTrack: 'true',
      excludeHash: 'true',
      excludeSearch: 'true',
      analytics: 'chat-yearbook',
    })
    expect(appendChild).toHaveBeenCalledWith(script)
  })

  it('does not inject the analytics script more than once', () => {
    const websiteId = '12345678-1234-4234-8234-123456789abc'
    const { documentRef, appendChild } = makeDocument(true)

    expect(initAnalytics(websiteId, { documentRef })).toBe(true)
    expect(appendChild).not.toHaveBeenCalled()
  })

  it('tracks only an event name and stays a no-op when analytics is absent', () => {
    const track = vi.fn()
    const windowRef = { umami: { track } } as unknown as Window

    trackAnalyticsEvent('download_reader', windowRef)
    expect(track).toHaveBeenCalledWith('download_reader')
    expect(() => trackAnalyticsEvent('download_reader', {} as Window)).not.toThrow()
  })
})
