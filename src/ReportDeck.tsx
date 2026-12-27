import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import type { YearReport } from './report'
import {
  formatHour,
  formatNumber,
  formatPeakDay,
  getHeatmapPeak,
  typeLabel,
} from './presentation'

type Props = {
  report: YearReport
  accountLabel: string
  story: string
  error: string | null
  qualityNote: string | null
  shareNotice: string | null
  posterBusy: boolean
  onDownloadPoster: () => void
  onShare: () => void
  onReconfigure: () => void
  onReset: () => void
}

type SlideKind =
  | 'cover'
  | 'overview'
  | 'rhythm'
  | 'milestones'
  | 'words'
  | 'friends'
  | 'groups'
  | 'monthly'
  | 'mix'
  | 'closing'

type SlideDefinition = {
  kind: SlideKind
  label: string
}

const SLIDES: SlideDefinition[] = [
  { kind: 'cover', label: '年度封面' },
  { kind: 'overview', label: '全年总览' },
  { kind: 'rhythm', label: '聊天节奏' },
  { kind: 'milestones', label: '高光时刻' },
  { kind: 'words', label: '文字与关键词' },
  { kind: 'friends', label: '年度好友' },
  { kind: 'groups', label: '群聊温度' },
  { kind: 'monthly', label: '十二个月' },
  { kind: 'mix', label: '消息构成' },
  { kind: 'closing', label: '年度收尾' },
]

const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const MIX_COLORS = ['#ff5b4d', '#ffd84d', '#55e6ff', '#9a7bff', '#ff72c6', '#58f0b1']
const pad2 = (value: number) => String(value).padStart(2, '0')

