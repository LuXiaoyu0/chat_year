#!/usr/bin/env node
/**
 * Chat Yearbook 本地伴侣
 *
 * 只读微信 4.x 的本地 SQLCipher 数据库，提取并聚合统计结果。
 * 输出默认不包含消息正文；联系人名称只出现在 topFriends 中，可用 --anonymize 隐藏。
 * 运行期间解密结果放在临时目录，结束后删除。
 */
import { execFileSync } from 'node:child_process'
import { createHash, pbkdf2Sync } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zstdDecompressSync } from 'node:zlib'
import { DatabaseSync } from 'node:sqlite'

import { decryptFile, patchWal, readPage1, verifyKey, SQLITE_HDR, SALT_SIZE } from './sqlcipher.js'
import {
  classifySender,
  safeErrorMessage,
  stripGroupPrefix,
} from './sender-identity.mjs'
import { contactExcludedTerms, keywordTokens } from './keyword-filter.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const NATIVE_FORMAT = 'chat-yearbook-native-v2'
const ACCOUNT_DIR_RE = /^wxid_.+_[0-9a-f]+$/i
const MESSAGE_DB_RE = /^message\/message_\d+\.db$/i
const ZSTD_MAGIC = 0xfd2fb528

const TOKEN_RE = /^[0-9a-f]{64}$/i
const KDF_ITERATIONS = 256_000

const typeLabels = {
  1: 'text',
  3: 'image',
  34: 'voice',
  42: 'card',
  43: 'video',
  47: 'emoji',
  48: 'location',
  49: 'app',
  50: 'call',
  10000: 'system',
  10002: 'system',
}

function usage() {
  return `
用法：node native-reader/reader.mjs [选项]

选项：
  --db-dir <dir>       微信 db_storage 目录，或其 xwechat_files 根目录
  --root <dir>         微信数据根目录（可省略，自动从文档/配置文件查找）
  --account <wxid>     指定账号；有多个账号且不指定时选择最近活跃的账号
  --year <yyyy>        只生成指定年份，可重复或用逗号分隔；默认生成所有年份
  --output <file>      输出 JSON 路径，默认 native-report.json
  --label <text>       报告中的账号标签，默认“我的微信”
  --anonymize          隐藏好友排行中的 id 和名称
  --master-key <hex>   微信 4.1.11+ 可选：32 字节主密钥；也可用 WECHAT_MASTER_KEY
  --help               显示帮助

示例：
  node native-reader/reader.mjs --year 2025 --output native-report.json
  node native-reader/reader.mjs --db-dir "D:\\data\\xwechat_files" --account wxid_xxx --year 2025
`
}

function parseArgs(argv) {
  const options = {
    dbDir: '',
    root: '',
    account: '',
    years: [],
    output: 'native-report.json',
    label: '我的微信',
    anonymize: false,
    masterKey: process.env.WECHAT_MASTER_KEY || '',
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = () => {
      const value = argv[++i]
      if (!value || value.startsWith('--')) throw new Error(`${arg} 缺少参数`)
      return value
    }
    if (arg === '--help' || arg === '-h') {
      options.help = true
    } else if (arg === '--db-dir') {
      options.dbDir = next()
    } else if (arg === '--root') {
      options.root = next()
    } else if (arg === '--account') {
      options.account = next()
    } else if (arg === '--output' || arg === '-o') {
      options.output = next()
    } else if (arg === '--label') {
      options.label = next()
    } else if (arg === '--year' || arg === '-y') {
      const values = next().split(',').map((value) => value.trim()).filter(Boolean)
      for (const value of values) {
        const year = Number(value)
        if (!Number.isInteger(year) || year < 1970 || year > 9999) {
          throw new Error(`无效年份：${value}`)
        }
        options.years.push(year)
      }
    } else if (arg === '--anonymize') {
      options.anonymize = true
    } else if (arg === '--master-key') {
      options.masterKey = next()
    } else {
      throw new Error(`未知参数：${arg}`)
    }
  }

  if (options.masterKey && !TOKEN_RE.test(options.masterKey.trim())) {
    throw new Error('主密钥必须是 64 位十六进制字符串')
  }
  return options
}

