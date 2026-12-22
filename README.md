# CollabBoard – Real-Time Collaborative Whiteboard

CollabBoard is a real-time collaborative whiteboard application that allows multiple users to join a shared room, draw together, exchange messages, and collaborate online.

## Features

- Create and join collaborative rooms using unique room codes.
- Real-time drawing synchronization using Socket.IO.
- Drawing tools: pen, colour selection, brush size and eraser.
- Undo and redo functionality.
- Clear and download the whiteboard as a PNG image.
- Live chat between room participants.
- Live participant list and online status.
- Automatic board saving and loading using MongoDB.
- Responsive user interface.
- Server connection status monitoring.

## Tech Stack

**Frontend**
- React.js
- Vite
- Tailwind CSS
- Socket.IO Client

**Backend**
- Node.js
- Express.js
- Socket.IO

**Database**
- MongoDB Atlas
- Mongoose

## Project Structure

```text
CollabBoard/
├── client/
│   ├── src/
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── models/
│   ├── server.js
│   └── package.json
└── .gitignore
```

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/kittu044/CollabBoard.git
cd CollabBoard
```

### 2. Install backend dependencies

```bash
cd server
npm install
```

Create a `.env` file inside the server folder:

```env
MONGO_URI=your_mongodb_connection_string
FRONTEND_URL=http://localhost:5173
PORT=5000
```

### 3. Start the backend

```bash
node server.js
```

### 4. Install frontend dependencies

Open another terminal:

```bash
cd client
npm install
```

### 5. Start the frontend

```bash
npm run dev
```

Open `http://localhost:5173/` in your browser.

## Future Improvements

- User authentication and profiles.
- Deployment with a public URL.
- Improved collaborative drawing history.
- Additional drawing tools and shapes.

## Author

**Leela Hemanth**

B.Tech – Computer Science and Engineering

GitHub: https://github.com/kittu044

---

Built as a collaborative full-stack web development project.
