
require('dotenv').config()

const express = require('express')
const http = require('http')
const { Server } = require('socket.io')
const cors = require('cors')
const mongoose = require('mongoose')
const Board = require('./models/Board')
const { AccessToken } = require('livekit-server-sdk')

const app = express()

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173'
const PORT = process.env.PORT || 5000
const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const MAX_PAGES = 30

app.use(cors({ origin: FRONTEND_URL }))
app.use(express.json())
app.post('/api/livekit/token', async (req, res) => {
  try {
    const { roomName, participantName } = req.body

    if (
      typeof roomName !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(roomName)
    ) {
      return res.status(400).json({ error: 'Invalid room name' })
    }

    if (
      typeof participantName !== 'string' ||
      !participantName.trim() ||
      participantName.trim().length > 50
    ) {
      return res.status(400).json({ error: 'Invalid participant name' })
    }

    if (
      !process.env.LIVEKIT_API_KEY ||
      !process.env.LIVEKIT_API_SECRET ||
      !process.env.LIVEKIT_URL
    ) {
      return res.status(500).json({ error: 'LiveKit is not configured' })
    }

    const identity = `participant-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`

    const token = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      {
        identity,
        name: participantName.trim(),
        ttl: '2h'
      }
    )

    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true
    })

    const jwt = await token.toJwt()

    res.json({
      token: jwt,
      serverUrl: process.env.LIVEKIT_URL
    })
  } catch (error) {
    console.error('LiveKit token error:', error)
    res.status(500).json({ error: 'Could not create video token' })
  }
})

const server = http.createServer(app)

const io = new Server(server, {
  cors: {
    origin: FRONTEND_URL,
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 6 * 1024 * 1024
})

const colors = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#9333ea',
  '#ea580c',
  '#0891b2',
  '#db2777',
  '#65a30d'
]

function getUserColor(socketId) {
  let hash = 0

  for (const char of socketId) {
    hash += char.charCodeAt(0)
  }

  return colors[hash % colors.length]
}

function getParticipants(roomCode) {
  const room = io.sockets.adapter.rooms.get(roomCode)

  if (!room) return []

  return [...room].map((socketId) => {
    const user = io.sockets.sockets.get(socketId)

    return {
      id: socketId,
      name: user?.data.username || 'User',
      color: user?.data.userColor || '#2563eb'
    }
  })
}

function updateRoomParticipants(roomCode) {
  const userCount = io.sockets.adapter.rooms.get(roomCode)?.size || 0

  io.to(roomCode).emit('user-count', userCount)
  io.to(roomCode).emit('participants', getParticipants(roomCode))
}

function sendResponse(callback, success, message = '') {
  if (typeof callback === 'function') {
    callback({ success, message })
  }
}

function validUsername(username) {
  return (
    typeof username === 'string' &&
    username.trim().length > 0 &&
    username.trim().length <= 25
  )
}

function validRoomCode(roomCode) {
  return (
    typeof roomCode === 'string' &&
    /^[A-Z0-9]{6}$/.test(roomCode)
  )
}

function isRoomMember(socket, roomCode) {
  return (
    validRoomCode(roomCode) &&
    socket.data.roomCode === roomCode &&
    socket.rooms.has(roomCode)
  )
}

function prepareUser(socket, username) {
  socket.data.username = username.trim()
  socket.data.userColor = getUserColor(socket.id)
}

function leaveCurrentRoom(socket) {
  const oldRoom = socket.data.roomCode

  if (oldRoom) {
    socket.leave(oldRoom)
    delete socket.data.roomCode
    updateRoomParticipants(oldRoom)
  }
}

function validImage(image) {
  return (
    typeof image === 'string' &&
    (
      image === '' ||
      (
        image.startsWith('data:image/png;base64,') &&
        Buffer.byteLength(image, 'utf8') <= MAX_IMAGE_SIZE
      )
    )
  )
}

function validPage(page) {
  return (
    page &&
    typeof page === 'object' &&
    validImage(page.image) &&
    ['white', 'blackboard'].includes(page.background)
  )
}

function getBoardPages(board) {
  if (Array.isArray(board.pages) && board.pages.length > 0) {
    return board.pages.map((page) => ({
      image: page.image || '',
      background: page.background || 'white'
    }))
  }

  return [{
    image: board.image || '',
    background: board.background || 'white'
  }]
}

async function savePage(roomCode, pageIndex, page) {
  const board = await Board.findOne({ roomCode })

  if (!board) return null

  const pages = getBoardPages(board)

  while (pages.length <= pageIndex) {
    pages.push({ image: '', background: 'white' })
  }

  pages[pageIndex] = page

  board.pages = pages

  // Keep older board fields compatible
  if (pageIndex === 0) {
    board.image = page.image
    board.background = page.background
  }

  board.updatedAt = new Date()

  await board.save()

  return board
}