function log(message) {
  process.stderr.write(`[chat-yearbook] ${message}\n`)
}

function isPlaintextDb(file) {
  try {
    const head = readPage1(file)
    return head.length >= 16 && head.subarray(0, 16).equals(SQLITE_HDR)
  } catch {
    return false
  }
}

function walkDbs(dbDir) {
  const result = []
  const walk = (directory, prefix) => {
    let entries = []
    try {
      entries = readdirSync(directory, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        walk(join(directory, entry.name), rel)
      } else if (entry.name.endsWith('.db')) {
        try {
          if (statSync(join(directory, entry.name)).size >= 4096) result.push(rel)
        } catch {}
      }
    }
  }
  walk(dbDir, '')
  return result.sort()
}

function sourcePath(dbDir, rel) {
  return join(dbDir, ...rel.split('/'))
}

function accountCandidates(root) {
  try {
    return readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && ACCOUNT_DIR_RE.test(entry.name))
      .map((entry) => entry.name)
  } catch {
    return []
  }
}

function accountFromDir(root, dirName) {
  const accountDir = join(root, dirName)
  const dbDir = join(accountDir, 'db_storage')
  if (!existsSync(dbDir)) return null
  return {
    accountId: dirName.replace(/_[0-9a-f]+$/i, ''),
    accountDir,
    dbDir,
  }
}

function activityScore(account) {
  const probes = [
    join(account.dbDir, 'session', 'session.db'),
    ...(() => {
      try {
        return readdirSync(join(account.dbDir, 'message'))
          .filter((name) => name.endsWith('.db'))
          .map((name) => join(account.dbDir, 'message', name))
      } catch {
        return []
      }
    })(),
  ]
  return probes.reduce((score, file) => {
    try {
      return Math.max(score, statSync(file).mtimeMs)
    } catch {
      return score
    }
  }, 0)
}

function pickAccount(root, requested) {
  const dirs = accountCandidates(root)
  const accounts = dirs.map((dir) => accountFromDir(root, dir)).filter(Boolean)
  if (accounts.length === 0) return null

  if (requested) {
    const wanted = requested.toLowerCase()
    const hit = accounts.find((account) =>
      account.accountId.toLowerCase() === wanted
      || basename(account.accountDir).toLowerCase() === wanted
      || basename(account.accountDir).toLowerCase().startsWith(`${wanted}_`),
    )
    if (!hit) {
      throw new Error(`找不到账号 ${requested}；可用账号目录：${dirs.join(', ')}`)
    }
    return hit
  }

  return accounts.sort((a, b) => activityScore(b) - activityScore(a))[0]
}

function rootFromPath(input) {
  const path = resolve(input)
  if (basename(path).toLowerCase() === 'db_storage') {
    return { root: dirname(dirname(path)), accountDir: dirname(path) }
  }
  const nested = join(path, 'xwechat_files')
  return { root: existsSync(nested) ? nested : path }
}

function configRoots() {
  const roots = []
  const configDir = process.env.APPDATA
    ? join(process.env.APPDATA, 'Tencent', 'xwechat', 'config')
    : ''
  if (!configDir || !existsSync(configDir)) return roots

  try {
    for (const name of readdirSync(configDir)) {
      if (!name.endsWith('.ini')) continue
      const raw = readFileSync(join(configDir, name), 'utf8').replace(/\0/g, '').trim()
      if (!raw) continue
      const path = resolve(raw)
      if (existsSync(path)) roots.push(path)
      if (existsSync(join(path, 'xwechat_files'))) roots.push(join(path, 'xwechat_files'))
    }
  } catch {}
  return roots
}

