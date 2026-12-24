
import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import Toolbar from './components/Toolbar'
import { LiveKitRoom, VideoConference } from '@livekit/components-react'
import '@livekit/components-styles'

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL || 'http://localhost:5000'

const SHAPE_TOOLS = ['line', 'rectangle', 'circle', 'triangle']

const SUPPORTED_TOOLS = [
  'pen',
  'eraser',
  'text',
  'highlight',
  ...SHAPE_TOOLS
]

const MAX_PAGES = 30

function App() {
  const canvasRef = useRef(null)
  const socketRef = useRef(null)
  const historyRef = useRef([])
  const redoRef = useRef([])
  const lastPointRef = useRef(null)
  const pendingImageRef = useRef(null)
  const chatEndRef = useRef(null)
  const shapeStartRef = useRef(null)
  const shapeSnapshotRef = useRef(null)
  const pagesRef = useRef([{ image: '', background: 'white' }])
  const currentPageRef = useRef(0)
  const imageRenderRef = useRef(0)

  const [color, setColor] = useState('#2563eb')
  const [size, setSize] = useState(4)
  const [activeTool, setActiveTool] = useState('pen')
  const [drawing, setDrawing] = useState(false)
  const [textEditor, setTextEditor] = useState(null)
  const [background, setBackground] = useState('white')

  const [pages, setPages] = useState([
    { image: '', background: 'white' }
  ])
  const [currentPage, setCurrentPage] = useState(0)

  const [roomCode, setRoomCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [joined, setJoined] = useState(false)
  const [videoOpen, setVideoOpen] = useState(false)
  const [videoToken, setVideoToken] = useState('')
  const [videoServerUrl, setVideoServerUrl] = useState('')
  const [videoLoading, setVideoLoading] = useState(false)
  const [videoError, setVideoError] = useState('')

  const [userCount, setUserCount] = useState(0)
  const [connectionStatus, setConnectionStatus] = useState('Connecting...')
  const [errorMessage, setErrorMessage] = useState('')

  const [username, setUsername] = useState('User')
  const [participants, setParticipants] = useState([])
  const [mySocketId, setMySocketId] = useState('')

  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])

  // UPDATE PAGE STATE AND REFERENCE
  const updatePages = (newPages) => {
    pagesRef.current = newPages
    setPages(newPages)
  }

  // DISPLAY SAVED BOARD IMAGE
  const displayImage = (image) => {
    pendingImageRef.current = image

    const canvas = canvasRef.current
    if (!canvas) return

    const renderId = ++imageRenderRef.current
    const ctx = canvas.getContext('2d')

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (!image) return

    const img = new Image()

    img.onload = () => {
      if (
        canvasRef.current !== canvas ||
        imageRenderRef.current !== renderId
      ) {
        return
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0)
    }

    img.src = image
  }

  // LOAD BOARD AND ALL PAGES
  const handleLoadBoard = (data) => {
    if (typeof data === 'string') {
      const oldPage = {
        image: data,
        background: 'white'
      }

      updatePages([oldPage])
      currentPageRef.current = 0
      setCurrentPage(0)
      setBackground('white')
      displayImage(data)
      return
    }

    if (!data || typeof data !== 'object') return

    // Support the new multiple-page format
    if (Array.isArray(data.pages) && data.pages.length > 0) {
      const loadedPages = data.pages.map((page) => ({
        image: page.image || '',
        background:
          page.background === 'blackboard' ? 'blackboard' : 'white'
      }))

      const active = Math.min(
        Math.max(Number(data.activePage) || 0, 0),
        loadedPages.length - 1
      )

      updatePages(loadedPages)
      currentPageRef.current = active
      setCurrentPage(active)

      const selectedPage = loadedPages[active]

      setBackground(selectedPage.background)
      displayImage(selectedPage.image)

      historyRef.current = []
      redoRef.current = []
      return
    }

    // Support old saved board format
    const oldPage = {
      image: data.image || '',
      background:
        data.background === 'blackboard' ? 'blackboard' : 'white'
    }

    updatePages([oldPage])
    currentPageRef.current = 0
    setCurrentPage(0)
    setBackground(oldPage.background)
    displayImage(oldPage.image)
  }

  // SOCKET CONNECTION
  useEffect(() => {
    const socket = io(SERVER_URL)
    socketRef.current = socket

    socket.on('connect', () => {
      setMySocketId(socket.id)
      setConnectionStatus('Connected')
      setErrorMessage('')
    })

    socket.on('disconnect', () => {
      setMySocketId('')
      setConnectionStatus('Disconnected')
      setErrorMessage('Connection lost. Trying to reconnect...')
    })

    socket.on('connect_error', () => {
      setMySocketId('')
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

    socket.on('load-board', handleLoadBoard)

    // RECEIVE UPDATED PAGE
    socket.on('page-updated', (data) => {
      if (
        !data ||
        !Number.isInteger(data.pageIndex) ||
        !['white', 'blackboard'].includes(data.background)
      ) {
        return
      }

      const updatedPages = [...pagesRef.current]

      if (
        data.pageIndex < 0 ||
        data.pageIndex >= MAX_PAGES ||
        data.pageIndex >= updatedPages.length
      ) {
        return
      }

      updatedPages[data.pageIndex] = {
        image: data.image || '',
        background: data.background
      }

      updatePages(updatedPages)

      if (data.pageIndex === currentPageRef.current) {
        setBackground(data.background)
        displayImage(data.image || '')
      }
    })

    // RECEIVE PAGE LIST CHANGES
    socket.on('pages-updated', (data) => {
      if (
        !data ||
        !Array.isArray(data.pages) ||
        data.pages.length === 0
      ) {
        return
      }

      const updatedPages = data.pages.map((page) => ({
        image: page.image || '',
        background:
          page.background === 'blackboard' ? 'blackboard' : 'white'
      }))

      const active = Math.min(
        Math.max(data.activePage || 0, 0),
        updatedPages.length - 1
      )

      updatePages(updatedPages)
      currentPageRef.current = active
      setCurrentPage(active)

      const selectedPage = updatedPages[active]

      setBackground(selectedPage.background)
      displayImage(selectedPage.image)

      historyRef.current = []
      redoRef.current = []
      setTextEditor(null)
    })

    // RECEIVE PAGE SWITCH
    socket.on('page-changed', (active) => {
      if (
        !Number.isInteger(active) ||
        active < 0 ||
        active >= pagesRef.current.length
      ) {
        return
      }

      currentPageRef.current = active
      setCurrentPage(active)

      const selectedPage = pagesRef.current[active]

      setBackground(selectedPage.background)
      displayImage(selectedPage.image)

      historyRef.current = []
      redoRef.current = []
      setTextEditor(null)
      setDrawing(false)
    })

    // LEGACY BOARD SYNCHRONIZATION
    socket.on('sync-board', displayImage)

    socket.on('background-changed', (newBackground) => {
      if (newBackground === 'white' || newBackground === 'blackboard') {
        setBackground(newBackground)
      }
    })

    // REAL-TIME DRAWING
    socket.on('draw', (data) => {
      const canvas = canvasRef.current
      if (!canvas) return

      const ctx = canvas.getContext('2d')

      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.moveTo(data.prevX, data.prevY)
      ctx.lineTo(data.x, data.y)
      ctx.strokeStyle = data.color
      ctx.lineWidth = data.size
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.stroke()
    })

    // LEGACY CLEAR EVENT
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

  // LOAD BOARD AFTER CANVAS RENDERS
  useEffect(() => {
    if (joined && pendingImageRef.current !== null) {
      displayImage(pendingImageRef.current)
    }
  }, [joined])

  // SCROLL CHAT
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
      { roomCode: code, username: cleanName },
      (response) => {
        if (!response?.success) {
          setErrorMessage(response?.message || 'Unable to create room.')
          return
        }

        setRoomCode(code)
        setMessages([])
        setParticipants([])
        setBackground('white')

        const initialPages = [
          { image: '', background: 'white' }
        ]

        updatePages(initialPages)
        currentPageRef.current = 0
        setCurrentPage(0)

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
      { roomCode: code, username: cleanName },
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

  // SAVE CURRENT PAGE DATA
  const getCurrentPageData = () => {
    if (!canvasRef.current) {
      return pagesRef.current[currentPageRef.current]
    }

    return {
      image: canvasRef.current.toDataURL('image/png'),
      background
    }
  }

  // SAVE PAGE TO SERVER
  const savePage = (pageIndex, pageData) => {
    if (!socketRef.current?.connected) return

    socketRef.current.emit('page-update', {
      roomCode,
      pageIndex,
      image: pageData.image,
      background: pageData.background
    })
  }

  // START VIDEO CALL
  const startVideoCall = async () => {
    setVideoLoading(true)
    setVideoError('')

    try {
      const response = await fetch(`${SERVER_URL}/api/livekit/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          roomName: roomCode,
          participantName: username
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Could not start video call')
      }

      setVideoToken(data.token)
      setVideoServerUrl(data.serverUrl)
      setVideoOpen(true)
    } catch (error) {
      setVideoError(error.message || 'Could not start video call')
    } finally {
      setVideoLoading(false)
    }
  }

  // END VIDEO CALL
  const endVideoCall = () => {
    setVideoOpen(false)
    setVideoToken('')
    setVideoServerUrl('')
  }

  // LEAVE ROOM
  const leaveRoom = () => {
    endVideoCall()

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
    setTextEditor(null)
    setBackground('white')

    const initialPages = [
      { image: '', background: 'white' }
    ]

    updatePages(initialPages)
    currentPageRef.current = 0
    setCurrentPage(0)

    historyRef.current = []
    redoRef.current = []
    lastPointRef.current = null
    shapeStartRef.current = null
    shapeSnapshotRef.current = null
    pendingImageRef.current = null
  }

  // CHANGE BOARD BACKGROUND
  const changeBackground = (newBackground) => {
    if (
      !['white', 'blackboard'].includes(newBackground) ||
      newBackground === background
    ) {
      return
    }

    if (!socketRef.current?.connected) {
      setErrorMessage('Not connected to the server.')
      return
    }

    const pageData = {
      image: canvasRef.current?.toDataURL('image/png') || '',
      background: newBackground
    }

    const updatedPages = [...pagesRef.current]
    updatedPages[currentPageRef.current] = pageData

    updatePages(updatedPages)
    setBackground(newBackground)

    savePage(currentPageRef.current, pageData)
  }

  // ADD PAGE
  const addPage = () => {
    if (!socketRef.current?.connected) {
      setErrorMessage('Not connected to the server.')
      return
    }

    if (pagesRef.current.length >= MAX_PAGES) {
      setErrorMessage(`You can create a maximum of ${MAX_PAGES} pages.`)
      return
    }

    const savedCurrentPage = getCurrentPageData()
    const updatedPages = [...pagesRef.current]

    updatedPages[currentPageRef.current] = savedCurrentPage

    const newPage = {
      image: '',
      background: 'white'
    }

    updatedPages.push(newPage)

    const newIndex = updatedPages.length - 1

    updatePages(updatedPages)
    currentPageRef.current = newIndex
    setCurrentPage(newIndex)

    setBackground('white')
    setTextEditor(null)
    setDrawing(false)

    historyRef.current = []
    redoRef.current = []

    displayImage('')

    socketRef.current.emit('pages-update', {
      roomCode,
      pages: updatedPages,
      activePage: newIndex
    })
  }

  // GO TO A PAGE
  const goToPage = (targetPage) => {
    if (
      !socketRef.current?.connected ||
      targetPage < 0 ||
      targetPage >= pagesRef.current.length ||
      targetPage === currentPageRef.current
    ) {
      return
    }

    const savedCurrentPage = getCurrentPageData()
    const updatedPages = [...pagesRef.current]

    updatedPages[currentPageRef.current] = savedCurrentPage

    updatePages(updatedPages)

    savePage(currentPageRef.current, savedCurrentPage)

    currentPageRef.current = targetPage
    setCurrentPage(targetPage)

    const selectedPage = updatedPages[targetPage]

    setBackground(selectedPage.background)
    displayImage(selectedPage.image)

    setTextEditor(null)
    setDrawing(false)

    lastPointRef.current = null
    shapeStartRef.current = null
    shapeSnapshotRef.current = null

    historyRef.current = []
    redoRef.current = []

    socketRef.current.emit('page-change', {
      roomCode,
      activePage: targetPage
    })
  }

  // DELETE CURRENT PAGE
  const deletePage = () => {
    if (!socketRef.current?.connected) {
      setErrorMessage('Not connected to the server.')
      return
    }

    if (pagesRef.current.length <= 1) {
      setErrorMessage('You must keep at least one page.')
      return
    }

    const confirmed = window.confirm(
      `Delete page ${currentPageRef.current + 1}? This cannot be undone.`
    )

    if (!confirmed) return

    const updatedPages = [...pagesRef.current]

    updatedPages.splice(currentPageRef.current, 1)

    const newIndex = Math.min(
      currentPageRef.current,
      updatedPages.length - 1
    )

    updatePages(updatedPages)
    currentPageRef.current = newIndex
    setCurrentPage(newIndex)

    const selectedPage = updatedPages[newIndex]

    setBackground(selectedPage.background)
    displayImage(selectedPage.image)

    setTextEditor(null)
    setDrawing(false)

    lastPointRef.current = null
    shapeStartRef.current = null
    shapeSnapshotRef.current = null

    historyRef.current = []
    redoRef.current = []

    socketRef.current.emit('pages-update', {
      roomCode,
      pages: updatedPages,
      activePage: newIndex
    })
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

  // DRAW SHAPE
  const drawShape = (ctx, tool, start, end) => {
    const left = Math.min(start.x, end.x)
    const top = Math.min(start.y, end.y)
    const width = Math.abs(end.x - start.x)
    const height = Math.abs(end.y - start.y)

    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.strokeStyle = color
    ctx.lineWidth = size
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (tool === 'line') {
      ctx.moveTo(start.x, start.y)
      ctx.lineTo(end.x, end.y)
    }

    if (tool === 'rectangle') {
      ctx.rect(left, top, width, height)
    }

    if (tool === 'circle') {
      const radius = Math.sqrt(
        (end.x - start.x) ** 2 + (end.y - start.y) ** 2
      )

      ctx.arc(start.x, start.y, radius, 0, Math.PI * 2)
    }

    if (tool === 'triangle') {
      ctx.moveTo(left + width / 2, top)
      ctx.lineTo(left + width, top + height)
      ctx.lineTo(left, top + height)
      ctx.closePath()
    }

    ctx.stroke()
  }

  // PLACE TEXT
  const placeText = () => {
    if (!textEditor || !canvasRef.current) return

    if (!textEditor.value.trim()) {
      setTextEditor(null)
      return
    }

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    historyRef.current.push(
      ctx.getImageData(0, 0, canvas.width, canvas.height)
    )

    redoRef.current = []

    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.font = `${size * 5}px Arial`
    ctx.fillStyle = color
    ctx.textBaseline = 'top'

    textEditor.value.split('\n').forEach((line, index) => {
      ctx.fillText(line, textEditor.x, textEditor.y + index * size * 6)
    })

    setTextEditor(null)
    syncBoard()
  }

  // START DRAWING
  const startDrawing = (e) => {
    if (!socketRef.current?.connected) return

    if (activeTool === 'text') {
      const point = getPosition(e)

      setTextEditor({
        x: point.x,
        y: point.y,
        value: ''
      })

      return
    }

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const point = getPosition(e)

    historyRef.current.push(
      ctx.getImageData(0, 0, canvas.width, canvas.height)
    )

    redoRef.current = []

    canvas.setPointerCapture(e.pointerId)

    if (SHAPE_TOOLS.includes(activeTool)) {
      shapeStartRef.current = point
      shapeSnapshotRef.current = ctx.getImageData(
        0,
        0,
        canvas.width,
        canvas.height
      )
    } else {
      lastPointRef.current = point
      ctx.beginPath()
      ctx.moveTo(point.x, point.y)
    }

    setDrawing(true)
  }

  // DRAW OR PREVIEW
  const draw = (e) => {
    if (!drawing) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const point = getPosition(e)

    if (SHAPE_TOOLS.includes(activeTool)) {
      if (!shapeStartRef.current || !shapeSnapshotRef.current) return

      ctx.putImageData(shapeSnapshotRef.current, 0, 0)
      drawShape(ctx, activeTool, shapeStartRef.current, point)
      return
    }

    if (!lastPointRef.current) return

    const previous = lastPointRef.current

    const isEraser = activeTool === 'eraser'
    const isHighlight = activeTool === 'highlight'

    const strokeColor = color

    const strokeSize = isEraser
      ? 25
      : isHighlight
        ? Math.max(size * 4, 18)
        : size

    ctx.beginPath()
    ctx.moveTo(previous.x, previous.y)
    ctx.lineTo(point.x, point.y)
    ctx.lineWidth = strokeSize
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (isEraser) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = 1
      ctx.strokeStyle = '#000000'
    } else {
      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = strokeColor
      ctx.globalAlpha = isHighlight ? 0.28 : 1
    }

    ctx.stroke()

    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'

    if (!isEraser && !isHighlight) {
      socketRef.current.emit('draw', {
        roomCode,
        prevX: previous.x,
        prevY: previous.y,
        x: point.x,
        y: point.y,
        color: strokeColor,
        size: strokeSize
      })
    }

    lastPointRef.current = point
  }

  // SAVE CURRENT PAGE
  const syncBoard = () => {
    if (!socketRef.current?.connected || !canvasRef.current) return

    const pageIndex = currentPageRef.current

    const pageData = {
      image: canvasRef.current.toDataURL('image/png'),
      background
    }

    const updatedPages = [...pagesRef.current]
    updatedPages[pageIndex] = pageData

    updatePages(updatedPages)
    savePage(pageIndex, pageData)
  }

  // STOP DRAWING
  const stopDrawing = () => {
    const wasDrawing =
      lastPointRef.current !== null ||
      shapeStartRef.current !== null

    if (wasDrawing) {
      syncBoard()
    }

    setDrawing(false)
    lastPointRef.current = null
    shapeStartRef.current = null
    shapeSnapshotRef.current = null
  }

  // UNDO
  const undo = () => {
    const canvas = canvasRef.current
    if (!canvas) return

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
    if (!canvas) return

    const ctx = canvas.getContext('2d')

    if (redoRef.current.length === 0) return

    historyRef.current.push(
      ctx.getImageData(0, 0, canvas.width, canvas.height)
    )

    ctx.putImageData(redoRef.current.pop(), 0, 0)
    syncBoard()
  }

  // CLEAR CURRENT PAGE
  const clearBoard = () => {
    if (!socketRef.current?.connected || !canvasRef.current) return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    historyRef.current = []
    redoRef.current = []
    setTextEditor(null)

    syncBoard()
  }

  // DOWNLOAD CURRENT PAGE
  const downloadBoard = () => {
    if (!canvasRef.current) return

    const canvas = canvasRef.current
    const exportCanvas = document.createElement('canvas')

    exportCanvas.width = canvas.width
    exportCanvas.height = canvas.height

    const ctx = exportCanvas.getContext('2d')

    ctx.fillStyle =
      background === 'blackboard' ? '#171717' : '#ffffff'

    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height)
    ctx.drawImage(canvas, 0, 0)

    const link = document.createElement('a')
    link.download = `CollabBoard-Page-${currentPage + 1}.png`
    link.href = exportCanvas.toDataURL('image/png')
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
              A collaborative online whiteboard where teachers and
              students can draw, share ideas and communicate in real time.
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
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 6)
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

  // CLASSROOM PAGE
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
            onClick={startVideoCall}
            disabled={videoLoading || videoOpen}
            className="rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold transition hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
          >
            {videoLoading ? 'Connecting...' : videoOpen ? 'Video Call Active' : 'Start Video Call'}
          </button>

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

        <section className="mb-5">
          <Toolbar
            activeTool={activeTool}
            onToolChange={(tool) => {
              if (SUPPORTED_TOOLS.includes(tool)) {
                setActiveTool(tool)
                setErrorMessage('')
                setTextEditor(null)
              } else {
                setErrorMessage(
                  `${tool} tool is not implemented yet. We will add it next.`
                )
              }
            }}
            color={color}
            onColorChange={setColor}
            size={size}
            onSizeChange={setSize}
            onUndo={undo}
            onRedo={redo}
            onClear={clearBoard}
          />

          {/* MULTIPLE PAGE CONTROLS */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={addPage}
                disabled={pages.length >= MAX_PAGES}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                + Add Page
              </button>

              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 0}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ← Previous
              </button>

              <span className="min-w-[100px] text-center text-sm font-bold text-slate-700">
                Page {currentPage + 1} of {pages.length}
              </span>

              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === pages.length - 1}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next →
              </button>

              <button
                onClick={deletePage}
                disabled={pages.length <= 1}
                className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                🗑 Delete Page
              </button>
            </div>

            <span className="text-xs text-slate-500">
              Maximum {MAX_PAGES} pages
            </span>
          </div>

          {/* BOARD STYLE CONTROLS */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm font-semibold text-slate-700">
                Board style:
              </span>

              <button
                onClick={() => changeBackground('white')}
                className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                  background === 'white'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                ◻ Whiteboard
              </button>

              <button
                onClick={() => changeBackground('blackboard')}
                className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                  background === 'blackboard'
                    ? 'border-green-700 bg-green-100 text-green-900'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                ▰ Blackboard
              </button>
            </div>

            <button
              onClick={downloadBoard}
              className="rounded-lg bg-green-100 px-4 py-2 text-sm font-semibold text-green-700 transition hover:bg-green-200"
            >
              ↓ Download PNG
            </button>
          </div>
        </section>

        {videoError && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700"
          >
            {videoError}
          </p>
        )}

        {videoOpen && videoToken && (
          <section className="mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 px-5 py-4 text-white">
              <div>
                <h2 className="font-bold">📹 Classroom Video Call</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Room: {roomCode}
                </p>
              </div>

              <button
                onClick={endVideoCall}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold transition hover:bg-red-500"
              >
                End Video Call
              </button>
            </div>

            <div className="min-h-[450px] bg-slate-950">
              <LiveKitRoom
                token={videoToken}
                serverUrl={videoServerUrl}
                connect={true}
                video={true}
                audio={true}
                data-lk-theme="default"
                style={{ height: '550px' }}
                onDisconnected={endVideoCall}
              >
                <VideoConference />
              </LiveKitRoom>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-bold text-slate-800">
                Shared {background === 'blackboard' ? 'blackboard' : 'whiteboard'}
              </h2>

              <span className="text-xs text-green-600">
                ● Live collaboration
              </span>
            </div>

            <div
              className={`relative overflow-hidden rounded-2xl border shadow-sm ${
                background === 'blackboard'
                  ? 'border-green-950 bg-green-900'
                  : 'border-slate-200 bg-white'
              }`}
              style={{
                backgroundColor:
                  background === 'blackboard' ? '#171717' : '#ffffff'
              }}
            >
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

              {textEditor && (
                <textarea
                  autoFocus
                  value={textEditor.value}
                  onChange={(e) =>
                    setTextEditor((prev) =>
                      prev ? { ...prev, value: e.target.value } : null
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.ctrlKey) {
                      e.preventDefault()
                      placeText()
                    }

                    if (e.key === 'Escape') {
                      setTextEditor(null)
                    }
                  }}
                  placeholder="Type your text..."
                  rows={3}
                  style={{
                    position: 'absolute',
                    left: `${(textEditor.x / 1100) * 100}%`,
                    top: `${(textEditor.y / 600) * 100}%`,
                    color,
                    fontSize: `${size * 5}px`,
                    lineHeight: 1.3
                  }}
                  className="z-10 w-[280px] max-w-[70%] resize rounded-lg border-2 border-blue-500 bg-white/95 p-2 font-sans shadow-lg outline-none"
                />
              )}
            </div>

            <p className="mt-3 text-center text-xs text-slate-500">
              Select Text and click on the board to type. Press Ctrl + Enter
              to place text, or Escape to cancel. Select Highlight to mark
              important content. Each page keeps its own drawing and board style.
            </p>
          </section>

          <aside className="flex min-w-0 flex-col gap-5">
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

                    {user.id === mySocketId && (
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
                  disabled={
                    !message.trim() || connectionStatus !== 'Connected'
                  }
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
