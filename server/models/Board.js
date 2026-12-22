
const mongoose = require('mongoose')

const boardSchema = new mongoose.Schema({
  roomCode: {
    type: String,
    required: true,
    unique: true
  },

  image: {
    type: String,
    default: ''
  },

  updatedAt: {
    type: Date,
    default: Date.now
  }
})

module.exports = mongoose.model('Board', boardSchema)