function findRoot(options) {
  if (options.root) {
    const found = rootFromPath(options.root)
    if (!existsSync(found.root)) throw new Error(`数据根目录不存在：${found.root}`)
    return found.root
  }

  if (options.dbDir) {
    const found = rootFromPath(options.dbDir)
    if (options.dbDir && basename(resolve(options.dbDir)).toLowerCase() === 'db_storage') {
      return found.accountDir
    }
    if (!existsSync(found.root)) throw new Error(`数据目录不存在：${found.root}`)
    return found.root
  }

  const home = homedir()
  const candidates = [
    join(home, 'Documents', 'xwechat_files'),
    join(home, 'Documents', 'WeChat Files'),
    ...configRoots(),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate) && accountCandidates(candidate).length > 0) return candidate
  }
  throw new Error(
    '找不到微信数据目录。请先在微信中打开并登录，或使用 --db-dir 指定 db_storage/xwechat_files 目录',
  )
}

function resolveAccount(options) {
  if (options.dbDir && basename(resolve(options.dbDir)).toLowerCase() === 'db_storage') {
    const dbDir = resolve(options.dbDir)
    const accountDir = dirname(dbDir)
    return {
      accountId: basename(accountDir).replace(/_[0-9a-f]+$/i, ''),
      accountDir,
      dbDir,
    }
  }

  const root = findRoot(options)
  const account = pickAccount(root, options.account)
  if (!account) {
    throw new Error(`数据目录 ${root} 下没有找到微信 4.x 账号目录（wxid_*_<hex>）`)
  }
  return account
}

function readJsonOutput(raw) {
  const lines = String(raw).trim().split(/\r?\n/)
  const last = lines.at(-1)
  if (!last) throw new Error('取密钥脚本没有输出')
  try {
    return JSON.parse(last)
  } catch {
    throw new Error('取密钥脚本输出无法解析')
  }
}

function findPython() {
  if (process.env.PYTHON) return process.env.PYTHON
  const candidates = process.platform === 'win32'
    ? ['python', 'py']
    : ['python3', 'python']
  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['--version'], { windowsHide: true, stdio: 'ignore' })
      return candidate
    } catch {}
  }
  throw new Error('找不到 Python。请安装 Python 3，或设置 PYTHON 环境变量')
}

function deriveKeysFromMaster(account, masterHex) {
  const master = Buffer.from(masterHex.trim(), 'hex')
  const keys = {}
  for (const rel of walkDbs(account.dbDir)) {
    const src = sourcePath(account.dbDir, rel)
    if (isPlaintextDb(src)) continue
    const page1 = readPage1(src)
    const salt = page1.subarray(0, SALT_SIZE)
    const encKey = pbkdf2Sync(master, salt, KDF_ITERATIONS, 32, 'sha512')
    if (verifyKey(encKey, page1)) {
      keys[rel] = { enc_key: encKey.toString('hex'), salt: salt.toString('hex') }
    }
  }
  return keys
}


function getKeys(account, options) {
  if (options.masterKey) {
    const keys = deriveKeysFromMaster(account, options.masterKey)
    if (Object.keys(keys).length === 0) throw new Error('主密钥无法解开这个账号的数据库')
    log(`使用主密钥派生到 ${Object.keys(keys).length} 个数据库密钥`)
    return keys
  }

  const python = findPython()
  let raw
  try {
    raw = execFileSync(python, [join(HERE, 'wxkey.py'), '--db-dir', account.dbDir], {
      encoding: 'utf8',
      timeout: 180_000,
      windowsHide: true,
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
    })
  } catch (error) {
    throw new Error(`取密钥失败：${error.message}`)
  }

  const output = readJsonOutput(raw)
  if (!output.ok) {
    throw new Error(output.message || output.code || '没能从微信进程取到数据库密钥')
  }
  if (!output.keys || Object.keys(output.keys).length === 0) {
    throw new Error('取密钥成功但没有任何数据库密钥，请确认微信当前登录账号和数据目录一致')
  }
  log(`从微信进程取得 ${Object.keys(output.keys).length} 个数据库密钥`)
  return output.keys
}