io.on('connection', (socket) => {
  console.log('User connected:', socket.id)

  // CREATE ROOM
  socket.on('create-room', async (data, callback) => {
    const roomCode = data?.roomCode
    const username = data?.username

    if (!validRoomCode(roomCode)) {
      sendResponse(callback, false, 'Invalid room code.')
      return
    }

    if (!validUsername(username)) {
      sendResponse(callback, false, 'Please enter a valid name (1–25 characters).')
      return
    }

    try {
      const existingBoard = await Board.findOne({ roomCode })

      if (existingBoard) {
        sendResponse(callback, false, 'That room code already exists. Please create another room.')
        return
      }

      const initialPage = {
        image: '',
        background: 'white'
      }

      await Board.create({
        roomCode,
        image: '',
        background: 'white',
        pages: [initialPage],
        activePage: 0,
        updatedAt: new Date()
      })

      leaveCurrentRoom(socket)
      prepareUser(socket, username)

      socket.data.roomCode = roomCode
      socket.join(roomCode)

      sendResponse(callback, true)

      socket.emit('load-board', {
        pages: [initialPage],
        activePage: 0
      })

      updateRoomParticipants(roomCode)

      console.log(`Room ${roomCode} created`)
    } catch (error) {
      console.error('Error creating room:', error.message)

      const message = error.code === 11000
        ? 'That room code already exists. Please create another room.'
        : 'Could not create the room. Please try again.'

      sendResponse(callback, false, message)
    }
  })

  // JOIN EXISTING ROOM
  socket.on('join-room', async (data, callback) => {
    const roomCode = data?.roomCode
    const username = data?.username

    if (!validRoomCode(roomCode)) {
      sendResponse(callback, false, 'Room codes must contain exactly 6 letters or numbers.')
      return
    }

    if (!validUsername(username)) {
      sendResponse(callback, false, 'Please enter a valid name (1–25 characters).')
      return
    }

    try {
      const board = await Board.findOne({ roomCode })

      if (!board) {
        sendResponse(callback, false, 'Room not found. Check the code or ask the room creator for a valid code.')
        return
      }

      const pages = getBoardPages(board)
      const activePage = Math.min(
        Math.max(board.activePage || 0, 0),
        pages.length - 1
      )

      // Migrate older saved boards
      if (!board.pages || board.pages.length === 0) {
        board.pages = pages
        board.activePage = activePage
        await board.save()
      }

      leaveCurrentRoom(socket)
      prepareUser(socket, username)

      socket.data.roomCode = roomCode
      socket.join(roomCode)

      sendResponse(callback, true)

      socket.emit('load-board', {
        pages,
        activePage
      })

      updateRoomParticipants(roomCode)

      console.log(`User joined room ${roomCode}`)
    } catch (error) {
      console.error('Error joining room:', error.message)
      sendResponse(callback, false, 'Could not join the room. Please try again.')
    }
  })

  // REAL-TIME DRAWING
  socket.on('draw', (data) => {
    if (!data || !isRoomMember(socket, data.roomCode)) return

    const { prevX, prevY, x, y, color, size } = data

    const validCoordinates = [prevX, prevY, x, y].every(
      (value) =>
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= 2000
    )

    const validColor =
      typeof color === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(color)

    const validSize =
      typeof size === 'number' &&
      Number.isFinite(size) &&
      size >= 1 &&
      size <= 25

    if (!validCoordinates || !validColor || !validSize) return

    socket.to(data.roomCode).emit('draw', {
      roomCode: data.roomCode,
      prevX,
      prevY,
      x,
      y,
      color,
      size,
      username: socket.data.username,
      userColor: socket.data.userColor
    })
  })

  // UPDATE ONE PAGE
  socket.on('page-update', async (data) => {
    if (!data || !isRoomMember(socket, data.roomCode)) return

    const { pageIndex, image, background } = data

    if (
      !Number.isInteger(pageIndex) ||
      pageIndex < 0 ||
      pageIndex >= MAX_PAGES ||
      !validPage({ image, background })
    ) {
      return
    }

    try {
      await savePage(data.roomCode, pageIndex, {
        image,
        background
      })

      socket.to(data.roomCode).emit('page-updated', {
        pageIndex,
        image,
        background
      })
    } catch (error) {
      console.error('Error saving page:', error.message)
    }
  })

  // ADD OR DELETE PAGES
  socket.on('pages-update', async (data) => {
    if (!data || !isRoomMember(socket, data.roomCode)) return

    const { pages, activePage } = data

    if (
      !Array.isArray(pages) ||
      pages.length < 1 ||
      pages.length > MAX_PAGES ||
      !pages.every(validPage) ||
      !Number.isInteger(activePage) ||
      activePage < 0 ||
      activePage >= pages.length
    ) {
      return
    }

    try {
      const board = await Board.findOne({ roomCode: data.roomCode })

      if (!board) return

      board.pages = pages
      board.activePage = activePage

      board.image = pages[0].image
      board.background = pages[0].background

      board.updatedAt = new Date()

      await board.save()

      io.to(data.roomCode).emit('pages-updated', {
        pages,
        activePage
      })

      console.log(`Pages updated in room ${data.roomCode}`)
    } catch (error) {
      console.error('Error updating pages:', error.message)
    }
  })

  // SWITCH ACTIVE PAGE
  socket.on('page-change', async (data) => {
    if (!data || !isRoomMember(socket, data.roomCode)) return

    if (
      !Number.isInteger(data.activePage) ||
      data.activePage < 0 ||
      data.activePage >= MAX_PAGES
    ) {
      return
    }

    try {
      const board = await Board.findOne({ roomCode: data.roomCode })

      if (!board) return

      const pages = getBoardPages(board)

      if (data.activePage >= pages.length) return

      board.activePage = data.activePage
      board.updatedAt = new Date()

      await board.save()

      io.to(data.roomCode).emit('page-changed', data.activePage)
    } catch (error) {
      console.error('Error changing page:', error.message)
    }
  })

  // CHANGE AND SAVE BOARD BACKGROUND (LEGACY SUPPORT)
  socket.on('change-background', async (data) => {
    if (!data || !isRoomMember(socket, data.roomCode)) return

    if (!['white', 'blackboard'].includes(data.background)) return

    try {
      const board = await Board.findOne({ roomCode: data.roomCode })

      if (!board) return

      const pages = getBoardPages(board)
      pages[0].background = data.background

      board.pages = pages
      board.background = data.background
      board.updatedAt = new Date()

      await board.save()

      io.to(data.roomCode).emit('background-changed', data.background)
    } catch (error) {
      console.error('Error saving background:', error.message)
    }
  })

  // CLEAR BOARD (LEGACY SUPPORT)
  socket.on('clear-board', async (roomCode) => {
    if (!isRoomMember(socket, roomCode)) return

    try {
      const board = await Board.findOne({ roomCode })

      if (!board) return

      const pages = getBoardPages(board)
      pages[0].image = ''

      board.pages = pages
      board.image = ''
      board.updatedAt = new Date()

      await board.save()

      socket.to(roomCode).emit('clear-board')
    } catch (error) {
      console.error('Error clearing saved board:', error.message)
    }
  })

  // SAVE AND SYNCHRONIZE BOARD (LEGACY SUPPORT)
  socket.on('sync-board', async (data) => {
    if (!data || !isRoomMember(socket, data.roomCode)) return

    const image = data.image

    if (!validImage(image) || image === '') return

    try {
      const board = await Board.findOne({ roomCode })

      if (!board) return

      const pages = getBoardPages(board)
      pages[0].image = image

      board.pages = pages
      board.image = image
      board.updatedAt = new Date()

      await board.save()

      socket.to(data.roomCode).emit('sync-board', image)
    } catch (error) {
      console.error('Error saving board:', error.message)
    }
  })

  // LIVE CHAT
  socket.on('chat-message', (data) => {
    if (!data || !isRoomMember(socket, data.roomCode)) return

    if (
      typeof data.message !== 'string' ||
      !data.message.trim() ||
      data.message.trim().length > 500
    ) {
      return
    }

    const messageData = {
      message: data.message.trim(),
      sender: socket.data.username,
      time: new Date().toLocaleTimeString()
    }

    io.to(data.roomCode).emit('chat-message', messageData)
  })

  // LEAVE ROOM
  socket.on('leave-room', (roomCode) => {
    if (!isRoomMember(socket, roomCode)) return

    leaveCurrentRoom(socket)
  })

  // HANDLE DISCONNECTION
  socket.on('disconnecting', () => {
    const roomCode = socket.data.roomCode

    if (roomCode) {
      const participants = getParticipants(roomCode).filter(
        (user) => user.id !== socket.id
      )

      socket.to(roomCode).emit('user-count', participants.length)
      socket.to(roomCode).emit('participants', participants)
    }
  })

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id)
  })
})

// CONNECT TO MONGODB AND START SERVER
async function startServer() {
  try {
    await mongoose.connect(process.env.MONGO_URI)

    console.log('MongoDB connected successfully!')

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`)
    })
  } catch (error) {
    console.error('MongoDB connection failed:', error.message)
    process.exit(1)
  }
}

startServer()
