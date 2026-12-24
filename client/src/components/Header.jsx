
export default function Header({
  roomCode = '',
  username = '',
  connectionStatus = 'Connected',
  userCount = 0,
  onLeave
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 bg-white px-5 py-4 shadow-sm">
      <div>
        <h1 className="text-2xl font-bold text-blue-700">
          MathClass
        </h1>
        <p className="text-xs text-gray-500">
          Interactive Mathematics Classroom
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        {roomCode && (
          <div className="rounded-lg bg-blue-50 px-3 py-2">
            <p className="text-xs text-gray-500">Room Code</p>
            <p className="font-bold tracking-wider text-blue-700">
              {roomCode}
            </p>
          </div>
        )}

        <div>
          <p className="text-xs text-gray-500">Teacher / Student</p>
          <p className="text-sm font-semibold text-gray-800">
            {username || 'Guest'}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">Connection</p>
          <p className="text-sm font-semibold text-green-600">
            ● {connectionStatus}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">Participants</p>
          <p className="text-sm font-semibold text-gray-800">
            {userCount}
          </p>
        </div>

        <button
          onClick={onLeave}
          className="rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-100"
        >
          Leave Classroom
        </button>
      </div>
    </header>
  )
}