function decryptToTemp(account, keys, rel, tempDir) {
  const src = sourcePath(account.dbDir, rel)
  if (!existsSync(src)) throw new Error(`找不到数据库：${rel}`)
  if (isPlaintextDb(src)) return src

  const keyInfo = keys[rel]
  if (!keyInfo?.enc_key) throw new Error(`没有 ${rel} 的密钥`)
  const encKey = Buffer.from(keyInfo.enc_key, 'hex')
  const page1 = readPage1(src)
  if (!verifyKey(encKey, page1)) throw new Error(`${rel} 的密钥校验失败，请重新登录微信后重试`)

  const output = join(tempDir, rel.split('/').join('_'))
  decryptFile(src, output, encKey)
  const wal = `${src}-wal`
  if (existsSync(wal) && statSync(wal).size > 32) {
    const patched = patchWal(wal, output, encKey, page1.subarray(0, SALT_SIZE))
    if (patched > 0) log(`${rel} 应用了 ${patched} 个 WAL 增量页`)
  }
  return output
}

function openDb(file) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    db.exec('PRAGMA query_only = ON')
  } catch {}
  return db
}

function withDb(file, callback) {
  const db = openDb(file)
  try {
    return callback(db)
  } finally {
    db.close()
  }
}

function decodeContent(value) {
  if (value == null) return ''
  if (typeof value === 'string') return value
  let buffer
  try {
    buffer = Buffer.isBuffer(value) ? value : Buffer.from(value.buffer, value.byteOffset, value.byteLength)
  } catch {
    return ''
  }
  if (buffer.length >= 4 && buffer.readUInt32LE(0) === ZSTD_MAGIC) {
    try {
      return zstdDecompressSync(buffer).toString('utf8')
    } catch {
      return ''
    }
  }
  return buffer.toString('utf8')
}

function displayName(contacts, username) {
  if (!username) return ''
  return contacts.get(username)?.display || username
}

function loadContacts(account, keys, tempDir) {
  const contacts = new Map()
  try {
    const path = decryptToTemp(account, keys, 'contact/contact.db', tempDir)
    withDb(path, (db) => {
      let rows = []
      try {
        rows = db.prepare('SELECT username, nick_name, remark, alias FROM contact').all()
      } catch {
        rows = db.prepare('SELECT username, nick_name, remark FROM contact').all()
      }
      for (const row of rows) {
        if (!row.username) continue
        const display = row.remark || row.nick_name || row.alias || row.username
        contacts.set(row.username, {
          username: row.username,
          nick: row.nick_name || '',
          remark: row.remark || '',
          alias: row.alias || '',
          display,
        })
      }
    })
  } catch (error) {
    log(`联系人库不可用，将只使用会话 ID：${error.message}`)
  }
  return contacts
}

function baseType(value) {
  if (typeof value === 'bigint') return Number(value & 0xffffffffn)
  const number = Number(value)
  return Number.isFinite(number) ? number & 0xffffffff : 0
}

function typeName(localType, text) {
  const base = baseType(localType)
  if (base === 49) {
    const type = /<type>\s*(\d+)\s*<\/type>/i.exec(text)?.[1]
    if (type === '6') return 'file'
    if (type === '5') return 'link'
    if (type === '33') return 'mini_program'
    return 'app'
  }
  return typeLabels[base] || `type-${base}`
}

function newYearState(year) {
  return {
    year,
    totalMessages: 0,
    sentMessages: 0,
    receivedMessages: 0,
    unknownDirectionMessages: 0,
    senderResolutionCounts: {},
    sentCharacters: 0,
    receivedCharacters: 0,
    friendMessages: 0,
    friendSentMessages: 0,
    friendReceivedMessages: 0,
    friendUnknownDirectionMessages: 0,
    friendDays: new Set(),
    groupMessages: 0,
    groupSentMessages: 0,
    groupReceivedMessages: 0,
    groupUnknownDirectionMessages: 0,
    groupDays: new Set(),
    groupConversations: new Set(),
    groupSpeakers: new Set(),
    groupMap: new Map(),
    dailyCounts: new Map(),
    monthlyFriendMap: new Map(),
    conversations: new Set(),
    friends: new Set(),
    heatmap: Array.from({ length: 7 }, () => Array(24).fill(0)),
    typeMap: new Map(),
    friendMap: new Map(),
    keywordMap: new Map(),
  }
}

