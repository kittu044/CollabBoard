
import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL || 'http://localhost:5000'

function App() {
  const canvasRef = useRef(null)
  const socketRef = useRef(null)
  const historyRef = useRef([])
  const redoRef = useRef([])
  const lastPointRef = useRef(null)
  const pendingImageRef = useRef(null)
  const chatEndRef = useRef(null)

  const [color, setColor] = useState('#2563eb')
  const [size, setSize] = useState(4)
  const [eraser, setEraser] = useState(false)
  const [drawing, setDrawing] = useState(false)

  const [roomCode, setRoomCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [joined, setJoined] = useState(false)

  const [userCount, setUserCount] = useState(0)
  const [connectionStatus, setConnectionStatus] = useState('Connecting...')
  const [errorMessage, setErrorMessage] = useState('')

  const [username, setUsername] = useState('User')
  const [participants, setParticipants] = useState([])

  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])

  // DRAW SAVED IMAGE
  const displayImage = (image) => {
    pendingImageRef.current = image

    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (!image) return

    const img = new Image()

    img.onload = () => {
      if (canvasRef.current !== canvas) return

      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0)
    }

    img.src = image
  }

  // SOCKET CONNECTION
  useEffect(() => {
    const socket = io(SERVER_URL)
    socketRef.current = socket

    socket.on('connect', () => {
      setConnectionStatus('Connected')
      setErrorMessage('')
    })

    socket.on('disconnect', () => {
      setConnectionStatus('Disconnected')
      setErrorMessage('Connection lost. Trying to reconnect...')
    })

    socket.on('connect_error', () => {
      setConnectionStatus('Connection failed')
      setErrorMessage(
        'Unable to connect to the server. Please make sure the backend is running.'
      )
    })

    socket.on('user-count', setUserCount)
    socket.on('participants', setParticipants)

    socket.on('chat-message', (data) => {
      setMessages((prev) => [...prev, data])
    })

    socket.on('load-board', displayImage)
    socket.on('sync-board', displayImage)

    socket.on('draw', (data) => {
      const canvas = canvasRef.current
      if (!canvas) return

      const ctx = canvas.getContext('2d')

      ctx.beginPath()
      ctx.moveTo(data.prevX, data.prevY)
      ctx.lineTo(data.x, data.y)
      ctx.strokeStyle = data.color
      ctx.lineWidth = data.size
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.stroke()
    })

    socket.on('clear-board', () => {
      displayImage('')
      historyRef.current = []
      redoRef.current = []
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  // LOAD IMAGE AFTER CANVAS IS RENDERED
  useEffect(() => {
    if (joined && pendingImageRef.current !== null) {
      displayImage(pendingImageRef.current)
    }
  }, [joined])

  // SCROLL CHAT TO LATEST MESSAGE
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // VALIDATE USER DETAILS
  const validateBeforeJoining = () => {
    const cleanName = username.trim()

    if (!cleanName) {
      setErrorMessage('Please enter your name before continuing.')
      return null
    }

    if (cleanName.length > 25) {
      setErrorMessage('Your name must be 25 characters or fewer.')
      return null
    }

    if (!socketRef.current?.connected) {
      setErrorMessage('Not connected to the server. Please try again.')
      return null
    }

    return cleanName
  }

  // CREATE ROOM
  const createRoom = () => {
    const cleanName = validateBeforeJoining()
    if (!cleanName) return

    setErrorMessage('')

    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

    const code = Array.from({ length: 6 }, () =>
      characters[Math.floor(Math.random() * characters.length)]
    ).join('')

    socketRef.current.emit(
      'create-room',
      {
        roomCode: code,
        username: cleanName
      },
      (response) => {
        if (!response?.success) {
          setErrorMessage(response?.message || 'Unable to create room.')
          return
        }

        setRoomCode(code)
        setMessages([])
        setParticipants([])
        historyRef.current = []
        redoRef.current = []
        pendingImageRef.current = ''
        setJoined(true)
      }
    )
  }

  // JOIN ROOM
  const joinRoom = () => {
    const cleanName = validateBeforeJoining()
    if (!cleanName) return

    const code = joinCode.trim().toUpperCase()

    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setErrorMessage(
        'Room codes must contain exactly 6 letters or numbers.'
      )
      return
    }

    setErrorMessage('')

    socketRef.current.emit(
      'join-room',
      {
        roomCode: code,
        username: cleanName
      },
      (response) => {
        if (!response?.success) {
          setErrorMessage(response?.message || 'Unable to join room.')
          return
        }

        setRoomCode(code)
        setMessages([])
        setParticipants([])
        historyRef.current = []
        redoRef.current = []
        setJoined(true)
      }
    )
  }

  // LEAVE ROOM
  const leaveRoom = () => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('leave-room', roomCode)
    }

    setJoined(false)
    setErrorMessage('')
    setRoomCode('')
    setUserCount(0)
    setParticipants([])
    setMessages([])
    setMessage('')
    setDrawing(false)

    historyRef.current = []
    redoRef.current = []
    lastPointRef.current = null
    pendingImageRef.current = null
  }

  // SEND CHAT MESSAGE
  const sendMessage = () => {
    if (!message.trim() || !socketRef.current?.connected) return

    socketRef.current.emit('chat-message', {
      roomCode,
      message: message.trim()
    })

    setMessage('')
  }

  // GET CANVAS POSITION
  const getPosition = (e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()

    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height)
    }
  }

  // START DRAWING
  const startDrawing = (e) => {
    if (!socketRef.current?.connected) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const point = getPosition(e)

    historyRef.current.push(
      ctx.getImageData(0, 0, canvas.width, canvas.height)
    )

    redoRef.current = []
    lastPointRef.current = point

    ctx.beginPath()
    ctx.moveTo(point.x, point.y)

    canvas.setPointerCapture(e.pointerId)
    setDrawing(true)
  }

  // DRAW
  const draw = (e) => {
    if (!drawing || !lastPointRef.current) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    const point = getPosition(e)
    const previous = lastPointRef.current

    const strokeColor = eraser ? '#ffffff' : color
    const strokeSize = eraser ? 25 : size

    ctx.beginPath()
    ctx.moveTo(previous.x, previous.y)
    ctx.lineTo(point.x, point.y)
    ctx.strokeStyle = strokeColor
    ctx.lineWidth = strokeSize
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()

    socketRef.current.emit('draw', {
      roomCode,
      prevX: previous.x,
      prevY: previous.y,
      x: point.x,
      y: point.y,
      color: strokeColor,
      size: strokeSize
    })

    lastPointRef.current = point
  }

  // SAVE BOARD
  const syncBoard = () => {
    if (!socketRef.current?.connected || !canvasRef.current) return

    const image = canvasRef.current.toDataURL('image/png')

    socketRef.current.emit('sync-board', {
      roomCode,
      image
    })
  }

  // STOP DRAWING
  const stopDrawing = () => {
    if (lastPointRef.current) {
      syncBoard()
    }

    setDrawing(false)
    lastPointRef.current = null
  }

  // UNDO
  const undo = () => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    if (historyRef.current.length === 0) return

    redoRef.current.push(
      ctx.getImageData(0, 0, canvas.width, canvas.height)
    )

    ctx.putImageData(historyRef.current.pop(), 0, 0)
    syncBoard()
  }

  // REDO
  const redo = () => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    if (redoRef.current.length === 0) return

    historyRef.current.push(
      ctx.getImageData(0, 0, canvas.width, canvas.height)
    )

    ctx.putImageData(redoRef.current.pop(), 0, 0)
    syncBoard()
  }

  // CLEAR BOARD
  const clearBoard = () => {
    if (!socketRef.current?.connected) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    historyRef.current = []
    redoRef.current = []

    socketRef.current.emit('clear-board', roomCode)
  }

  // DOWNLOAD BOARD
  const downloadBoard = () => {
    if (!canvasRef.current) return

    const link = document.createElement('a')
    link.download = 'CollabBoard.png'
    link.href = canvasRef.current.toDataURL('image/png')
    link.click()
  }

  // LANDING PAGE
  if (!joined) {
    return (
      <div className="min-h-screen bg-slate-950 text-white">
        <nav className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-5 sm:px-8 lg:px-12">
          <h1 className="text-2xl font-extrabold tracking-tight">
            <span className="text-blue-400">✏</span> CollabBoard
          </h1>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-full border px-4 py-2 text-xs font-semibold ${
                connectionStatus === 'Connected'
                  ? 'border-green-500/30 bg-green-500/10 text-green-400'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
              }`}
            >
              ● {connectionStatus}
            </span>

            <span className="rounded-full border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300">
              REAL-TIME COLLABORATION
            </span>
          </div>
        </nav>

        <main className="mx-auto flex min-h-[85vh] max-w-6xl flex-col items-center justify-center gap-10 px-5 py-12 lg:flex-row lg:px-8">
          <div className="flex-1">
            <span className="mb-5 inline-block rounded-full bg-blue-500/10 px-4 py-2 text-sm font-semibold text-blue-400">
              CREATE • DRAW • COLLABORATE
            </span>

            <h2 className="max-w-xl text-4xl font-extrabold leading-tight sm:text-5xl md:text-6xl">
              Bring your ideas to
              <span className="text-blue-400"> life together.</span>
            </h2>

            <p className="mt-6 max-w-lg text-base leading-8 text-slate-400 sm:text-lg">
              A collaborative online whiteboard where teams can draw,
              share ideas and communicate in real time.
            </p>

            <div className="mt-8 grid max-w-lg grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 sm:p-4">
                <div className="text-2xl">🎨</div>
                <p className="mt-2 text-sm font-semibold">Drawing</p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 sm:p-4">
                <div className="text-2xl">👥</div>
                <p className="mt-2 text-sm font-semibold">Teamwork</p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 sm:p-4">
                <div className="text-2xl">💬</div>
                <p className="mt-2 text-sm font-semibold">Live Chat</p>
              </div>
            </div>
          </div>

          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl sm:p-9">
            <h3 className="text-2xl font-bold">Get started</h3>

            <p className="mt-2 text-sm text-slate-400">
              Enter your details to start collaborating.
            </p>

            <label className="mt-7 block text-sm font-semibold text-slate-300">
              Your name
            </label>

            <input
              type="text"
              value={username}
              maxLength={25}
              onChange={(e) => {
                setUsername(e.target.value)
                setErrorMessage('')
              }}
              placeholder="Enter your name"
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-800 p-3 text-white outline-none transition focus:border-blue-500"
            />

            <button
              onClick={createRoom}
              disabled={connectionStatus !== 'Connected'}
              className="mt-5 w-full rounded-xl bg-blue-600 px-4 py-3 font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Create New Room
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-700" />
              <span className="text-xs font-semibold text-slate-500">OR</span>
              <div className="h-px flex-1 bg-slate-700" />
            </div>

            <input
              type="text"
              maxLength={6}
              placeholder="Enter 6-character room code"
              value={joinCode}
              onChange={(e) => {
                setJoinCode(
                  e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
                )
                setErrorMessage('')
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3 uppercase text-white outline-none transition focus:border-blue-500"
            />

            <button
              onClick={joinRoom}
              disabled={connectionStatus !== 'Connected'}
              className="mt-3 w-full rounded-xl border border-slate-600 px-4 py-3 font-semibold text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Join Existing Room
            </button>

            {errorMessage && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
              >
                {errorMessage}
              </p>
            )}
          </div>
        </main>

        <footer className="border-t border-slate-800 px-4 py-5 text-center text-sm text-slate-500">
          © 2026 CollabBoard. Built for better collaboration.
        </footer>
      </div>
    )
  }

  // WHITEBOARD PAGE
  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-slate-950 px-4 py-4 text-white sm:px-6 md:px-8">
        <h1 className="text-2xl font-extrabold">
          <span className="text-blue-400">✏</span> CollabBoard
        </h1>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm">
            Room:
            <strong className="ml-1 tracking-wider text-blue-400">
              {roomCode}
            </strong>
          </div>

          <div
            className={`rounded-full px-3 py-2 text-xs font-semibold sm:text-sm ${
              connectionStatus === 'Connected'
                ? 'bg-green-500/15 text-green-400'
                : 'bg-amber-500/15 text-amber-500'
            }`}
          >
            ● {connectionStatus}
          </div>

          <div className="rounded-full bg-green-500/15 px-3 py-2 text-xs font-semibold text-green-400 sm:text-sm">
            ● {userCount} Online
          </div>

          <button
            onClick={leaveRoom}
            className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold transition hover:bg-red-500 sm:px-4"
          >
            Leave Room
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] p-3 sm:p-4 md:p-6">
        {errorMessage && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800"
          >
            {errorMessage}
          </p>
        )}

        {/* DRAWING TOOLBAR */}
        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-bold text-slate-800">Drawing tools</h2>
            <span className="text-xs text-slate-400">YOUR CREATIVE SPACE</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setEraser(false)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                !eraser
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              ✏️ Pen
            </button>

            <button
              onClick={() => setEraser(true)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                eraser
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              🧽 Eraser
            </button>

            <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2">
              <label className="text-sm font-medium">Colour</label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-7 w-9 cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2">
              <label className="text-sm font-medium">Size</label>
              <input
                type="range"
                min="1"
                max="20"
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className="w-20"
              />
              <span className="w-5 text-sm font-bold">{size}</span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={undo}
                className="rounded-lg bg-purple-100 px-3 py-2 text-sm font-semibold text-purple-700 transition hover:bg-purple-200"
              >
                ↩ Undo
              </button>

              <button
                onClick={redo}
                className="rounded-lg bg-indigo-100 px-3 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-200"
              >
                ↪ Redo
              </button>

              <button
                onClick={clearBoard}
                className="rounded-lg bg-red-100 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-200"
              >
                Clear
              </button>

              <button
                onClick={downloadBoard}
                className="rounded-lg bg-green-100 px-3 py-2 text-sm font-semibold text-green-700 transition hover:bg-green-200"
              >
                ↓ Download PNG
              </button>
            </div>
          </div>
        </section>

        {/* WHITEBOARD AND SIDEBAR */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-bold text-slate-800">Shared whiteboard</h2>
              <span className="text-xs text-green-600">
                ● Live collaboration
              </span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <canvas
                ref={canvasRef}
                width={1100}
                height={600}
                onPointerDown={startDrawing}
                onPointerMove={draw}
                onPointerUp={stopDrawing}
                onPointerCancel={stopDrawing}
                onLostPointerCapture={stopDrawing}
                className="block h-auto w-full cursor-crosshair touch-none"
              />
            </div>

            <p className="mt-3 text-center text-xs text-slate-500">
              Draw, share and collaborate with everyone in your room.
            </p>
          </section>

          <aside className="flex min-w-0 flex-col gap-5">
            {/* PARTICIPANTS */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between bg-slate-950 px-5 py-4 text-white">
                <h2 className="font-bold">👥 Participants</h2>
                <span className="rounded-full bg-blue-600 px-3 py-1 text-xs font-bold">
                  {participants.length}
                </span>
              </div>

              <div className="space-y-2 p-4">
                {participants.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center gap-3 rounded-xl bg-slate-50 p-3"
                  >
                    <div
                      className="h-9 w-9 shrink-0 rounded-full"
                      style={{ backgroundColor: user.color }}
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {user.name}
                      </p>
                      <p className="text-xs text-green-600">Online</p>
                    </div>

                    {user.id === socketRef.current?.id && (
                      <span className="text-xs font-semibold text-blue-600">
                        You
                      </span>
                    )}
                  </div>
                ))}

                {participants.length === 0 && (
                  <p className="py-4 text-center text-sm text-slate-400">
                    Waiting for participants...
                  </p>
                )}
              </div>
            </section>

            {/* LIVE CHAT */}
            <section className="flex h-[440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="bg-slate-950 px-5 py-4 text-white">
                <h2 className="font-bold">💬 Live Chat</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Room conversation
                </p>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.length === 0 && (
                  <p className="mt-8 text-center text-sm text-slate-400">
                    No messages yet. Start the conversation!
                  </p>
                )}

                {messages.map((msg, index) => (
                  <div
                    key={index}
                    className="rounded-xl bg-slate-100 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-sm text-blue-700">
                        {msg.sender}
                      </strong>
                      <span className="text-xs text-slate-400">
                        {msg.time}
                      </span>
                    </div>

                    <p className="mt-1 break-words text-sm">
                      {msg.message}
                    </p>
                  </div>
                ))}

                <div ref={chatEndRef} />
              </div>

              <div className="flex gap-2 border-t border-slate-100 p-3">
                <input
                  type="text"
                  value={message}
                  maxLength={500}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') sendMessage()
                  }}
                  placeholder="Write a message..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500"
                />

                <button
                  onClick={sendMessage}
                  disabled={!message.trim() || connectionStatus !== 'Connected'}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  )
}

export default App
