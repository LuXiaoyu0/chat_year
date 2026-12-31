import { parseNativeReport, type YearReport } from './report'

export const consumeSharedReportParam = (
  hash: string,
  replaceState: (cleanUrl: string) => void,
  cleanUrl: string,
): string | null => {
  const encoded = new URLSearchParams(hash.replace(/^#/, '')).get('report')
  if (!encoded) return null
  replaceState(cleanUrl)
  return encoded
}

const toBase64Url = (value: string): string => {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

const fromBase64Url = (value: string): string => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export const encodeReportForUrl = (report: YearReport): string =>
  toBase64Url(JSON.stringify(report))

export const decodeReportFromUrl = (value: string): YearReport => {
  let raw: unknown
  try {
    raw = JSON.parse(fromBase64Url(value))
  } catch {
    throw new Error('分享链接不是有效的报告数据')
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('分享链接里的报告格式无效')
  }

  const parsed = parseNativeReport('分享链接', JSON.stringify({
    format: 'chat-yearbook-native-v3',
    account_id: 'shared-report',
    account_label: '分享报告',
    generated_at: '',
    reports: [raw],
  }))

  const report = parsed.reports[0]
  if (!report) throw new Error('分享链接里没有年度报告')
  return report
}
