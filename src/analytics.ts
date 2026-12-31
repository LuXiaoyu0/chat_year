export const UMAMI_SCRIPT_URL = 'https://cloud.umami.is/script.js'

const UMAMI_WEBSITE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type UmamiTracker = {
  track: (eventName: string) => void
}

type AnalyticsWindow = Window & {
  umami?: UmamiTracker
}

type AnalyticsOptions = {
  documentRef?: Document
  windowRef?: Window
}

export const initAnalytics = (
  websiteId: string | undefined,
  options: AnalyticsOptions = {},
): boolean => {
  const id = websiteId?.trim() ?? ''
  if (!UMAMI_WEBSITE_ID_PATTERN.test(id)) return false

  const documentRef = options.documentRef ?? document
  if (documentRef.querySelector('script[data-analytics="chat-yearbook"]')) {
    return true
  }

  const script = documentRef.createElement('script')
  script.src = UMAMI_SCRIPT_URL
  script.async = true
  script.defer = true
  script.dataset.websiteId = id
  script.dataset.doNotTrack = 'true'
  script.dataset.excludeHash = 'true'
  script.dataset.excludeSearch = 'true'
  script.dataset.analytics = 'chat-yearbook'
  documentRef.head.appendChild(script)
  return true
}

export const trackAnalyticsEvent = (
  eventName: string,
  windowRef: Window = window,
): void => {
  try {
    const tracker = (windowRef as AnalyticsWindow).umami
    tracker?.track(eventName)
  } catch {
    // 统计服务不可用时不能影响报告生成和导出。
  }
}
