
const mongoose = require('mongoose')

const pageSchema = new mongoose.Schema(
  {
    image: {
      type: String,
      default: ''
    },
    background: {
      type: String,
      enum: ['white', 'blackboard'],
      default: 'white'
    }
  },
  { _id: false }
)

const boardSchema = new mongoose.Schema({
  roomCode: {
    type: String,
    required: true,
    unique: true
  },

  // Keeps compatibility with existing saved boards
  image: {
    type: String,
    default: ''
  },

  background: {
    type: String,
    enum: ['white', 'blackboard'],
    default: 'white'
  },

  // Stores all pages in the room
  pages: {
    type: [pageSchema],
    default: []
  },

  // Currently selected page
  activePage: {
    type: Number,
    default: 0
  },

  updatedAt: {
    type: Date,
    default: Date.now
  }
})

module.exports = mongoose.model('Board', boardSchema)