export function readSenderMap(db) {
  try {
    const columns = db.prepare("PRAGMA table_info('Name2Id')").all()
    if (columns.length === 0) {
      return { map: new Map(), status: 'missing_name2id' }
    }
    if (!columns.some((column) =>
      String(column.name).toLowerCase() === 'user_name')) {
      return { map: new Map(), status: 'unsupported_name2id' }
    }
    const map = new Map()
    for (const row of db.prepare('SELECT rowid AS sid, user_name FROM Name2Id').all()) {
      if (!row.user_name) continue
      const sid = Number(row.sid)
      if (Number.isSafeInteger(sid) && sid > 0) map.set(sid, row.user_name)
    }
    return { map, status: 'resolved' }
  } catch {
    return { map: new Map(), status: 'name2id_read_failed' }
  }
}

function localDayKey(date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export function readMessageDb(account, keys, rel, contacts, tempDir, years, states) {
  const path = decryptToTemp(account, keys, rel, tempDir)
  const md5 = (value) => createHash('md5').update(value, 'utf8').digest('hex')
  const excludedTerms = contactExcludedTerms(contacts)
  withDb(path, (db) => {
    const senderMapResult = readSenderMap(db)
    const tableToUser = new Map()
    let selfId = null
    for (const [sid, username] of senderMapResult.map.entries()) {
      tableToUser.set(`Msg_${md5(username)}`, username)
      if (username === account.accountId) selfId = sid
    }
    const selfUsername = account.accountId

    const tables = db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'Msg_%'",
    ).all()
    for (const { name: table } of tables) {
      const username = tableToUser.get(table)
      if (!username) continue
      let rows
      try {
        rows = db.prepare(
          `SELECT local_id, local_type, real_sender_id, create_time, message_content
           FROM [${table}] WHERE create_time > 0 ORDER BY create_time, local_id`,
        ).all()
      } catch (error) {
        throw new Error(`消息表 ${name} 读取失败：${error.message}`)
      }

      const isGroup = username.endsWith('@chatroom')
      const isOfficial = username.startsWith('gh_') || username === 'filehelper'
      const conversationType = isGroup ? 'group' : isOfficial ? 'official' : 'direct'
      const contactLabel = contacts.get(username)?.display || ''
      const conversationLabel = contactLabel || (isGroup ? '' : username)
      for (const row of rows) {
        const timestamp = Number(row.create_time)
        if (!Number.isFinite(timestamp) || timestamp <= 0) continue
        const date = new Date(timestamp * 1000)
        const year = date.getFullYear()
        if (years.size > 0 && !years.has(year)) continue

        const state = states.get(year) || newYearState(year)
        states.set(year, state)
        state.totalMessages += 1
        const dayKey = localDayKey(date)
        state.dailyCounts.set(dayKey, (state.dailyCounts.get(dayKey) || 0) + 1)
        state.conversations.add(username)

        const identity = classifySender({
          senderId: row.real_sender_id,
          senderMap: senderMapResult.map,
          senderMapStatus: senderMapResult.status,
          selfId,
          selfUsername,
          conversationUsername: username,
          conversationType,
        })
        state.senderResolutionCounts[identity.senderStatus] =
          (state.senderResolutionCounts[identity.senderStatus] || 0) + 1
        if (identity.direction === 'sent') state.sentMessages += 1
        else if (identity.direction === 'received') state.receivedMessages += 1
        else state.unknownDirectionMessages += 1

        if (isGroup) {
          state.groupMessages += 1
          state.groupDays.add(dayKey)
          state.groupConversations.add(username)
          if (identity.direction === 'sent') state.groupSentMessages += 1
          else if (identity.direction === 'received') {
            state.groupReceivedMessages += 1
            if (identity.senderStatus === 'resolved' && identity.senderUsername) {
              state.groupSpeakers.add(identity.senderUsername)
            }
          } else state.groupUnknownDirectionMessages += 1

          const rank = state.groupMap.get(username) || {
            id: createHash('sha256').update(username).digest('hex').slice(0, 16),
            name: conversationLabel || '未命名群聊',
            count: 0,
            sent: 0,
            received: 0,
          }
          rank.count += 1
          if (identity.direction === 'sent') rank.sent += 1
          else if (identity.direction === 'received') rank.received += 1
          state.groupMap.set(username, rank)
        }

        const weekday = (date.getDay() + 6) % 7
        state.heatmap[weekday][date.getHours()] += 1

        let text = decodeContent(row.message_content)
        if (isGroup) text = stripGroupPrefix(text, identity.senderUsername)
        const kind = typeName(row.local_type, text)
        state.typeMap.set(kind, (state.typeMap.get(kind) || 0) + 1)

        if (!isGroup && !isOfficial) {
          state.friendMessages += 1
          state.friendDays.add(dayKey)
          if (identity.direction === 'sent') state.friendSentMessages += 1
          else if (identity.direction === 'received') state.friendReceivedMessages += 1
          else state.friendUnknownDirectionMessages += 1

          const month = date.getMonth() + 1
          const monthly = state.monthlyFriendMap.get(month) || new Map()
          const monthlyRank = monthly.get(username) || {
            id: createHash('sha256').update(username).digest('hex').slice(0, 16),
            name: conversationLabel,
            count: 0,
          }
          monthlyRank.count += 1
          monthly.set(username, monthlyRank)
          state.monthlyFriendMap.set(month, monthly)

          state.friends.add(username)
          const rank = state.friendMap.get(username) || {
            id: createHash('sha256').update(username).digest('hex').slice(0, 16),
            name: conversationLabel,
            count: 0,
            sent: 0,
            received: 0,
          }
          rank.count += 1
          if (identity.direction === 'sent') rank.sent += 1
          else if (identity.direction === 'received') rank.received += 1
          state.friendMap.set(username, rank)
        }

        // 只从文字消息提取关键词，避免把 [图片] 等占位符当成词。
        if (baseType(row.local_type) === 1) {
          const characterCount = [...text.replace(/\s/gu, '')].length
          if (identity.direction === 'sent') state.sentCharacters += characterCount
          else if (identity.direction === 'received') state.receivedCharacters += characterCount
          const words = new Set(keywordTokens(text, { excludedTerms }))
          for (const word of words) {
            state.keywordMap.set(word, (state.keywordMap.get(word) || 0) + 1)
          }
        }
      }
    }
  })
}

