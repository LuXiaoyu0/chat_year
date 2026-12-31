import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from 'react'
import type { DatasetOverview, YearReport } from './report'
import {
  buildReportStory,
  formatDataQualityNote,
  formatHour,
  formatNumber,
  formatPeakDay,
  getHeatmapPeak,
  typeLabel,
} from './presentation'
import { createWorkerClient, type WorkerClient } from './worker-client'
import { buildPosterModel, downloadPoster } from './poster'
import { decodeReportFromUrl, encodeReportForUrl } from './share'
import { ReportDeck } from './ReportDeck'
import { trackAnalyticsEvent } from './analytics'

type Stage = 'idle' | 'parsing' | 'ready' | 'analyzing' | 'report'

const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

const ShieldIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3 20 6v5c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10V6l8-3Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
)

const UploadIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
    <path d="M5 14v5h14v-5" />
  </svg>
)

const FolderIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 7.5h6l2-2h10v13H3z" />
    <path d="M3 9.5h18" />
  </svg>
)

const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12h14m-5-5 5 5-5 5" />
  </svg>
)

const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 4v11m0 0 4-4m-4 4-4-4" />
    <path d="M5 20h14" />
  </svg>
)

const NumberValue = ({ value }: { value: number }) => (
  <span>{formatNumber(value)}</span>
)

type FileImporterProps = {
  busy: boolean
  onFiles: (files: File[]) => void
}

const FileImporter = ({ busy, onFiles }: FileImporterProps) => {
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const input = folderInput.current
    if (!input) return
    const directoryInput = input as HTMLInputElement & {
      webkitdirectory: boolean
      directory: boolean
    }
    directoryInput.webkitdirectory = true
    directoryInput.directory = true
  }, [])

  const select = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length > 0) onFiles(files)
  }

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) onFiles(files)
  }

  return (
    <div
      className={`import-card${dragging ? ' is-dragging' : ''}`}
      onDragEnter={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false)
      }}
      onDrop={drop}
    >
      <div className="import-card__topline">
        <span>LOCAL ONLY / 本地处理</span>
        <span className="status-dot">安全</span>
      </div>

      <div className="import-card__icon"><UploadIcon /></div>
      <h2>{busy ? '正在整理你的这一年…' : '把统计报告放在这里'}</h2>
      <p>
        选择本地读取器生成的 native-report.json。
        报告文件只在当前浏览器里处理，不会上传。
      </p>

      <input
        ref={fileInput}
        className="visually-hidden"
        type="file"
        accept=".json,application/json"
        multiple
        onChange={select}
      />
      <input
        ref={folderInput}
        className="visually-hidden"
        type="file"
        accept=".json,application/json"
        multiple
        onChange={select}
      />

      <div className="import-actions">
        <button
          className="button button--light"
          type="button"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
        >
          <UploadIcon />
          选择统计报告
        </button>
        <button
          className="button button--ghost-light"
          type="button"
          disabled={busy}
          onClick={() => folderInput.current?.click()}
        >
          <FolderIcon />
          兼容导入文件夹
        </button>
      </div>

      <div className="import-or">
        <span>或把文件拖进来</span>
      </div>
    </div>
  )
}

type WarningsProps = {
  warnings: DatasetOverview['warnings']
}

const Warnings = ({ warnings }: WarningsProps) => {
  if (warnings.length === 0) return null
  return (
    <details className="warnings">
      <summary>{warnings.length} 个文件未导入，点击查看</summary>
      <ul>
        {warnings.slice(0, 20).map((warning) => (
          <li key={`${warning.file}-${warning.message}`}>
            <strong>{warning.file}</strong>
            <span>{warning.message}</span>
          </li>
        ))}
      </ul>
      {warnings.length > 20 && <p>还有 {warnings.length - 20} 个文件未展示。</p>}
    </details>
  )
}

type MetricProps = {
  eyebrow: string
  value: ReactNode
  note: string
  accent?: boolean
}

const Metric = ({ eyebrow, value, note, accent = false }: MetricProps) => (
  <article className={`metric${accent ? ' metric--accent' : ''}`}>
    <span>{eyebrow}</span>
    <strong>{value}</strong>
    <p>{note}</p>
  </article>
)

