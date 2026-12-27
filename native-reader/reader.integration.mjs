import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

import { finishReport, readMessageDb, readSenderMap } from './reader.mjs'

test('reads sender ids from each message shard independently', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-yearbook-reader-test-'))
  const firstPath = join(dir, 'message_0.db')
  const secondPath = join(dir, 'message_1.db')
  const first = new DatabaseSync(firstPath)
  const second = new DatabaseSync(secondPath)

  try {
    first.exec('CREATE TABLE Name2Id (user_name TEXT)')
    second.exec('CREATE TABLE Name2Id (user_name TEXT)')
    first.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(2, 'wxid_friend_a')
    second.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(2, 'wxid_friend_b')

    assert.deepEqual([...readSenderMap(first).map.entries()], [[2, 'wxid_friend_a']])
    assert.deepEqual([...readSenderMap(second).map.entries()], [[2, 'wxid_friend_b']])
    assert.equal(readSenderMap(first).status, 'resolved')
  } finally {
    first.close()
    second.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('reports missing and unsupported sender maps without guessing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-yearbook-reader-test-'))
  const missingPath = join(dir, 'missing.db')
  const unsupportedPath = join(dir, 'unsupported.db')
  const missing = new DatabaseSync(missingPath)
  const unsupported = new DatabaseSync(unsupportedPath)

  try {
    unsupported.exec('CREATE TABLE Name2Id (different_column TEXT)')

    assert.deepEqual(readSenderMap(missing), {
      map: new Map(),
      status: 'missing_name2id',
    })
    assert.deepEqual(readSenderMap(unsupported), {
      map: new Map(),
      status: 'unsupported_name2id',
    })
  } finally {
    missing.close()
    unsupported.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('separates private friend and group statistics', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-yearbook-reader-test-'))
  const messageDir = join(dir, 'message')
  mkdirSync(messageDir)
  const dbPath = join(messageDir, 'message_0.db')
  const db = new DatabaseSync(dbPath)

  try {
    const table = `Msg_${createHash('md5').update('wxid_friend').digest('hex')}`
    const groupName = '123@chatroom'
    const groupTable = `Msg_${createHash('md5').update(groupName).digest('hex')}`
    const officialName = 'gh_news'
    const officialTable = `Msg_${createHash('md5').update(officialName).digest('hex')}`
    db.exec('CREATE TABLE Name2Id (user_name TEXT)')
    db.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(1, 'wxid_self')
    db.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(2, 'wxid_friend')
    db.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(3, 'wxid_member')
    db.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(4, groupName)
    db.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(5, officialName)
    db.exec(`CREATE TABLE ${table} (
      local_id INTEGER,
      local_type INTEGER,
      real_sender_id INTEGER,
      create_time INTEGER,
      message_content TEXT
    )`)
    db.exec(`CREATE TABLE ${groupTable} (
      local_id INTEGER,
      local_type INTEGER,
      real_sender_id INTEGER,
      create_time INTEGER,
      message_content TEXT
    )`)
    db.exec(`CREATE TABLE ${officialTable} (
      local_id INTEGER,
      local_type INTEGER,
      real_sender_id INTEGER,
      create_time INTEGER,
      message_content TEXT
    )`)
    const timestamp = Math.floor(Date.UTC(2025, 0, 1, 12) / 1000)
    db.prepare(`INSERT INTO ${table}
      (local_id, local_type, real_sender_id, create_time, message_content)
      VALUES (?, ?, ?, ?, ?)`).run(1, 1, 1, timestamp, '我发的')
    db.prepare(`INSERT INTO ${table}
      (local_id, local_type, real_sender_id, create_time, message_content)
      VALUES (?, ?, ?, ?, ?)`).run(2, 1, 2, timestamp + 1, '对方发的')
    db.prepare(`INSERT INTO ${table}
      (local_id, local_type, real_sender_id, create_time, message_content)
      VALUES (?, ?, ?, ?, ?)`).run(3, 1, 99, timestamp + 2, '身份不明')
    db.prepare(`INSERT INTO ${groupTable}
      (local_id, local_type, real_sender_id, create_time, message_content)
      VALUES (?, ?, ?, ?, ?)`).run(1, 1, 1, timestamp + 10, '群里说')
    db.prepare(`INSERT INTO ${groupTable}
      (local_id, local_type, real_sender_id, create_time, message_content)
      VALUES (?, ?, ?, ?, ?)`).run(2, 1, 3, timestamp + 11, 'wxid_member:\n收到')
    db.prepare(`INSERT INTO ${groupTable}
      (local_id, local_type, real_sender_id, create_time, message_content)
      VALUES (?, ?, ?, ?, ?)`).run(3, 1, 99, timestamp + 12, '群里不明')
    db.prepare(`INSERT INTO ${officialTable}
      (local_id, local_type, real_sender_id, create_time, message_content)
      VALUES (?, ?, ?, ?, ?)`).run(1, 1, 5, timestamp + 20, '公众号专属关键词')
    db.close()

    const states = new Map()
    readMessageDb(
      { dbDir: dir, accountId: 'wxid_self' },
      {},
      'message/message_0.db',
      new Map([
        ['wxid_friend', { display: '小林' }],
        [groupName, { display: '项目群' }],
      ]),
      dir,
      new Set([2025]),
      states,
    )
    const state = states.get(2025)

    assert.equal(state.totalMessages, 3)
    assert.equal(state.sentMessages, 1)
    assert.equal(state.receivedMessages, 1)
    assert.equal(state.unknownDirectionMessages, 1)
    assert.deepEqual(state.senderResolutionCounts, {
      resolved: 4,
      unmapped_sender_id: 2,
    })
    assert.equal(state.sentCharacters, 3)
    assert.equal(state.receivedCharacters, 4)
    assert.equal(state.friendMessages, 3)
    assert.equal(state.friendSentMessages, 1)
    assert.equal(state.friendReceivedMessages, 1)
    assert.equal(state.friendUnknownDirectionMessages, 1)
    assert.equal(state.friendDays.size, 1)
    assert.equal(state.groupMessages, 3)
    assert.equal(state.groupSentMessages, 1)
    assert.equal(state.groupReceivedMessages, 1)
    assert.equal(state.groupUnknownDirectionMessages, 1)
    assert.equal(state.groupDays.size, 1)
    assert.equal(state.groupConversations.size, 1)
    assert.equal(state.groupSpeakers.size, 1)
    assert.deepEqual([...state.dailyCounts.entries()], [['2025-1-1', 3]])
    assert.equal(state.keywordMap.has('群里'), false)
    assert.equal(state.keywordMap.has('公众号'), false)
    assert.deepEqual([...state.monthlyFriendMap.get(1).values()][0], {
      id: createHash('sha256').update('wxid_friend').digest('hex').slice(0, 16),
      name: '小林',
      count: 3,
    })
    assert.deepEqual([...state.friendMap.values()][0], {
      id: createHash('sha256').update('wxid_friend').digest('hex').slice(0, 16),
      name: '小林',
      count: 3,
      sent: 1,
      received: 1,
    })
    assert.deepEqual([...state.groupMap.values()][0], {
      id: createHash('sha256').update(groupName).digest('hex').slice(0, 16),
      name: '项目群',
      count: 3,
      sent: 1,
      received: 1,
    })

    const report = finishReport(state, false)
    assert.equal(report.totalMessages, 3)
    assert.deepEqual(report.peakDay, { date: '2025-1-1', count: 3 })
    assert.equal(report.longestStreak, 1)
    assert.equal(report.sentCharacters, 3)
    assert.equal(report.receivedCharacters, 4)
    assert.equal(report.friendMessages, 3)
    assert.equal(report.friendActiveDays, 1)
    assert.equal(report.groupActiveCount, 1)
    assert.equal(report.groupActiveDays, 1)
    assert.equal(report.groupActiveSpeakers, 1)
    assert.equal(report.groupSentMessages, 1)
    assert.equal(report.groupReceivedMessages, 1)
    assert.equal(report.groupUnknownDirectionMessages, 1)
    assert.deepEqual(report.topGroups, [{
      id: createHash('sha256').update(groupName).digest('hex').slice(0, 16),
      name: '项目群',
      count: 3,
      sent: 1,
      received: 1,
    }])
    assert.deepEqual(report.monthlyTopFriends, [{
      month: 1,
      id: createHash('sha256').update('wxid_friend').digest('hex').slice(0, 16),
      name: '小林',
      count: 3,
    }])

    const anonymous = finishReport(state, true)
    assert.equal(anonymous.topFriends[0].name, '好友 1')
    assert.equal(anonymous.monthlyTopFriends[0].name, '好友 1')
    assert.equal(anonymous.topGroups[0].name, '群聊 1')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('keeps form noise and contact names out while deduplicating each message', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-yearbook-reader-test-'))
  const messageDir = join(dir, 'message')
  mkdirSync(messageDir)
  const dbPath = join(messageDir, 'message_0.db')
  const db = new DatabaseSync(dbPath)

  try {
    const table = `Msg_${createHash('md5').update('wxid_friend').digest('hex')}`
    db.exec('CREATE TABLE Name2Id (user_name TEXT)')
    db.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(1, 'wxid_self')
    db.prepare('INSERT INTO Name2Id (rowid, user_name) VALUES (?, ?)').run(2, 'wxid_friend')
    db.exec(`CREATE TABLE ${table} (
      local_id INTEGER,
      local_type INTEGER,
      real_sender_id INTEGER,
      create_time INTEGER,
      message_content TEXT
    )`)
    const timestamp = Math.floor(Date.UTC(2025, 0, 1, 12) / 1000)
    const insert = db.prepare(`INSERT INTO ${table}
      (local_id, local_type, real_sender_id, create_time, message_content)
      VALUES (?, ?, ?, ?, ?)`)
    insert.run(
      1,
      1,
      2,
      timestamp,
      '填写请假 姓名 时间 品晶 王思 若楠 白雨 甜甜 福利',
    )
    insert.run(2, 1, 2, timestamp + 1, '王思若楠做了实验，实验实验论文')
    insert.run(3, 1, 2, timestamp + 2, '实验')
    db.close()

    const states = new Map()
    readMessageDb(
      { dbDir: dir, accountId: 'wxid_self' },
      {},
      'message/message_0.db',
      new Map([
        ['wxid_friend', { display: '王思若楠' }],
      ]),
      dir,
      new Set([2025]),
      states,
    )

    const keywordMap = states.get(2025).keywordMap
    assert.equal(keywordMap.get('实验'), 2)
    assert.equal(keywordMap.get('论文'), 1)
    for (const rejected of [
      '填写', '请假', '姓名', '时间', '福利',
      '品晶', '王思', '若楠', '白雨', '甜甜',
    ]) {
      assert.equal(keywordMap.has(rejected), false, `不应统计关键词：${rejected}`)
    }
  } finally {
    if (db.isOpen) db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
