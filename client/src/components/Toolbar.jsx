
const tools = [
  { id: 'pen', label: 'Pen', icon: '✏️' },
  { id: 'eraser', label: 'Eraser', icon: '🧽' },
  { id: 'line', label: 'Line', icon: '📏' },
  { id: 'rectangle', label: 'Rectangle', icon: '▭' },
  { id: 'circle', label: 'Circle', icon: '◯' },
  { id: 'triangle', label: 'Triangle', icon: '△' },
  { id: 'text', label: 'Text', icon: 'T' },
  { id: 'highlight', label: 'Highlight', icon: '🖍️' }
]

export default function Toolbar({
  activeTool = 'pen',
  onToolChange,
  color = '#2563eb',
  onColorChange,
  size = 4,
  onSizeChange,
  onUndo,
  onRedo,
  onClear
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap gap-2">
        {tools.map((tool) => (
          <button
            key={tool.id}
            onClick={() => onToolChange?.(tool.id)}
            title={tool.label}
            className={`rounded-lg border px-3 py-2 text-sm ${
              activeTool === tool.id
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-gray-200 hover:bg-gray-100'
            }`}
          >
            <span>{tool.icon}</span>
            <span className="ml-1">{tool.label}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <label className="text-sm font-medium">Colour</label>
        <input
          type="color"
          value={color}
          onChange={(event) => onColorChange?.(event.target.value)}
          className="h-9 w-10 cursor-pointer"
        />
      </div>

      <div className="flex items-center gap-2">
        <label className="text-sm font-medium">Size</label>
        <input
          type="range"
          min="1"
          max="25"
          value={size}
          onChange={(event) => onSizeChange?.(Number(event.target.value))}
        />
        <span className="w-6 text-sm">{size}</span>
      </div>

      <div className="ml-auto flex gap-2">
        <button onClick={onUndo} className="rounded-lg bg-gray-100 px-3 py-2">
          ↶ Undo
        </button>
        <button onClick={onRedo} className="rounded-lg bg-gray-100 px-3 py-2">
          ↷ Redo
        </button>
        <button
          onClick={onClear}
          className="rounded-lg bg-red-50 px-3 py-2 text-red-600"
        >
          Clear
        </button>
      </div>
    </div>
  )
}