const ArrowIcon = ({ left = false }: { left?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={left ? 'is-left' : ''}>
    <path d="M5 12h14m-5-5 5 5-5 5" />
  </svg>
)

const SlideHeader = ({
  index,
  kicker,
  title,
  children,
}: {
  index: number
  kicker: string
  title: string
  children?: ReactNode
}) => (
  <header className="story-slide-heading">
    <span className="story-slide-kicker">
      {pad2(index)} / {pad2(SLIDES.length)} · {kicker}
    </span>
    <h2>{title}</h2>
    {children}
  </header>
)

const CoverSlide = ({
  report,
  accountLabel,
  story,
}: {
  report: YearReport
  accountLabel: string
  story: string
}) => (
  <div className="story-cover">
    <div className="story-cover__topline">
      <span>CHAT YEARBOOK</span>
      <span>{accountLabel}</span>
    </div>
    <div className="story-cover__year">{report.year}</div>
    <div className="story-cover__body">
      <div>
        <span className="story-slide-kicker story-slide-kicker--light">A YEAR IN CONVERSATIONS</span>
        <h1>把这一年的聊天，<br /><em>翻成一页故事。</em></h1>
        <p>{story}</p>
      </div>
      <div className="story-cover__total">
        <span>全年消息</span>
        <strong>{formatNumber(report.totalMessages)}</strong>
        <small>条消息</small>
      </div>
    </div>
    <div className="story-cover__orbit">
      <span>发送 {formatNumber(report.sentMessages)}</span>
      <span>接收 {formatNumber(report.receivedMessages)}</span>
    </div>
    <div className="story-cover__stamp">YEAR<br />BOOK</div>
  </div>
)

const OverviewSlide = ({ report }: { report: YearReport }) => (
  <div className="story-slide__inner">
    <SlideHeader index={2} kicker="OVERVIEW" title="这一年，你在微信里留下了多少痕迹？" />
    <div className="story-overview-grid">
      <StoryStat label="发出消息" value={formatNumber(report.sentMessages)} note="我按下发送的那些时刻" accent />
      <StoryStat label="收到消息" value={formatNumber(report.receivedMessages)} note="别人发来的回应" />
      <StoryStat label="活跃天数" value={formatNumber(report.activeDays)} note="有聊天记录的日子" />
      <StoryStat label="单聊好友" value={formatNumber(report.directFriendCount)} note={`共 ${formatNumber(report.activeConversations)} 个活跃会话`} />
    </div>
    <div className="story-callout">
      <span>CHAT RHYTHM</span>
      <strong>每一句发送，都是某个时刻的你。</strong>
    </div>
  </div>
)

const RhythmSlide = ({
  report,
  index,
}: {
  report: YearReport
  index: number
}) => {
  const peak = getHeatmapPeak(report.heatmap)
  const maximum = Math.max(1, ...report.heatmap.flat())
  return (
    <div className="story-slide__inner story-slide__inner--dark">
      <SlideHeader index={index} kicker="RHYTHM" title="你的聊天，什么时候最热闹？" />
      <div className="story-rhythm-layout">
        <div className="story-heatmap-wrap">
          <div className="story-heatmap__hours" aria-hidden="true">
            {[0, 6, 12, 18, 23].map((hour) => (
              <span key={hour} style={{ gridColumn: hour + 1 }}>{pad2(hour)}:00</span>
            ))}
          </div>
          <div className="story-heatmap">
            {report.heatmap.map((row, weekday) => (
              <div className="story-heatmap__row" key={weekdays[weekday]}>
                <span>{weekdays[weekday]}</span>
                <div>
                  {row.map((count, hour) => (
                    <i
                      key={hour}
                      title={`${weekdays[weekday]} ${formatHour(hour)} · ${formatNumber(count)} 条`}
                      style={{
                        '--heat': count === 0 ? 0.08 : 0.18 + (count / maximum) * 0.82,
                      } as CSSProperties}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <aside className="story-rhythm-note">
          <span>年度高峰</span>
          <strong>{peak.count > 0 ? `${weekdays[peak.weekday]} ${formatHour(peak.hour)}` : '暂无'}</strong>
          <p>{formatNumber(peak.count)} 条消息在这里相遇。</p>
          <div className="story-rhythm-line" />
          <small>颜色越亮，说明那个时刻的你越想说话。</small>
        </aside>
      </div>
    </div>
  )
}

const MilestonesSlide = ({
  report,
  index,
}: {
  report: YearReport
  index: number
}) => (
  <div className="story-slide__inner story-slide__inner--warm">
    <SlideHeader index={index} kicker="MILESTONES" title="这一年，最难忘的是哪几天？" />
    <div className="story-milestone-grid">
      <StoryStat label="最热闹的一天" value={formatPeakDay(report.peakDay)} note="消息密度最高的一天" accent />
      <StoryStat label="最长连续聊天" value={`${formatNumber(report.longestStreak ?? 0)} 天`} note="几乎每天都有消息" />
      <StoryStat label="活跃天数" value={`${formatNumber(report.activeDays)} 天`} note="一年里亮起过的聊天窗口" />
      <StoryStat label="群聊消息" value={`${formatNumber(report.groupMessages ?? 0)} 条`} note="群里的热闹也被记下" />
    </div>
    <p className="story-slide-note">日子会被翻过去，聊天会把它留下来。</p>
  </div>
)

const WordsSlide = ({
  report,
  index,
}: {
  report: YearReport
  index: number
}) => {
  const maximum = Math.max(1, report.keywords[0]?.count ?? 0)
  return (
    <div className="story-slide__inner story-slide__inner--paper">
      <SlideHeader index={index} kicker="WORDS" title="说过的话，原来有这么多。" />
      <div className="story-word-stats">
        <StoryStat label="我发出的文字" value={`${formatNumber(report.sentCharacters ?? 0)} 字`} note="不含空格和占位符" accent />
        <StoryStat label="收到的文字" value={`${formatNumber(report.receivedCharacters ?? 0)} 字`} note="从对话框另一端传来" />
      </div>
      <div className="story-keyword-cloud">
        {report.keywords.length > 0 ? report.keywords.slice(0, 12).map((item, keywordIndex) => (
          <span
            key={item.word}
            className={keywordIndex < 3 ? 'is-hot' : ''}
            style={{ '--word-scale': 0.86 + (item.count / maximum) * 0.62 } as CSSProperties}
          >
            {item.word}<small>{item.count}</small>
          </span>
        )) : <p className="story-empty">这一年还没有提取到关键词。</p>}
      </div>
    </div>
  )
}

const FriendsSlide = ({
  report,
  index,
}: {
  report: YearReport
  index: number
}) => {
  const friends = report.topFriends.slice(0, 6)
  const maximum = Math.max(1, friends[0]?.count ?? 0)
  return (
    <div className="story-slide__inner story-slide__inner--warm">
      <SlideHeader index={index} kicker="FRIEND CHATS" title="私聊里，谁最常出现在你的对话框？" />
      <div className="story-friend-hero">
        <span>年度好友</span>
        <strong>{friends[0]?.name ?? '暂无'}</strong>
        <small>{friends[0] ? `${formatNumber(friends[0].count)} 条消息` : '还没有好友私聊'}</small>
      </div>
      <div className="story-friend-meta">
        <span>私聊消息 {formatNumber(report.friendMessages ?? 0)}</span>
        <span>活跃 {formatNumber(report.friendActiveDays ?? 0)} 天</span>
        <span>发出 {formatNumber(report.friendSentMessages ?? 0)}</span>
        <span>收到 {formatNumber(report.friendReceivedMessages ?? 0)}</span>
      </div>
      <div className="story-friend-list">
        {friends.map((friend, friendIndex) => (
          <div className="story-friend-row" key={friend.id}>
            <span className="story-friend-rank">{pad2(friendIndex + 1)}</span>
            <strong>{friend.name}</strong>
            <div className="story-friend-track"><i style={{ width: `${Math.max(4, (friend.count / maximum) * 100)}%` }} /></div>
            <em>{formatNumber(friend.count)} 条</em>
          </div>
        ))}
      </div>
    </div>
  )
}

const GroupsSlide = ({
  report,
  index,
}: {
  report: YearReport
  index: number
}) => {
  const groups = report.topGroups ?? []
  const maximum = Math.max(1, groups[0]?.count ?? 0)
  return (
    <div className="story-slide__inner story-slide__inner--groups">
      <SlideHeader index={index} kicker="GROUP CHATS" title="群聊，是另一片热闹。" />
      <div className="story-group-stats">
        <StoryStat label="群聊消息" value={formatNumber(report.groupMessages ?? 0)} note="所有群聊里的往来" accent />
        <StoryStat label="活跃群聊" value={formatNumber(report.groupActiveCount ?? groups.length)} note="这一年出现过的群" />
        <StoryStat label="群里说过话的人" value={formatNumber(report.groupActiveSpeakers ?? 0)} note="仅统计可确认的群成员" />
        <StoryStat label="群聊活跃天数" value={`${formatNumber(report.groupActiveDays ?? 0)} 天`} note="群里亮起过的日子" />
      </div>
      {groups.length > 0 ? (
        <div className="story-friend-list story-group-list">
          {groups.slice(0, 6).map((group, groupIndex) => (
            <div className="story-friend-row" key={group.id}>
              <span className="story-friend-rank">{pad2(groupIndex + 1)}</span>
              <strong>{group.name}</strong>
              <div className="story-friend-track"><i style={{ width: `${Math.max(4, (group.count / maximum) * 100)}%` }} /></div>
              <em>{formatNumber(group.count)} 条</em>
            </div>
          ))}
        </div>
      ) : (
        <p className="story-group-empty">这一年还没有读到群聊消息。</p>
      )}
      {(report.groupUnknownDirectionMessages ?? 0) > 0 && (
        <p className="story-slide-note">还有 {formatNumber(report.groupUnknownDirectionMessages ?? 0)} 条群消息方向未知，仍计入总量。</p>
      )}
    </div>
  )
}

const MonthlySlide = ({
  report,
  index,
}: {
  report: YearReport
  index: number
}) => {
  const monthly = report.monthlyTopFriends ?? []
  return (
    <div className="story-slide__inner story-slide__inner--paper">
      <SlideHeader index={index} kicker="MONTHLY" title="十二个月，十二个常聊的人。" />
      <div className="story-months-grid">
        {Array.from({ length: 12 }, (_, monthIndex) => {
          const month = monthIndex + 1
          const winner = monthly.find((item) => item.month === month)
          return (
            <div className={`story-month${winner ? '' : ' is-empty'}`} key={month}>
              <span>{pad2(month)} 月</span>
              <strong>{winner?.name ?? '—'}</strong>
              {winner && <small>{formatNumber(winner.count)} 条</small>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const MixSlide = ({
  report,
  index,
}: {
  report: YearReport
  index: number
}) => {
  const types = report.typeCounts.slice(0, 6)
  const visibleTotal = Math.max(1, types.reduce((sum, item) => sum + item.count, 0))
  let cursor = 0
  const segments = types.map((item, index) => {
    const start = cursor
    cursor += (item.count / visibleTotal) * 100
    return `${MIX_COLORS[index % MIX_COLORS.length]} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`
  })
  const donutBackground = segments.length > 0
    ? `conic-gradient(${segments.join(', ')})`
    : 'rgba(247, 244, 255, 0.12)'
  return (
    <div className="story-slide__inner story-slide__inner--dark">
      <SlideHeader index={index} kicker="MESSAGE MIX" title="聊天不只有文字，还有表情、图片和语音。" />
      <div className="story-mix-layout">
        <div className="story-mix-list">
          {types.map((item, typeIndex) => (
            <div className="story-mix-row" key={item.type}>
              <span className="story-mix-name">
                <i style={{ background: MIX_COLORS[typeIndex % MIX_COLORS.length] }} />
                {typeLabel(item.type)}
              </span>
              <strong>{formatNumber(item.count)}</strong>
            </div>
          ))}
        </div>
        <div className="story-mix-chart">
          <div className="story-donut" style={{ background: donutBackground }}>
            <div className="story-donut__core">
              <strong>{formatNumber(report.totalMessages)}</strong>
              <span>条消息</span>
            </div>
          </div>
        </div>
      </div>
      <div className="story-group-note">
        <span>DIRECTION CHECK</span>
        <strong>{report.unknownDirectionMessages > 0
          ? `${formatNumber(report.unknownDirectionMessages)} 条方向未知`
          : '所有消息方向已识别'}</strong>
      </div>
    </div>
  )
}

const ClosingSlide = ({
  report,
  index,
}: {
  report: YearReport
  index: number
}) => (
  <div className="story-slide__inner story-slide__inner--closing">
    <SlideHeader index={index} kicker="THE END" title="这一年，被好好记住了。" />
    <div className="story-closing-grid">
      <div className="story-closing-main">
        <span>年度好友</span>
        <strong>{report.topFriends[0]?.name ?? '暂无'}</strong>
      </div>
      <div className="story-closing-side">
        <div><span>年度关键词</span><strong>{report.keywords[0]?.word ?? '暂无'}</strong></div>
        <div><span>最热闹的一天</span><strong>{formatPeakDay(report.peakDay)}</strong></div>
      </div>
    </div>
    <div className="story-closing-quote">
      <span>聊天会沉底，但这一年不会。</span>
      <small>你的聊天，只属于你。</small>
    </div>
    <div className="story-closing-year">{report.year}</div>
  </div>
)

const StoryStat = ({
  label,
  value,
  note,
  accent = false,
}: {
  label: string
  value: string
  note: string
  accent?: boolean
}) => (
  <div className={`story-stat${accent ? ' story-stat--accent' : ''}`}>
    <span>{label}</span>
    <strong>{value}</strong>
    <p>{note}</p>
  </div>
)

const renderSlide = (
  kind: SlideKind,
  report: YearReport,
  accountLabel: string,
  story: string,
  index: number,
) => {
  if (kind === 'cover') return <CoverSlide report={report} accountLabel={accountLabel} story={story} />
  if (kind === 'overview') return <OverviewSlide report={report} />
  if (kind === 'rhythm') return <RhythmSlide report={report} index={index} />
  if (kind === 'milestones') return <MilestonesSlide report={report} index={index} />
  if (kind === 'words') return <WordsSlide report={report} index={index} />
  if (kind === 'friends') return <FriendsSlide report={report} index={index} />
  if (kind === 'groups') return <GroupsSlide report={report} index={index} />
  if (kind === 'monthly') return <MonthlySlide report={report} index={index} />
  if (kind === 'mix') return <MixSlide report={report} index={index} />
  return <ClosingSlide report={report} index={index} />
}

export const ReportDeck = ({
  report,
  accountLabel,
  story,
  error,
  qualityNote,
  shareNotice,
  posterBusy,
  onDownloadPoster,
  onShare,
  onReconfigure,
  onReset,
}: Props) => {
  const [page, setPage] = useState(0)
  const [direction, setDirection] = useState<'next' | 'prev'>('next')
  const pointerStart = useRef<{ x: number; y: number } | null>(null)

  const goTo = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, nextPage))
    if (clamped === page) return
    setDirection(clamped > page ? 'next' : 'prev')
    setPage(clamped)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault()
        goTo(page + 1)
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault()
        goTo(page - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointerStart.current = { x: event.clientX, y: event.clientY }
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerStart.current
    pointerStart.current = null
    if (!start) return
    const deltaX = event.clientX - start.x
    const deltaY = event.clientY - start.y
    if (Math.abs(deltaX) < 52 || Math.abs(deltaX) < Math.abs(deltaY)) return
    goTo(page + (deltaX < 0 ? 1 : -1))
  }

  const slide = SLIDES[page]
  return (
    <main className={`report-deck report-deck--${slide.kind}`}>
      <header className="story-toolbar">
        <div className="story-toolbar__left">
          <button className="story-ghost" type="button" onClick={onReconfigure}>← 更换 / 返回</button>
          <button className="story-ghost" type="button" onClick={onReset}>重新导入</button>
        </div>
        <div className="story-counter">
          <strong>{pad2(page + 1)}</strong><span>/ {pad2(SLIDES.length)}</span>
        </div>
        <div className="story-toolbar__right">
          <button className="story-action" type="button" onClick={onShare}>复制分享链接</button>
          <button className="story-action story-action--primary" type="button" disabled={posterBusy} onClick={onDownloadPoster}>
            {posterBusy ? '正在生成 10 页…' : '下载 10 页海报'}
          </button>
        </div>
      </header>
      <div className="story-progress" aria-hidden="true">
        <span style={{ width: `${((page + 1) / SLIDES.length) * 100}%` }} />
      </div>

      {(error || shareNotice) && (
        <div className="story-notices">
          {error && <div className="error-banner" role="alert">{error}</div>}
          {shareNotice && <div className="share-notice" role="status">{shareNotice}</div>}
        </div>
      )}

      <div
        className="story-stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { pointerStart.current = null }}
      >
        <article
          key={`${page}-${direction}`}
          className={`story-slide story-slide--${slide.kind} story-slide--${direction}`}
        >
          {renderSlide(slide.kind, report, accountLabel, story, page + 1)}
        </article>
        <button className="story-arrow story-arrow--left" type="button" aria-label="上一页" disabled={page === 0} onClick={() => goTo(page - 1)}>
          <ArrowIcon left />
        </button>
        <button className="story-arrow story-arrow--right" type="button" aria-label="下一页" disabled={page === SLIDES.length - 1} onClick={() => goTo(page + 1)}>
          <ArrowIcon />
        </button>
      </div>

      <footer className="story-footer">
        <div className="story-dots" role="tablist" aria-label="报告页码">
          {SLIDES.map((item, index) => (
            <button
              key={item.kind}
              type="button"
              role="tab"
              aria-selected={index === page}
              aria-label={`第 ${index + 1} 页：${item.label}`}
              className={index === page ? 'is-active' : ''}
              onClick={() => goTo(index)}
            />
          ))}
        </div>
        <div className="story-footer__meta">
          {qualityNote && <span className="story-quality" role="status" title={qualityNote}>{qualityNote}</span>}
          <span className="story-hint">← → 或左右滑动</span>
        </div>
      </footer>
    </main>
  )
}