export function finishReport(state, anonymize) {
  let anonymousIndex = 0
  const anonymousIds = new Map()
  const anonymizePerson = (person) => {
    if (!anonymize) return person
    if (!anonymousIds.has(person.id)) {
      anonymousIndex += 1
      anonymousIds.set(person.id, anonymousIndex)
    }
    const index = anonymousIds.get(person.id)
    return { ...person, id: `friend-${index}`, name: `好友 ${index}` }
  }
  let anonymousGroupIndex = 0
  const anonymousGroupIds = new Map()
  const anonymizeGroup = (group) => {
    if (!anonymize) return group
    if (!anonymousGroupIds.has(group.id)) {
      anonymousGroupIndex += 1
      anonymousGroupIds.set(group.id, anonymousGroupIndex)
    }
    const index = anonymousGroupIds.get(group.id)
    return { ...group, id: `group-${index}`, name: `群聊 ${index}` }
  }

  const typeCounts = [...state.typeMap.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
  const topFriends = [...state.friendMap.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, 8)
    .map(anonymizePerson)
  const topGroups = [...state.groupMap.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, 8)
    .map(anonymizeGroup)
  const keywords = [...state.keywordMap.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'zh-CN'))
    .slice(0, 12)
  const peakEntry = [...state.dailyCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  const dayKeys = [...state.dailyCounts.keys()].sort()
  let longestStreak = 0
  let streak = 0
  let previousDay = null
  const dayValue = (day) => {
    const [year, month, date] = day.split('-').map(Number)
    return Date.UTC(year, month - 1, date)
  }
  for (const day of dayKeys) {
    const value = dayValue(day)
    streak = previousDay !== null && value - previousDay === 86_400_000
      ? streak + 1
      : 1
    longestStreak = Math.max(longestStreak, streak)
    previousDay = value
  }
  const monthlyTopFriends = [...state.monthlyFriendMap.entries()]
    .map(([month, people]) => {
      const winner = [...people.values()]
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))[0]
      return { month, ...anonymizePerson(winner) }
    })
    .sort((a, b) => a.month - b.month)

  return {
    year: state.year,
    totalMessages: state.totalMessages,
    sentMessages: state.sentMessages,
    receivedMessages: state.receivedMessages,
    unknownDirectionMessages: state.unknownDirectionMessages,
    senderResolutionCounts: state.senderResolutionCounts,
    sentCharacters: state.sentCharacters,
    receivedCharacters: state.receivedCharacters,
    friendMessages: state.friendMessages,
    friendSentMessages: state.friendSentMessages,
    friendReceivedMessages: state.friendReceivedMessages,
    friendUnknownDirectionMessages: state.friendUnknownDirectionMessages,
    friendActiveDays: state.friendDays.size,
    groupMessages: state.groupMessages,
    groupSentMessages: state.groupSentMessages,
    groupReceivedMessages: state.groupReceivedMessages,
    groupUnknownDirectionMessages: state.groupUnknownDirectionMessages,
    groupActiveDays: state.groupDays.size,
    groupActiveCount: state.groupConversations.size,
    groupActiveSpeakers: state.groupSpeakers.size,
    topGroups,
    peakDay: peakEntry ? { date: peakEntry[0], count: peakEntry[1] } : null,
    longestStreak,
    monthlyTopFriends,
    activeDays: state.dailyCounts.size,
    activeConversations: state.conversations.size,
    directFriendCount: state.friends.size,
    heatmap: state.heatmap,
    typeCounts,
    topFriends,
    keywords,
  }
}

