
import { useState } from 'react'
import { BlockMath } from 'react-katex'
import 'katex/dist/katex.min.css'

const symbolCategories = {
  Basic: [
    ['+', '+'], ['−', '-'], ['×', '\\times '],
    ['÷', '\\div '], ['=', '='], ['≠', '\\neq '],
    ['≤', '\\leq '], ['≥', '\\geq '], ['±', '\\pm ']
  ],
  Algebra: [
    ['x²', 'x^2'], ['x³', 'x^3'], ['aₙ', 'a_n'],
    ['√', '\\sqrt{}'], ['∛', '\\sqrt[3]{}'],
    ['Δ', '\\Delta '], ['Σ', '\\sum '],
    ['∞', '\\infty ']
  ],
  Fractions: [
    ['½', '\\frac{1}{2}'],
    ['¾', '\\frac{3}{4}'],
    ['a/b', '\\frac{a}{b}'],
    ['(a+b)/c', '\\frac{a+b}{c}']
  ],
  Trigonometry: [
    ['sin', '\\sin '], ['cos', '\\cos '],
    ['tan', '\\tan '], ['cosec', '\\cosec '],
    ['sec', '\\sec '], ['cot', '\\cot '],
    ['θ', '\\theta '], ['π', '\\pi ']
  ],
  Geometry: [
    ['△', '\\triangle '], ['∠', '\\angle '],
    ['⊥', '\\perp '], ['∥', '\\parallel '],
    ['≅', '\\cong '], ['∼', '\\sim '],
    ['°', '^{\\circ}'], ['π', '\\pi ']
  ],
  Statistics: [
    ['x̄', '\\bar{x}'], ['fᵢ', 'f_i'],
    ['P(E)', 'P(E)'], ['Σ', '\\sum '],
    ['%', '\\%'], ['μ', '\\mu ']
  ]
}

export default function MathEditor({ onInsert }) {
  const [latex, setLatex] = useState('')
  const [category, setCategory] = useState('Basic')

  function insertSymbol(symbol) {
    setLatex((previous) => previous + symbol)
  }

  function clearEditor() {
    setLatex('')
  }

  function useEquation() {
    if (latex.trim() && onInsert) {
      onInsert(latex)
    }
  }

  return (
    <section className="w-full rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-gray-800">
          Mathematics Editor
        </h2>

        <button
          onClick={clearEditor}
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 hover:bg-red-100"
        >
          Clear
        </button>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {Object.keys(symbolCategories).map((name) => (
          <button
            key={name}
            onClick={() => setCategory(name)}
            className={`rounded-lg px-3 py-2 text-sm ${
              category === name
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap gap-2 rounded-lg bg-gray-50 p-3">
        {symbolCategories[category].map(([label, value], index) => (
          <button
            key={`${label}-${index}`}
            onClick={() => insertSymbol(value)}
            title={`Insert ${label}`}
            className="min-w-10 rounded-lg border border-gray-200 bg-white px-3 py-2 text-lg hover:border-blue-500 hover:bg-blue-50"
          >
            {label}
          </button>
        ))}
      </div>

      <label className="mb-2 block font-semibold text-gray-700">
        Write your mathematical expression
      </label>

      <textarea
        value={latex}
        onChange={(event) => setLatex(event.target.value)}
        placeholder="Example: x = \\frac{-b + \\sqrt{b^2-4ac}}{2a}"
        rows={4}
        className="w-full resize-y rounded-lg border border-gray-300 p-3 font-mono text-sm outline-none focus:border-blue-500"
      />

      <h3 className="mb-2 mt-4 font-semibold text-gray-700">
        Equation Preview
      </h3>

      <div className="min-h-20 overflow-x-auto rounded-lg border border-gray-200 bg-gray-50 p-4">
        {latex.trim() ? (
          <BlockMath math={latex} errorColor="#dc2626" />
        ) : (
          <p className="text-sm text-gray-400">
            Your formatted equation will appear here.
          </p>
        )}
      </div>

      <button
        onClick={useEquation}
        disabled={!latex.trim()}
        className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Insert Equation
      </button>
    </section>
  )
}
