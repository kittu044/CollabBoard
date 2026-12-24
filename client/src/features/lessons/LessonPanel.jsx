
import { useState } from 'react'

export default function LessonPanel() {
  const [lessonTitle, setLessonTitle] = useState('')
  const [chapter, setChapter] = useState('Real Numbers')
  const [question, setQuestion] = useState('')
  const [steps, setSteps] = useState([])
  const [currentStep, setCurrentStep] = useState(0)
  const [newStep, setNewStep] = useState('')
  const [presentation, setPresentation] = useState(false)

  function addStep() {
    if (!newStep.trim()) return

    setSteps((previous) => [...previous, newStep.trim()])
    setNewStep('')
  }

  function deleteStep(index) {
    setSteps((previous) => previous.filter((_, i) => i !== index))
    setCurrentStep(0)
  }

  return (
    <section className="w-full rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="mb-4 text-xl font-bold text-gray-800">
        Lesson Planner
      </h2>

      <label className="mb-1 block text-sm font-semibold">
        Lesson Title
      </label>
      <input
        value={lessonTitle}
        onChange={(event) => setLessonTitle(event.target.value)}
        placeholder="Enter lesson title"
        className="mb-3 w-full rounded-lg border p-2"
      />

      <label className="mb-1 block text-sm font-semibold">
        Mathematics Chapter
      </label>
      <select
        value={chapter}
        onChange={(event) => setChapter(event.target.value)}
        className="mb-3 w-full rounded-lg border p-2"
      >
        <option>Real Numbers</option>
        <option>Polynomials</option>
        <option>Pair of Linear Equations</option>
        <option>Quadratic Equations</option>
        <option>Arithmetic Progressions</option>
        <option>Triangles</option>
        <option>Coordinate Geometry</option>
        <option>Introduction to Trigonometry</option>
        <option>Applications of Trigonometry</option>
        <option>Circles</option>
        <option>Areas Related to Circles</option>
        <option>Surface Areas and Volumes</option>
        <option>Statistics</option>
        <option>Probability</option>
      </select>

      <label className="mb-1 block text-sm font-semibold">
        Question
      </label>
      <textarea
        value={question}
        onChange={(event) => setQuestion(event.target.value)}
        placeholder="Enter the mathematics question..."
        rows={3}
        className="mb-4 w-full rounded-lg border p-3"
      />

      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-bold text-gray-800">
          Solution Steps
        </h3>

        <button
          onClick={() => setPresentation((previous) => !previous)}
          className="rounded-lg bg-purple-100 px-3 py-2 text-sm text-purple-700"
        >
          {presentation ? 'Exit Presentation' : 'Presentation Mode'}
        </button>
      </div>

      <textarea
        value={newStep}
        onChange={(event) => setNewStep(event.target.value)}
        placeholder="Write the next solution step..."
        rows={2}
        className="mb-2 w-full rounded-lg border p-3"
      />

      <button
        onClick={addStep}
        className="mb-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
      >
        + Add Step
      </button>

      {presentation ? (
        <div className="rounded-xl bg-gray-900 p-6 text-white">
          <p className="mb-3 text-sm text-gray-400">
            {lessonTitle || 'Mathematics Lesson'} · {chapter}
          </p>

          <h3 className="mb-4 text-xl font-bold">
            {question || 'Your question will appear here.'}
          </h3>

          <div className="min-h-24 text-lg">
            {steps.length > 0
              ? steps[currentStep]
              : 'Add solution steps to begin.'}
          </div>

          <div className="mt-5 flex justify-between">
            <button
              disabled={currentStep === 0 || steps.length === 0}
              onClick={() => setCurrentStep((previous) => previous - 1)}
              className="rounded-lg bg-gray-700 px-4 py-2 disabled:opacity-40"
            >
              Previous
            </button>

            <span className="self-center text-sm text-gray-300">
              Step {steps.length ? currentStep + 1 : 0} / {steps.length}
            </span>

            <button
              disabled={currentStep >= steps.length - 1}
              onClick={() => setCurrentStep((previous) => previous + 1)}
              className="rounded-lg bg-blue-600 px-4 py-2 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {steps.map((step, index) => (
            <div
              key={index}
              className="flex items-start justify-between gap-3 rounded-lg bg-gray-50 p-3"
            >
              <p className="text-sm text-gray-700">
                <strong>Step {index + 1}:</strong> {step}
              </p>

              <button
                onClick={() => deleteStep(index)}
                className="text-sm text-red-600"
              >
                Delete
              </button>
            </div>
          ))}

          {steps.length === 0 && (
            <p className="text-sm text-gray-400">
              No solution steps added yet.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