function makeReport(account, options) {
  const keys = getKeys(account, options)
  const tempDir = mkdtempSync(join(tmpdir(), 'chat-yearbook-'))
  const failedMessageDbs = []
  try {
    const contacts = loadContacts(account, keys, tempDir)
    const years = new Set(options.years)
    const states = new Map()
    const messageDbs = walkDbs(account.dbDir).filter((rel) => MESSAGE_DB_RE.test(rel))
    if (messageDbs.length === 0) throw new Error('没有找到 message/message_N.db 消息库')

    for (const rel of messageDbs) {
      const startedAt = Date.now()
      log(`开始读取 ${rel}`)
      try {
        readMessageDb(account, keys, rel, contacts, tempDir, years, states)
        const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
        log(`${rel} 读取完成（${seconds} 秒）`)
      } catch (error) {
        const message = safeErrorMessage(error)
        failedMessageDbs.push({ db: rel, message })
        log(`${rel} 读取失败：${message}`)
      }
    }

    const reports = [...states.values()]
      .sort((a, b) => b.year - a.year)
      .map((state) => finishReport(state, options.anonymize))
    if (reports.length === 0) throw new Error('指定年份没有可统计的消息')

    return {
      format: NATIVE_FORMAT,
      account_id: createHash('sha256').update(account.accountId).digest('hex').slice(0, 16),
      account_label: options.label,
      generated_at: new Date().toISOString(),
      data_quality: {
        self_identity_resolved: Boolean(account.accountId),
        failed_message_dbs: failedMessageDbs,
      },
      reports,
    }
  } finally {
    try {
      rmSync(tempDir, { recursive: true, force: true })
    } catch {}
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    process.stdout.write(usage())
    return
  }

  let account
  try {
    account = resolveAccount(options)
  } catch (error) {
    throw new Error(error.message + (options.account ? '' : '；可用 --account 指定账号'))
  }
  log('已找到当前账号的本地数据库')
  const report = makeReport(account, options)
  const output = resolve(options.output)
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  const total = report.reports.reduce((sum, item) => sum + item.totalMessages, 0)
  log(`完成：${report.reports.length} 个年份，共 ${total} 条消息`)
  log(`报告已写入 ${output}；报告不含消息正文`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (error) {
    log(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
