
require('dotenv').config()

const express = require('express')
const http = require('http')
const { Server } = require('socket.io')
const cors = require('cors')
const mongoose = require('mongoose')
const Board = require('./models/Board')

const app = express()

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173'
const PORT = process.env.PORT || 5000
const MAX_IMAGE_SIZE = 5 * 1024 * 1024

app.use(cors({ origin: FRONTEND_URL }))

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
        sendResponse(
          callback,
          false,
          'That room code already exists. Please create another room.'
        )
        return
      }

      await Board.create({
        roomCode,
        image: '',
        updatedAt: new Date()
      })

      leaveCurrentRoom(socket)
      prepareUser(socket, username)

      socket.data.roomCode = roomCode
      socket.join(roomCode)

      sendResponse(callback, true)
      socket.emit('load-board', '')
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
      sendResponse(
        callback,
        false,
        'Room codes must contain exactly 6 letters or numbers.'
      )
      return
    }

    if (!validUsername(username)) {
      sendResponse(callback, false, 'Please enter a valid name (1–25 characters).')
      return
    }

    try {
      const board = await Board.findOne({ roomCode })

      if (!board) {
        sendResponse(
          callback,
          false,
          'Room not found. Check the code or ask the room creator for a valid code.'
        )
        return
      }

      leaveCurrentRoom(socket)
      prepareUser(socket, username)

      socket.data.roomCode = roomCode
      socket.join(roomCode)

      sendResponse(callback, true)
      socket.emit('load-board', board.image || '')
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

  // CLEAR BOARD
  socket.on('clear-board', async (roomCode) => {
    if (!isRoomMember(socket, roomCode)) return

    try {
      await Board.findOneAndUpdate(
        { roomCode },
        { image: '', updatedAt: new Date() }
      )

      socket.to(roomCode).emit('clear-board')
      console.log('Board cleared:', roomCode)
    } catch (error) {
      console.error('Error clearing saved board:', error.message)
    }
  })

  // SAVE AND SYNCHRONIZE BOARD
  socket.on('sync-board', async (data) => {
    if (!data || !isRoomMember(socket, data.roomCode)) return

    const image = data.image

    if (
      typeof image !== 'string' ||
      !image.startsWith('data:image/png;base64,') ||
      Buffer.byteLength(image, 'utf8') > MAX_IMAGE_SIZE
    ) {
      return
    }

    try {
      await Board.findOneAndUpdate(
        { roomCode: data.roomCode },
        { image, updatedAt: new Date() }
      )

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
