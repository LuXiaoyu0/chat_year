export const BAIDU_TONGJI_SCRIPT_BASE = 'https://hm.baidu.com/hm.js?'

const BAIDU_TONGJI_ID_PATTERN = /^[a-z0-9]{10,64}$/i

type BaiduAnalyticsWindow = Window & {
  _hmt?: unknown[]
  doNotTrack?: string | null
}

type AnalyticsOptions = {
  documentRef?: Document
  windowRef?: Window
}

const isDoNotTrackEnabled = (windowRef: BaiduAnalyticsWindow): boolean => {
  const navigatorRef = windowRef.navigator as Navigator & { doNotTrack?: string | null }
  const value = navigatorRef?.doNotTrack ?? windowRef.doNotTrack
  return value === '1' || value === 'yes'
}

export const initAnalytics = (
  websiteId: string | undefined,
  options: AnalyticsOptions = {},
): boolean => {
  const id = websiteId?.trim() ?? ''
  if (!BAIDU_TONGJI_ID_PATTERN.test(id)) return false

  const documentRef = options.documentRef ?? document
  const windowRef = (options.windowRef ?? window) as BaiduAnalyticsWindow
  if (isDoNotTrackEnabled(windowRef)) return false

  if (!Array.isArray(windowRef._hmt)) windowRef._hmt = []
  if (documentRef.querySelector('script[data-analytics="chat-yearbook"]')) {
    return true
  }

  const script = documentRef.createElement('script')
  script.src = `${BAIDU_TONGJI_SCRIPT_BASE}${encodeURIComponent(id)}`
  script.async = true
  script.dataset.analytics = 'chat-yearbook'
  documentRef.head.appendChild(script)
  return true
}

export const trackAnalyticsEvent = (
  eventName: string,
  windowRef: Window = window,
): void => {
  try {
    const tracker = windowRef as BaiduAnalyticsWindow
    if (!Array.isArray(tracker._hmt)) return
    tracker._hmt.push(['_trackEvent', 'chat-yearbook', eventName])
  } catch {
    // 统计服务不可用时不能影响报告生成和导出。
  }
}
