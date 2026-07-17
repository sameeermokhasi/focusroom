import { useState, useCallback, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth, useApi } from '../lib/auth.jsx';
import { useRoom } from '../lib/socket.js';
import { useTimer } from '../hooks/useTimer.js';
import TimerRing from '../components/TimerRing.jsx';
import PresenceCard from '../components/PresenceCard.jsx';
import AmbientPlayer from '../components/AmbientPlayer.jsx';

const DURATIONS = [
  { label: '15m', seconds: 15 * 60 },
  { label: '25m', seconds: 25 * 60 },
  { label: '45m', seconds: 45 * 60 },
  { label: '60m', seconds: 60 * 60 },
];

export default function Room() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const api = useApi();
  const [room, setRoom] = useState(null);
  const [task, setTask] = useState('');
  const [taskLocked, setTaskLocked] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState(25 * 60);
  const [completionMsg, setCompletionMsg] = useState(null);
  const taskDebounceRef = useRef(null);

  // Load room info
  useEffect(() => {
    api(`/api/rooms/${slug}`).then(data => { if (data) setRoom(data); });
  }, [slug]);

  const wasPausedRef = useRef(false);

  const handleComplete = useCallback(async () => {
    const minutes = Math.round(selectedDuration / 60);
    completeTimer({ durationMinutes: minutes, uninterrupted: !wasPausedRef.current });
    // Save session to backend
    try {
      const res = await api('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          task,
          durationMinutes: minutes,
          roomSlug: slug,
          roomId: room?._id,
          uninterrupted: !wasPausedRef.current
        }),
      });
      if (res && res.orbsEarned > 0) {
        setCompletionMsg(`${minutes} minutes on "${task}" saved! You earned ${res.orbsEarned} Focus Orbs 🔮!`);
      } else {
        setCompletionMsg(`${minutes} minutes on "${task}" saved. (No Orbs earned: session was paused or too short).`);
      }
    } catch {
      setCompletionMsg(`${minutes} minutes completed!`);
    }
  }, [selectedDuration, task, slug, room]);

  const timer = useTimer({ onComplete: handleComplete });

  const { connected, presence, lastEvent, error: socketError, socket, updateTask, startTimer, pauseTimer, completeTimer } = useRoom(slug);

  // WebRTC States
  const [localStream, setLocalStream] = useState(null);
  const [peerStreams, setPeerStreams] = useState({}); // socketId -> { name, stream }
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [mediaError, setMediaError] = useState(null);

  const pcsRef = useRef({}); // socketId -> RTCPeerConnection
  const localStreamRef = useRef(null);

  const getOrCreatePC = useCallback((socketId, peerName) => {
    if (pcsRef.current[socketId]) return pcsRef.current[socketId];

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    pcsRef.current[socketId] = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket?.emit('webrtc:signal', {
          targetId: socketId,
          signal: { type: 'candidate', candidate: event.candidate },
        });
      }
    };

    pc.ontrack = (event) => {
      setPeerStreams(prev => ({
        ...prev,
        [socketId]: {
          name: peerName || 'Study Partner',
          stream: event.streams[0],
        },
      }));
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        setPeerStreams(prev => {
          const next = { ...prev };
          delete next[socketId];
          return next;
        });
        pc.close();
        delete pcsRef.current[socketId];
      }
    };

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    return pc;
  }, [socket]);

  const startSharing = useCallback(async (video, audio) => {
    try {
      setMediaError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: video ? { width: 320, height: 240, frameRate: 15 } : false,
        audio: audio,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);
      socket?.emit('webrtc:initiate', { roomSlug: slug });
    } catch (err) {
      console.error('Failed to get media:', err);
      setMediaError('Could not access camera/microphone.');
      setCameraOn(false);
      setMicOn(false);
    }
  }, [socket, slug]);

  const stopSharing = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    }
    Object.keys(pcsRef.current).forEach(socketId => {
      try { pcsRef.current[socketId].close(); } catch {}
    });
    pcsRef.current = {};
    setPeerStreams({});
  }, []);

  useEffect(() => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) videoTrack.enabled = cameraOn;
    }
  }, [cameraOn, localStream]);

  useEffect(() => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) audioTrack.enabled = micOn;
    }
  }, [micOn, localStream]);

  const handleToggleCamera = async () => {
    const nextState = !cameraOn;
    setCameraOn(nextState);
    if (nextState || micOn) {
      if (!localStream) {
        await startSharing(nextState, micOn);
      }
    } else {
      if (!micOn) stopSharing();
    }
  };

  const handleToggleMic = async () => {
    const nextState = !micOn;
    setMicOn(nextState);
    if (nextState || cameraOn) {
      if (!localStream) {
        await startSharing(cameraOn, nextState);
      }
    } else {
      if (!cameraOn) stopSharing();
    }
  };

  useEffect(() => {
    if (!socket) return;

    const handleUserJoined = async ({ socketId, name }) => {
      const pc = getOrCreatePC(socketId, name);
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:signal', {
          targetId: socketId,
          signal: { type: 'offer', sdp: offer },
        });
      } catch (err) {
        console.error('Failed to create offer:', err);
      }
    };

    const handleSignal = async ({ senderId, signal }) => {
      let pc;
      if (signal.type === 'offer') {
        pc = getOrCreatePC(senderId, 'Study Partner');
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('webrtc:signal', {
            targetId: senderId,
            signal: { type: 'answer', sdp: answer },
          });
        } catch (err) {
          console.error('Failed to handle offer:', err);
        }
      } else if (signal.type === 'answer') {
        pc = pcsRef.current[senderId];
        if (pc) {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          } catch (err) {
            console.error('Failed to handle answer:', err);
          }
        }
      } else if (signal.type === 'candidate') {
        pc = pcsRef.current[senderId];
        if (pc) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } catch (err) {
            console.error('Failed to handle ice candidate:', err);
          }
        }
      }
    };

    socket.on('webrtc:user-joined', handleUserJoined);
    socket.on('webrtc:signal', handleSignal);

    return () => {
      socket.off('webrtc:user-joined', handleUserJoined);
      socket.off('webrtc:signal', handleSignal);
    };
  }, [socket, getOrCreatePC]);

  useEffect(() => {
    return () => {
      stopSharing();
    };
  }, [stopSharing]);

  // Debounce task updates to socket
  function handleTaskChange(val) {
    setTask(val);
    clearTimeout(taskDebounceRef.current);
    taskDebounceRef.current = setTimeout(() => updateTask(val), 500);
  }

  function handleStartTimer() {
    if (!task.trim()) return;
    setTaskLocked(true);
    setCompletionMsg(null);
    wasPausedRef.current = false;
    timer.start(selectedDuration);
    startTimer(selectedDuration);
  }

  function handlePause() {
    wasPausedRef.current = true;
    timer.pause();
    pauseTimer();
  }

  function handleResume() {
    timer.resume();
    startTimer(timer.remaining);
  }

  function handleReset() {
    timer.reset(selectedDuration);
    pauseTimer();
    setTaskLocked(false);
    setCompletionMsg(null);
  }

  const myPresence = presence.find(p => p.userId === user?.id);
  const others = presence.filter(p => p.userId !== user?.id);

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col text-slate-900">
      {/* Nav */}
      <nav className="flex items-center gap-3 px-6 py-3 border-b border-slate-100 bg-white shadow-xs">
        <button
          onClick={() => navigate('/lobby')}
          className="text-slate-500 hover:text-slate-900 text-xs font-semibold flex items-center gap-1 transition-colors"
        >
          ← Lobby
        </button>
        <div className="flex items-center gap-2 flex-1 justify-center">
          <span className="font-bold text-slate-800 text-sm tracking-tight">{room?.name || slug}</span>
          <span className="flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] font-mono px-2 py-0.5 rounded-full shrink-0 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {presence.length} focusing
          </span>
        </div>
        <button
          onClick={() => {
            navigator.clipboard.writeText(window.location.href);
            alert('Room link copied!');
          }}
          className="bg-black hover:bg-black/90 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-2xs transition-colors flex items-center gap-1.5"
        >
          🔗 Copy room link to invite
        </button>
      </nav>

      {/* Flash notification on someone's session complete */}
      {lastEvent && lastEvent.userId !== user?.id && (
        <div className="bg-mint/10 border-b border-mint/20 px-6 py-2 text-mint text-sm animate-fade-in">
          ✓ {lastEvent.name} just finished {lastEvent.durationMinutes}min — nice one!
        </div>
      )}

      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8 flex flex-col lg:flex-row gap-8">
        {/* Left: timer + task + video streams */}
        <section className="flex-1 flex flex-col gap-6">
          
          {/* Task declaration */}
          <div className="w-full bg-white border border-slate-200/60 rounded-2xl p-6 shadow-2xs">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm">📖</span>
              <label className="text-slate-800 text-sm font-bold tracking-tight">
                Task Declaration
              </label>
            </div>
            <input
              type="text"
              placeholder="What are you studying?"
              value={task}
              onChange={e => handleTaskChange(e.target.value)}
              disabled={taskLocked}
              maxLength={120}
              className="w-full bg-white border border-slate-200 rounded-xl px-5 py-4 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-800 disabled:opacity-60 transition-colors shadow-2xs"
            />
          </div>

          {/* Duration picker and Locked label */}
          <div className="flex items-center justify-between w-full px-1">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Duration</span>
              <div className="flex gap-2">
                {DURATIONS.map(d => (
                  <button
                    key={d.label}
                    onClick={() => { setSelectedDuration(d.seconds); timer.reset(d.seconds); }}
                    disabled={!timer.isIdle}
                    className={`px-5 py-2.5 rounded-full text-sm font-semibold transition-all duration-150 ${
                      selectedDuration === d.seconds
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
            {!timer.isIdle && (
              <span className="text-slate-400 text-xs flex items-center gap-1 font-semibold bg-slate-100 px-3 py-1.5 rounded-full">
                🔒 Locked while running
              </span>
            )}
          </div>

          {/* Timer Card */}
          <div className="w-full bg-white border border-slate-200/60 rounded-3xl p-10 flex flex-col items-center justify-center shadow-2xs relative overflow-hidden">
            {/* Massive countdown ring */}
            <div className="relative mb-8">
              <TimerRing
                progress={timer.progress}
                display={timer.display}
                state={timer.state}
                size={300}
              />
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-6xl font-mono font-bold text-slate-950 tracking-tighter">
                  {timer.display}
                </span>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-2">
                  {timer.state === 'running' ? 'Focusing' : timer.state === 'paused' ? 'Paused' : 'Idle'}
                </span>
              </div>
            </div>

            {/* Timer Controls */}
            <div className="flex gap-4">
              {timer.isIdle ? (
                <button
                  onClick={handleStartTimer}
                  disabled={!task.trim() || !connected}
                  className="bg-black hover:bg-black/90 text-white rounded-full px-10 py-4 flex items-center gap-2 text-base font-semibold transition-all shadow-md shadow-black/5 disabled:opacity-40"
                >
                  <span>▶</span> Start focus
                </button>
              ) : (
                <>
                  {timer.isRunning ? (
                    <button
                      onClick={handlePause}
                      className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-full px-8 py-4 flex items-center gap-2 text-base font-semibold transition-all shadow-2xs"
                    >
                      <span>❚❚</span> Pause
                    </button>
                  ) : (
                    <button
                      onClick={handleResume}
                      className="bg-black hover:bg-black/90 text-white rounded-full px-10 py-4 flex items-center gap-2 text-base font-semibold transition-all shadow-md shadow-black/5"
                    >
                      <span>▶</span> Resume
                    </button>
                  )}
                  <button
                    onClick={handleReset}
                    className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-full px-8 py-4 flex items-center gap-2 text-base font-semibold transition-all shadow-2xs"
                  >
                    <span>↻</span> Reset
                  </button>
                </>
              )}
            </div>

            {/* Completion message */}
            {completionMsg && (
              <div className="mt-6 border border-emerald-100 bg-emerald-50/50 text-emerald-800 text-sm px-5 py-3 rounded-xl text-center max-w-sm animate-slide-up font-medium">
                ✓ {completionMsg}
              </div>
            )}
          </div>

          {/* Study Streams grid card */}
          <div className="w-full space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-slate-800 text-sm font-bold tracking-tight flex items-center gap-1.5">
                <span>📹</span> Study Streams
              </h3>
              <span className="text-xs text-slate-400 font-semibold font-mono">
                {1 + Object.keys(peerStreams).length} sharing
              </span>
            </div>

            {/* Video grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Local camera view */}
              <div className="relative rounded-2xl overflow-hidden bg-slate-50 border border-slate-200/60 aspect-video shadow-2xs flex flex-col items-center justify-center">
                {localStream && cameraOn ? (
                  <Video stream={localStream} muted name="You" />
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
                      <svg viewBox="0 0 24 24" className="w-6 h-6 fill-none stroke-current stroke-2">
                        <path d="M23 7l-7 5 7 5V7z" />
                        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    </div>
                    <span className="text-xs font-semibold text-slate-400">Camera off</span>
                  </>
                )}
                <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-xs px-2.5 py-1 rounded-lg text-xs font-semibold text-white">
                  You
                </div>
                {localStream && (
                  <div className="absolute top-3 right-3 flex gap-1.5">
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs ${micOn ? 'bg-black/60 text-white font-semibold' : 'bg-red-500/80 text-white font-semibold'}`}>
                      {micOn ? '🎙️' : '🔇'}
                    </span>
                  </div>
                )}
              </div>

              {/* Remote streams */}
              {Object.entries(peerStreams).map(([socketId, peer]) => (
                <div key={socketId} className="relative rounded-2xl overflow-hidden bg-slate-50 border border-slate-200/60 aspect-video shadow-2xs">
                  <Video stream={peer.stream} muted={false} name={peer.name} />
                </div>
              ))}
            </div>

            {/* Media togglers */}
            <div className="flex gap-2 w-full max-w-sm mx-auto pt-2">
              <button
                onClick={handleToggleCamera}
                className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 shadow-3xs ${
                  cameraOn ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{cameraOn ? '📹 Camera On' : '📷 Camera Off'}</span>
              </button>
              <button
                onClick={handleToggleMic}
                className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 shadow-3xs ${
                  micOn ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{micOn ? '🎙️ Mic On' : '🔇 Mic Off'}</span>
              </button>
            </div>
            {mediaError && <p className="text-rose text-center text-xs font-medium mt-1">{mediaError}</p>}
          </div>

        </section>

        {/* Right: presence sidebar */}
        <aside className="lg:w-[360px] space-y-4 shrink-0">
          
          {/* Live in Room Card */}
          <div className="card p-5 bg-white flex flex-col gap-4">
            <div>
              <h3 className="text-slate-800 text-sm font-bold tracking-tight flex items-center gap-1.5">
                <span>👥</span> Live in room
              </h3>
              <p className="text-xs text-slate-400 font-semibold mt-0.5">{presence.length} studying together</p>
            </div>

            <div className="space-y-2.5">
              {/* My own card */}
              {myPresence && (
                <PresenceCard
                  member={{ ...myPresence, status: timer.isRunning ? 'focusing' : timer.isPaused ? 'idle' : myPresence.status }}
                  isMe
                />
              )}

              {/* Others */}
              {others.map(member => (
                <PresenceCard key={member.userId} member={member} isMe={false} />
              ))}

              {others.length === 0 && (
                <div className="text-center py-4 border border-dashed border-slate-200 rounded-xl bg-slate-50">
                  <p className="text-slate-400 text-xs italic">You are the only one in the room.</p>
                </div>
              )}
            </div>
          </div>

          {/* Ambient sound */}
          <AmbientPlayer defaultSound={room?.ambientSound || 'none'} />
        </aside>
      </main>
    </div>
  );
}

function Video({ stream, muted, name }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);

  return (
    <div className="w-full h-full relative">
      <video ref={ref} autoPlay playsInline muted={muted} className="w-full h-full object-cover" />
      <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-xs px-2.5 py-1 rounded-lg text-[10px] font-bold text-white">
        {name}
      </div>
    </div>
  );
}
