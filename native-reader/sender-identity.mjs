const positiveId = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

const lookupUsername = (senderMap, senderId) => {
  if (senderMap instanceof Map) {
    return senderMap.get(senderId) || ''
  }
  if (senderMap && typeof senderMap === 'object') {
    return senderMap[senderId] || senderMap[String(senderId)] || ''
  }
  return ''
}

export function stripGroupPrefix(text, senderUsername) {
  if (typeof text !== 'string' || !senderUsername) return text
  const index = text.indexOf(':\n')
  if (
    index > 0
    && index <= 64
    && !text.slice(0, index).includes('\n')
    && text.slice(0, index) === senderUsername
  ) {
    return text.slice(index + 2)
  }
  return text
}

export function safeErrorMessage(error) {
  const message = error instanceof Error ? error.message : String(error || '')
  return message.replace(
    /[A-Za-z]:\\(?:[^\\\r\n ]+\\)*[^\\\r\n ]*/g,
    '<本地路径>',
  )
}

export function classifySender({
  senderId,
  senderMap,
  senderMapStatus = 'resolved',
  selfId,
  selfUsername,
  conversationUsername,
  conversationType = 'direct',
}) {
  if (senderMapStatus !== 'resolved') {
    return {
      senderUsername: '',
      senderStatus: senderMapStatus,
      direction: 'unknown',
    }
  }

  const normalizedId = positiveId(senderId)
  if (normalizedId === null) {
    return {
      senderUsername: '',
      senderStatus: 'invalid_sender_id',
      direction: 'unknown',
    }
  }

  const senderUsername = lookupUsername(senderMap, normalizedId)
  if (!senderUsername) {
    return {
      senderUsername: '',
      senderStatus: 'unmapped_sender_id',
      direction: 'unknown',
    }
  }

  const ownId = positiveId(selfId)
  const sentByStableUsername = Boolean(selfUsername)
    && senderUsername === selfUsername
  const sentByRowId = ownId !== null && normalizedId === ownId

  if (sentByStableUsername || sentByRowId) {
    return {
      senderUsername,
      senderStatus: 'resolved',
      direction: 'sent',
    }
  }

  if (!selfUsername && ownId === null) {
    return {
      senderUsername,
      senderStatus: 'self_unknown',
      direction: 'unknown',
    }
  }

  if (conversationType === 'direct' && senderUsername !== conversationUsername) {
    return {
      senderUsername,
      senderStatus: 'unexpected_private_sender',
      direction: 'unknown',
    }
  }

  return {
    senderUsername,
    senderStatus: 'resolved',
    direction: 'received',
  }
}