const Heatmap = ({ data }: { data: number[][] }) => {
  const maximum = Math.max(1, ...data.flat())
  return (
    <section className="panel heatmap-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">CHAT RHYTHM</span>
          <h2>你什么时候最想说话</h2>
        </div>
        <p>颜色越深，消息越多</p>
      </div>

      <div className="heatmap-scroll">
        <div className="heatmap">
          <div className="heatmap__hours" aria-hidden="true">
            {[0, 6, 12, 18, 23].map((hour) => (
              <span key={hour} style={{ gridColumn: hour + 1 }}>
                {hour}:00
              </span>
            ))}
          </div>
          {data.map((row, weekday) => (
            <div className="heatmap__row" key={weekdays[weekday]}>
              <span className="heatmap__day">{weekdays[weekday]}</span>
              <div className="heatmap__cells">
                {row.map((count, hour) => (
                  <span
                    className="heatmap__cell"
                    key={hour}
                    title={`${weekdays[weekday]} ${formatHour(hour)} · ${formatNumber(count)} 条`}
                    style={{
                      '--intensity': count === 0 ? 0.035 : 0.14 + (count / maximum) * 0.86,
                    } as CSSProperties}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

const TypeDistribution = ({ report }: { report: YearReport }) => {
  const total = Math.max(1, report.totalMessages)
  return (
    <section className="panel type-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">MESSAGE MIX</span>
          <h2>都聊了些什么</h2>
        </div>
      </div>
      <div className="type-list">
        {report.typeCounts.slice(0, 7).map((item, index) => {
          const percent = Math.round((item.count / total) * 100)
          return (
            <div className="type-row" key={item.type}>
              <div className="type-row__label">
                <span>
                  <i style={{ '--bar-color': `var(--chart-${index + 1})` } as CSSProperties} />
                  {typeLabel(item.type)}
                </span>
                <strong>{percent}%</strong>
              </div>
              <div className="type-row__track">
                <span
                  style={{
                    width: `${Math.max(2, percent)}%`,
                    '--bar-color': `var(--chart-${index + 1})`,
                  } as CSSProperties}
                />
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

const FriendRanking = ({ report }: { report: YearReport }) => {
  const maximum = Math.max(1, report.topFriends[0]?.count ?? 0)
  return (
    <section className="panel friend-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">TOP FRIENDS</span>
          <h2>联系最多的人</h2>
        </div>
        <p>仅统计好友私聊</p>
      </div>

      {report.topFriends.length === 0 ? (
        <div className="empty-inline">这一年没有可统计的好友私聊。</div>
      ) : (
        <ol className="friend-list">
          {report.topFriends.map((friend, index) => (
            <li key={friend.id}>
              <span className="friend-rank">{String(index + 1).padStart(2, '0')}</span>
              <span className="friend-avatar">{friend.name.slice(0, 1)}</span>
              <div className="friend-info">
                <div>
                  <strong>{friend.name}</strong>
                  <span>{formatNumber(friend.count)} 条</span>
                </div>
                <div className="friend-track">
                  <span style={{ width: `${Math.max(4, (friend.count / maximum) * 100)}%` }} />
                </div>
              </div>
              <span className="friend-split">
                {formatNumber(friend.sent)} 发 / {formatNumber(friend.received)} 收
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

const KeywordCloud = ({ report }: { report: YearReport }) => {
  const maximum = Math.max(1, report.keywords[0]?.count ?? 0)
  return (
    <section className="panel keyword-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">YEARLY WORDS</span>
          <h2>好友年度关键词</h2>
        </div>
      </div>
      {report.keywords.length === 0 ? (
        <div className="empty-inline">文字消息太少，暂时没有提取出关键词。</div>
      ) : (
        <div className="keyword-cloud">
          {report.keywords.map((item, index) => (
            <span
              key={item.word}
              className={index < 3 ? 'is-hot' : ''}
              style={{
                '--word-scale': 0.92 + (item.count / maximum) * 0.62,
              } as CSSProperties}
            >
              {item.word}
              <small>{item.count}</small>
            </span>
          ))}
        </div>
      )}
    </section>
  )
}

const ReportView = ({
  report,
  story,
  error,
  posterBusy,
  onDownloadPoster,
  onShare,
  onReconfigure,
  onReset,
  shareNotice,
}: {
  report: YearReport
  story: string
  error: string | null
  posterBusy: boolean
  onDownloadPoster: () => void
  onShare: () => void
  onReconfigure: () => void
  onReset: () => void
  shareNotice: string | null
}) => {
  const peak = getHeatmapPeak(report.heatmap)
  const qualityNote = formatDataQualityNote(report)
  const peakText = peak.count > 0
    ? `${weekdays[peak.weekday]} ${formatHour(peak.hour)}`
    : '暂无'

  return (
    <main className="report-shell">
      <div className="report-actions">
        <div className="report-actions__links">
          <button className="text-button" type="button" onClick={onReconfigure}>
            ← 更换账号 / 年份
          </button>
          <button className="text-button" type="button" onClick={onReset}>
            重新导入
          </button>
          <button className="text-button" type="button" onClick={onShare}>
            复制分享链接
          </button>
        </div>
        <button
          className="button button--poster"
          type="button"
          disabled={posterBusy}
          onClick={onDownloadPoster}
        >
          <DownloadIcon />
          {posterBusy ? '正在生成…' : '下载分享海报'}
        </button>
      </div>

      {error && <div className="error-banner" role="alert">{error}</div>}
      {qualityNote && <div className="quality-banner" role="status">{qualityNote}</div>}
      {shareNotice && <div className="share-notice" role="status">{shareNotice}</div>}

      <section className="report-hero">
        <div className="report-hero__year">{report.year}</div>
        <div className="report-hero__copy">
          <span className="eyebrow eyebrow--light">YOUR CHAT YEARBOOK</span>
          <h1>这一年的聊天，<br />被收进了这一页。</h1>
          <p>{story}</p>
        </div>
        <div className="report-hero__total">
          <span>好友消息</span>
          <strong><NumberValue value={report.totalMessages} /></strong>
          <small>条</small>
        </div>
        <div className="report-hero__orbit" aria-hidden="true">
          <span>发送 {formatNumber(report.sentMessages)}</span>
          <span>接收 {formatNumber(report.receivedMessages)}</span>
        </div>
      </section>

      <section className="metrics-grid" aria-label="年度关键数字">
        <Metric
          eyebrow="SENT"
          value={<NumberValue value={report.sentMessages} />}
          note={`占好友消息 ${Math.round((report.sentMessages / Math.max(1, report.totalMessages)) * 100)}%`}
          accent
        />
        <Metric
          eyebrow="RECEIVED"
          value={<NumberValue value={report.receivedMessages} />}
          note="好友发来的消息"
        />
        <Metric
          eyebrow="ACTIVE DAYS"
          value={<NumberValue value={report.activeDays} />}
          note="和好友有聊天的日子"
        />
        <Metric
          eyebrow="FRIENDS"
          value={<NumberValue value={report.directFriendCount} />}
          note={`共 ${formatNumber(report.activeConversations)} 个活跃好友私聊`}
        />
        <Metric
          eyebrow="PEAK TIME"
          value={peakText}
          note={`${formatNumber(peak.count)} 条好友消息的年度高峰`}
        />
      </section>

      <YearHighlights report={report} />

      <div className="report-grid">
        <Heatmap data={report.heatmap} />
        <TypeDistribution report={report} />
        <FriendRanking report={report} />
        <KeywordCloud report={report} />
      </div>

      <section className="report-footer-card">
        <div>
          <span className="eyebrow">THAT WAS THE YEAR</span>
          <h2>聊天会沉底，但这一年不会。</h2>
        </div>
        <p>
          本页所有统计都在你的浏览器内完成。关闭或刷新页面后，导入的数据和报告都会被清空。
        </p>
      </section>
    </main>
  )
}

const YearHighlights = ({ report }: { report: YearReport }) => {
  const hasHighlights = report.peakDay !== undefined
    || report.longestStreak !== undefined
    || report.sentCharacters !== undefined
    || report.receivedCharacters !== undefined
    || (report.monthlyTopFriends?.length ?? 0) > 0
  if (!hasHighlights) return null

  const monthly = report.monthlyTopFriends ?? []
  return (
    <section className="panel highlights-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">YEAR IN DETAIL</span>
          <h2>这一年的几个小坐标</h2>
        </div>
        <p>从好友私聊的日期和文字里留下的痕迹</p>
      </div>

      <div className="highlight-stats">
        <div>
          <span>最热闹的一天</span>
          <strong>{formatPeakDay(report.peakDay)}</strong>
        </div>
        <div>
          <span>最长连续聊天</span>
          <strong>{formatNumber(report.longestStreak ?? 0)} 天</strong>
        </div>
        <div>
          <span>我发出的文字</span>
          <strong>{formatNumber(report.sentCharacters ?? 0)} 字</strong>
        </div>
        <div>
          <span>收到的文字</span>
          <strong>{formatNumber(report.receivedCharacters ?? 0)} 字</strong>
        </div>
        <div>
          <span>好友消息</span>
          <strong>{formatNumber(report.totalMessages)} 条</strong>
        </div>
      </div>

      {monthly.length > 0 && (
        <div className="monthly-friends">
          <div className="monthly-friends__heading">
            <span className="eyebrow">MONTHLY COMPANIONS</span>
            <span>每个月聊得最多的人</span>
          </div>
          <div className="monthly-friends__grid">
            {Array.from({ length: 12 }, (_, index) => {
              const month = index + 1
              const winner = monthly.find((item) => item.month === month)
              return (
                <div className={`month-card${winner ? '' : ' month-card--empty'}`} key={month}>
                  <span>{month}月</span>
                  <strong>{winner?.name ?? '—'}</strong>
                  {winner && <small>{formatNumber(winner.count)} 条</small>}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

const App = ({
  initialSharedReport = null,
}: {
  initialSharedReport?: string | null
}) => {
  const [client] = useState<WorkerClient>(() =>
    createWorkerClient(
      new Worker(new URL('./report.worker.ts', import.meta.url), { type: 'module' }),
    ),
  )
  const [stage, setStage] = useState<Stage>('idle')
  const [overview, setOverview] = useState<DatasetOverview | null>(null)
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [selectedYear, setSelectedYear] = useState<number | null>(null)
  const [report, setReport] = useState<YearReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [posterBusy, setPosterBusy] = useState(false)
  const [shareNotice, setShareNotice] = useState<string | null>(null)

  useEffect(() => () => client.dispose(), [client])

  useEffect(() => {
    const encoded = initialSharedReport
      ?? new URLSearchParams(window.location.hash.replace(/^#/, '')).get('report')
    if (!encoded) return
    try {
      const shared = decodeReportFromUrl(encoded)
      setReport(shared)
      setStage('report')
      setShareNotice(null)
      trackAnalyticsEvent('shared_report_view')
    } catch {
      setError('分享链接无效或已损坏。')
    }
  }, [initialSharedReport])

  const account = overview?.accounts.find((item) => item.id === selectedAccountId)

  const clearShareHash = () => {
    if (window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
  }

  const importFiles = async (files: File[]) => {
    const jsonFiles = files.filter((file) => file.name.toLowerCase().endsWith('.json'))
    if (jsonFiles.length === 0) {
      setError('没有找到 JSON 文件。请先运行本地读取器，再导入它生成的 native-report.json。')
      return
    }

    setStage('parsing')
    setError(null)
    setShareNotice(null)
    clearShareHash()
    setOverview(null)
    setReport(null)

    try {
      const result = await client.parseFiles(jsonFiles)
      setOverview(result)
      if (result.accounts.length === 0) {
        const firstWarning = result.warnings[0]
        setError(
          firstWarning
            ? `没有读到可分析的消息：${firstWarning.file}：${firstWarning.message}`
            : '没有读到可分析的报告，请确认导入的是 native-report.json。',
        )
        setStage('idle')
        return
      }

      const firstAccount = result.accounts[0]
      setSelectedAccountId(firstAccount.id)
      setSelectedYear(firstAccount.years[0] ?? null)
      setStage('ready')
      trackAnalyticsEvent('report_import_success')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '文件处理失败，请重试。')
      setStage('idle')
    }
  }

  const generateReport = async () => {
    if (!selectedAccountId || selectedYear === null) return
    setStage('analyzing')
    setError(null)
    try {
      const result = await client.requestReport(selectedAccountId, selectedYear)
      setReport(result)
      setStage('report')
      trackAnalyticsEvent('report_generated')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '报告生成失败，请重试。')
      setStage('ready')
    }
  }

  const shareReport = async () => {
    if (!report) return
    const link = `${window.location.origin}${window.location.pathname}${window.location.search}#report=${encodeReportForUrl(report)}`
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('当前浏览器不支持自动复制')
      }
      await navigator.clipboard.writeText(link)
      setError(null)
      setShareNotice('分享链接已复制。链接会包含报告里的昵称和关键词，请确认已经匿名化。')
      trackAnalyticsEvent('share_report')
      window.setTimeout(() => setShareNotice(null), 4500)
    } catch {
      setError('分享链接复制失败，请检查浏览器剪贴板权限。')
    }
  }

  const changeAccount = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextId = event.target.value
    const nextAccount = overview?.accounts.find((item) => item.id === nextId)
    setSelectedAccountId(nextId)
    setSelectedYear(nextAccount?.years[0] ?? null)
    setReport(null)
    setStage('ready')
  }

  const reset = () => {
    setStage('idle')
    setOverview(null)
    setSelectedAccountId('')
    setSelectedYear(null)
    setReport(null)
    setError(null)
    setPosterBusy(false)
    setShareNotice(null)
    clearShareHash()
  }

  if (stage === 'report' && report) {
    return (
      <ReportDeck
        report={report}
        accountLabel={account?.label ?? '微信账号'}
        story={buildReportStory(report)}
        error={error}
        qualityNote={formatDataQualityNote(report)}
        posterBusy={posterBusy}
        onDownloadPoster={async () => {
          setError(null)
          setPosterBusy(true)
          try {
            await downloadPoster(
              buildPosterModel(report, account?.label ?? '微信账号'),
            )
            trackAnalyticsEvent('download_poster')
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : '海报生成失败，请重试。')
          } finally {
            setPosterBusy(false)
          }
        }}
        onShare={shareReport}
        onReconfigure={() => {
          if (!overview) {
            reset()
            return
          }
          setError(null)
          setShareNotice(null)
          clearShareHash()
          setReport(null)
          setStage('ready')
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
        onReset={reset}
        shareNotice={shareNotice}
      />
    )
  }

  return (
    <div className="site-frame">
      <Header onReset={reset} compact={stage !== 'idle'} />

      {stage === 'idle' || stage === 'parsing' ? (
        <main>
          <section className="hero">
            <div className="hero-copy">
              <span className="eyebrow">PRIVATE / LOCAL / YOURS</span>
              <h1>把这一年的聊天，<br /><em>翻成一页故事。</em></h1>
              <p className="hero-lede">
                本地读取器只读微信 4.x 的本地数据库，生成一份不含正文的统计报告；
                网页再把这份报告变成年度故事。报告不上传、不保存，聊天仍留在你的电脑里。
              </p>
              <div className="hero-trust">
                <ShieldIcon />
                <span><strong>隐私优先</strong> 数据库只在本机读取，访问统计不含聊天内容</span>
              </div>
              <p className="legal-disclaimer">
                <strong>非腾讯官方项目</strong> · 与腾讯公司无关，仅用于处理你本机且有权访问的数据。
              </p>
            </div>

            <div className="hero-visual" aria-hidden="true">
              <div className="paper-note paper-note--one">
                <span>MESSAGE<br />RHYTHM</span>
                <div className="mini-bars">
                  {[32, 54, 26, 78, 61, 89, 45].map((height, index) => (
                    <i key={index} style={{ height: `${height}%` }} />
                  ))}
                </div>
              </div>
              <div className="paper-note paper-note--two">
                <span>YOUR<br />WORDS</span>
                <b>实验</b><b>论文</b><b>好运</b>
              </div>
              <div className="hero-stamp">2025<br /><small>CHAT YEAR</small></div>
            </div>
          </section>

          <section className="import-section">
            <div className="import-intro">
              <span className="eyebrow">START HERE</span>
              <h2>先让本地读取器读懂微信</h2>
              <p>
                微信数据库受加密保护，普通网页无法直接读取。下载 Windows 伴读程序，
                它会只读本机数据库，并生成一份<strong>只含统计结果</strong>的 JSON。
              </p>
              <a
                className="button button--primary reader-download"
                href="./downloads/chat-yearbook-reader.zip"
                download
                onClick={() => trackAnalyticsEvent('download_reader')}
              >
                <DownloadIcon />
                下载 Windows 本地读取器
              </a>
              <p className="reader-meta">
                Windows 微信 4.x · 首次自动准备便携运行时 · 无需安装 Node / Python
              </p>
              <div className="step-list">
                <div><span>01</span><p><strong>下载并运行</strong>解压后双击 start-reader.bat</p></div>
                <div><span>02</span><p><strong>导入报告</strong>选择生成的 native-report.json</p></div>
                <div><span>03</span><p><strong>生成报告</strong>选择账号和年份即可</p></div>
              </div>
            </div>
            <FileImporter busy={stage === 'parsing'} onFiles={importFiles} />
          </section>

          {error && <div className="error-banner" role="alert">{error}</div>}

          <section className="privacy-section">
            <div>
              <ShieldIcon />
              <span className="eyebrow">YOUR DATA STAYS YOURS</span>
            </div>
            <h2>微信数据库不出电脑，<br />网页没有上传接口。</h2>
            <p>
              本地读取器只读取本机微信数据库，临时解密文件在运行结束后删除；
              网页只接收统计结果，并在浏览器内存中生成报告。关闭页面后不会留下副本。
              若启用访问统计，网站使用百度统计记录页面访问和按钮事件，不发送报告内容、昵称或关键词；
              分享链接 # 后的数据会在统计脚本加载前移除。百度统计可能使用 Cookie 记录来源与设备信息。
              默认报告含好友昵称和关键词，分享前可使用读取器的 --anonymize 选项隐藏好友信息。
            </p>
          </section>
        </main>
      ) : (
        <main className="setup-shell">
          <section className="setup-heading">
            <span className="eyebrow">REPORT READY</span>
            <h1>统计报告已经准备好了。</h1>
            <p>选择账号和年份，把本机生成的统计结果变成年度故事。</p>
          </section>

          {error && <div className="error-banner" role="alert">{error}</div>}

          <section className="setup-grid">
            <div className="dataset-card">
              <div className="dataset-card__badge">LOCAL</div>
              <span>成功读取</span>
              <strong><NumberValue value={overview?.messageCount ?? 0} /></strong>
              <p>条消息 · {formatNumber(overview?.conversationCount ?? 0)} 个会话</p>
              <div className="dataset-meta">
                <span>{overview?.parsedFiles ?? 0} 个 JSON</span>
                <span>{overview?.accounts.length ?? 0} 个账号</span>
              </div>
            </div>

            <div className="control-card">
              <div className="control-card__heading">
                <span className="eyebrow">REPORT SETTINGS</span>
                <h2>生成哪一年的总结？</h2>
              </div>

              <label>
                <span>微信账号</span>
                <select value={selectedAccountId} onChange={changeAccount}>
                  {overview?.accounts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label} · {formatNumber(item.messageCount)} 条消息
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span>年份</span>
                <select
                  value={selectedYear ?? ''}
                  onChange={(event) => {
                    setSelectedYear(Number(event.target.value))
                    setReport(null)
                  }}
                >
                  {account?.years.map((year) => (
                    <option key={year} value={year}>{year} 年</option>
                  ))}
                </select>
              </label>

              <button
                className="button button--primary button--wide"
                type="button"
                disabled={stage === 'analyzing' || selectedYear === null}
                onClick={generateReport}
              >
                {stage === 'analyzing' ? '正在计算…' : '生成年度报告'}
                {stage !== 'analyzing' && <ArrowIcon />}
              </button>

              <p className="control-hint">
                报告只包含统计结果，不会在页面中展示原始聊天内容。
              </p>
            </div>
          </section>

          <Warnings warnings={overview?.warnings ?? []} />

          <button className="text-button setup-reset" type="button" onClick={reset}>
            换成另一批文件
          </button>
        </main>
      )}

      <SiteFooter />
    </div>
  )
}

const Header = ({ onReset, compact }: { onReset: () => void; compact: boolean }) => (
  <header className={`site-header${compact ? ' site-header--compact' : ''}`}>
    <button className="brand" type="button" onClick={onReset} aria-label="回到首页">
      <span>年</span>
      <div>
        <strong>聊天年度报告</strong>
        <small>CHAT YEARBOOK</small>
      </div>
    </button>
    <div className="header-note">
      <ShieldIcon />
      <span>聊天本地处理 · 不上传</span>
    </div>
  </header>
)

const SiteFooter = () => (
  <footer className="site-footer">
    <span>CHAT YEARBOOK / 2026</span>
    <span>非腾讯官方项目 · 本地读取 · 可选访问统计</span>
    <span>你的聊天，只属于你</span>
  </footer>
)

export default App
