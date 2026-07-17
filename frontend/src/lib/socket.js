import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './auth.jsx';

const WS_URL = import.meta.env.VITE_WS_URL || '';

export function useRoom(roomSlug) {
  const { token } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState([]);
  const [lastEvent, setLastEvent] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!token || !roomSlug) return;

    const socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setError(null);
      socket.emit('room:join', { roomSlug });
    });

    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (err) => setError(err.message));

    socket.on('room:presence', ({ presence }) => setPresence(presence));
    socket.on('room:joined', ({ presence }) => setPresence(presence));
    socket.on('room:session-completed', (event) => setLastEvent(event));
    socket.on('room:error', ({ message }) => {
      setError(message);
      setConnected(false);
    });

    return () => {
      socket.emit('room:leave');
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, roomSlug]);

  const updateTask = useCallback((task) => {
    socketRef.current?.emit('room:update-task', { task });
  }, []);

  const startTimer = useCallback((durationSeconds) => {
    socketRef.current?.emit('timer:start', { durationSeconds });
  }, []);

  const pauseTimer = useCallback(() => {
    socketRef.current?.emit('timer:pause');
  }, []);

  const completeTimer = useCallback((durationMinutes) => {
    socketRef.current?.emit('timer:complete', { durationMinutes });
  }, []);

  return { connected, presence, lastEvent, error, socket: socketRef.current, updateTask, startTimer, pauseTimer, completeTimer };
}
