import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { unzipSync } from 'fflate'

const allowedReaderZip = 'public/downloads/chat-yearbook-reader.zip'
const allowedReaderZipEntries = new Set([
  'keyword-filter.mjs',
  'LICENSE',
  'reader.mjs',
  'README.md',
  'sender-identity.mjs',
  'sqlcipher.js',
  'start-reader.bat',
  'start-reader.ps1',
  'THIRD_PARTY_NOTICES.md',
  'wxkey.py',
])

const forbiddenNames = [
  /(^|\/)native-report\.json$/i,
  /\.db(?:-wal|-shm)?$/i,
  /\.sqlite$/i,
  /\.log$/i,
  /\.pem$/i,
  /\.key$/i,
  /(^|\/)keys-[^/]+\.json$/i,
  /(^|\/)master\.key$/i,
  /(^|\/)\.env(?:\.|$)/i,
]

const secretPatterns = [
  {
    name: 'private key',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  },
  {
    name: 'GitHub personal token',
    pattern: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  },
  {
    name: 'WeChat master key',
    pattern: /WECHAT_MASTER_KEY\s*=\s*[0-9a-f]{64}/i,
  },
  {
    name: 'real-looking wxid',
    pattern: /\bwxid_[A-Za-z0-9_-]{18,}\b/i,
  },
]

const trackedFiles = execFileSync('git', [
  'ls-files',
  '-z',
  '--cached',
  '--others',
  '--exclude-standard',
])
  .toString('utf8')
  .split('\0')
  .filter(Boolean)
  .map((path) => path.replace(/\\/g, '/'))

const violations = []

for (const path of trackedFiles) {
  if (forbiddenNames.some((pattern) => pattern.test(path))) {
    violations.push(`${path}: forbidden private-data filename`)
    continue
  }
  if (path.toLowerCase().endsWith('.zip') && path !== allowedReaderZip) {
    violations.push(`${path}: unexpected tracked archive`)
    continue
  }

  if (path === allowedReaderZip) {
    try {
      const entries = Object.keys(unzipSync(readFileSync(path)))
      const unexpected = entries.filter((entry) => !allowedReaderZipEntries.has(entry))
      if (unexpected.length > 0 || entries.length !== allowedReaderZipEntries.size) {
        violations.push(`${path}: reader archive contains unexpected files`)
      }
    } catch {
      violations.push(`${path}: reader archive cannot be verified`)
    }
    continue
  }

  if (statSync(path).size > 2 * 1024 * 1024) continue
  let content = ''
  try {
    content = readFileSync(path, 'utf8')
  } catch {
    continue
  }
  for (const { name, pattern } of secretPatterns) {
    if (pattern.test(content)) violations.push(`${path}: contains ${name} marker`)
  }
}

if (violations.length > 0) {
  console.error('Public repository safety check failed:')
  for (const violation of violations) console.error(`- ${violation}`)
  process.exit(1)
}

console.log(`Public repository safety check passed (${trackedFiles.length} tracked files).`)
