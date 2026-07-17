import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useApi } from '../lib/auth.jsx';

const SOUNDS = { none: '🔇', rain: '🌧', cafe: '☕', forest: '🌲', lofi: '🎵' };

export default function Lobby() {
  const { user, logout } = useAuth();
  const api = useApi();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [nudge, setNudge] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', ambientSound: 'none', isPrivate: false });
  const [activeTab, setActiveTab] = useState('rooms');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);

  useEffect(() => {
    api('/api/rooms').then(data => { if (data) setRooms(data); }).finally(() => setLoading(false));
    api('/api/sessions/nudge').then(data => { if (data?.nudge) setNudge(data.nudge); });
  }, []);

  useEffect(() => {
    if (activeTab === 'leaderboard') {
      setLeaderboardLoading(true);
      api('/api/analytics/leaderboard')
        .then(data => { if (data) setLeaderboard(data); })
        .finally(() => setLeaderboardLoading(false));
    }
  }, [activeTab]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    setSearchLoading(true);
    const delayDebounce = setTimeout(() => {
      api(`/api/rooms/search?q=${searchQuery}`)
        .then(data => { if (data) setSearchResults(data); })
        .finally(() => setSearchLoading(false));
    }, 450);

    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  async function createRoom(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    const room = await api('/api/rooms', { method: 'POST', body: JSON.stringify(form) });
    if (room) navigate(`/room/${room.slug}`);
  }

  async function quickCreateAndJoin(topic) {
    const room = await api('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({
        name: `${topic.charAt(0).toUpperCase() + topic.slice(1)} Focus Group`,
        description: `Matchmaking room for studying ${topic}`,
        ambientSound: 'none',
        isPrivate: false,
      }),
    });
    if (room) navigate(`/room/${room.slug}`);
  }

  const ROOM_EMOJIS = {
    'deep-work': '💻',
    'morning-grind': '☕',
    'study-hall': '📚',
    'creative-flow': '🎨',
    'dsa-grind-sprint': '💻',
    'react-deep-dive': '⚛️',
    'calculus-study-hall': '📐',
    'system-design': '🧠',
    'quiet-reading-room': '📚',
  };

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col text-slate-900">
      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 bg-white shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-black flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-white fill-none stroke-current stroke-2">
              <circle cx="12" cy="12" r="10" />
              <circle cx="12" cy="12" r="6" />
              <circle cx="12" cy="12" r="2" />
            </svg>
          </div>
          <span className="font-bold text-lg text-slate-900 tracking-tight">FocusRoom</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/analytics')}
            className="flex items-center gap-1.5 px-3.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors bg-white shadow-2xs text-slate-700"
          >
            📊 My Stats
          </button>
          <button
            onClick={logout}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-50 hover:text-slate-900 transition-colors text-slate-500"
          >
            Sign out [→
          </button>
        </div>
      </nav>

      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-10">
        {/* AI nudge */}
        {nudge && (
          <div className="card p-5 mb-8 border-l-4 border-emerald-500 animate-slide-up flex items-start gap-3 bg-white text-base">
            <span className="text-emerald-500 mt-0.5">✨</span>
            <p className="text-slate-700 leading-relaxed">{nudge}</p>
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-slate-200 mb-8">
          <button
            onClick={() => { setActiveTab('rooms'); setSearchQuery(''); }}
            className={`flex-1 pb-4 text-base font-bold border-b-2 transition-all flex items-center justify-center gap-1.5 ${activeTab === 'rooms'
              ? 'border-black text-slate-900'
              : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
          >
            🏠 Active Rooms
          </button>
          <button
            onClick={() => setActiveTab('leaderboard')}
            className={`flex-1 pb-4 text-base font-bold border-b-2 transition-all flex items-center justify-center gap-1.5 ${activeTab === 'leaderboard'
              ? 'border-black text-slate-900'
              : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
          >
            🔮 Leaderboard
          </button>
        </div>

        {activeTab === 'rooms' ? (
          <>
            {/* Search Input & Button Bar */}
            <div className="flex flex-col sm:flex-row gap-3 mb-8">
              <div className="relative flex-grow">
                <input
                  type="text"
                  placeholder="Search topics e.g. dsa, react"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-5 py-3.5 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-800 transition-colors pl-12 shadow-3xs"
                />
                <span className="absolute left-4 top-4 text-slate-400 text-base">🔍</span>
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 text-sm"
                  >
                    ✕
                  </button>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => searchQuery ? quickCreateAndJoin(searchQuery) : quickCreateAndJoin('focus')}
                  className="bg-white border border-slate-200 hover:bg-slate-50 text-black text-sm font-bold px-6 py-3.5 rounded-xl shadow-xs transition-colors"
                >
                  ⚡ Match & Join
                </button>
                <button
                  onClick={() => setShowCreate(true)}
                  className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-bold px-6 py-3.5 rounded-xl shadow-xs flex items-center gap-1 transition-colors"
                >
                  + New room
                </button>
              </div>
            </div>

            {/* Create room overlay modal */}
            {showCreate && (
              <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 animate-fade-in px-4">
                <div className="bg-white border border-slate-100 shadow-2xl rounded-2xl p-6 w-full max-w-md relative animate-slide-up">
                  {/* Close button */}
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 text-lg"
                  >
                    ✕
                  </button>

                  <h2 className="font-bold text-slate-950 text-lg">Create a Room</h2>
                  <p className="text-xs text-slate-500 mt-1 mb-6">Configure your focus space and invite study partners.</p>

                  <form onSubmit={createRoom} className="space-y-4">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Late Night DSA"
                        value={form.name}
                        onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-950 placeholder-slate-400 focus:outline-none focus:border-slate-800 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">Description</label>
                      <input
                        type="text"
                        placeholder="What are you focusing on?"
                        value={form.description}
                        onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                        className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-950 placeholder-slate-400 focus:outline-none focus:border-slate-800 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">Ambient sound</label>
                      <div className="flex gap-2 flex-wrap">
                        {Object.entries(SOUNDS).map(([k, icon]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setForm(f => ({ ...f, ambientSound: k }))}
                            className={`p-2.5 rounded-xl border text-sm transition-all duration-200 shadow-3xs ${form.ambientSound === k
                              ? 'bg-slate-100 border-slate-300 text-slate-900 scale-105'
                              : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300'
                              }`}
                            title={k}
                          >
                            {icon}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="checkbox"
                        id="isPrivate"
                        checked={form.isPrivate}
                        onChange={e => setForm(f => ({ ...f, isPrivate: e.target.checked }))}
                        className="rounded border-slate-300 text-slate-900 focus:ring-slate-800 w-4 h-4"
                      />
                      <label htmlFor="isPrivate" className="text-xs text-slate-700 font-medium select-none cursor-pointer">
                        Private room
                      </label>
                    </div>
                    <div className="flex gap-2 pt-4">
                      <button
                        type="submit"
                        className="w-full bg-black hover:bg-black/90 text-white font-semibold py-3 px-4 rounded-xl transition-all shadow-md shadow-black/5"
                      >
                        Submit
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Search results vs Default room list */}
            {searchQuery ? (
              <div className="space-y-6 animate-fade-in">
                <div className="card p-5 border-dashed border-slate-300 bg-white flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Want to study "{searchQuery}"?</p>
                    <p className="text-xs text-slate-500 mt-0.5">Quick-create a public study group and match with others studying this topic.</p>
                  </div>
                  <button
                    onClick={() => quickCreateAndJoin(searchQuery)}
                    className="bg-white border border-slate-200 hover:bg-slate-50 text-black text-xs font-semibold px-4 py-2.5 rounded-xl shrink-0 transition-colors"
                  >
                    ⚡ Match & Join "{searchQuery}"
                  </button>
                </div>

                {searchLoading ? (
                  <div className="flex items-center justify-center py-10">
                    <div className="w-6 h-6 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : (
                  <>
                    {/* Active matching users */}
                    <div>
                      <h3 className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-3">Live Partners Studying "{searchQuery}"</h3>
                      {searchResults?.activeMatches.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {searchResults.activeMatches.map((m, idx) => (
                            <div key={idx} className="card p-4 flex items-center justify-between hover:border-slate-300 transition-all bg-white">
                              <div className="flex items-center gap-3 min-w-0">
                                <Avatar name={m.userName} size="sm" />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 truncate">{m.userName}</p>
                                  <p className="text-xs text-slate-500 truncate">Studying: "{m.task}"</p>
                                </div>
                              </div>
                              <button
                                onClick={() => navigate(`/room/${m.roomSlug}`)}
                                className="bg-white border border-slate-200 text-[10px] font-semibold px-2.5 py-1.5 rounded-lg shrink-0 hover:border-slate-400 hover:text-slate-900 transition-colors shadow-2xs"
                              >
                                Join
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-slate-400 text-sm italic py-2">Nobody is actively working on "{searchQuery}" right now.</p>
                      )}
                    </div>

                    {/* Rooms matching topic */}
                    <div>
                      <h3 className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-3">Matching Rooms</h3>
                      {searchResults?.rooms.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {searchResults.rooms.map(room => (
                            <button
                              key={room._id || room.slug}
                              onClick={() => navigate(`/room/${room.slug}`)}
                              className="card p-4 w-full text-left hover:border-slate-300 transition-all flex items-center justify-between bg-white"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                  <span className="text-sm">{ROOM_EMOJIS[room.slug] || '🏫'}</span>
                                  <h4 className="font-semibold text-slate-900 text-sm truncate">{room.name}</h4>
                                </div>
                                {room.description && <p className="text-slate-500 text-xs truncate">{room.description}</p>}
                              </div>
                              <span className="text-slate-400 text-xs ml-2">→</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-slate-400 text-sm italic py-2">No public rooms found for "{searchQuery}".</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* Standard rooms list grid */
              loading ? (
                <div className="flex items-center justify-center py-20">
                  <div className="w-6 h-6 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-fade-in">
                  {rooms.map(room => (
                    <button
                      key={room._id || room.slug}
                      onClick={() => navigate(`/room/${room.slug}`)}
                      className="card p-6 w-full text-left hover:border-slate-300/80 hover:shadow-md transition-all duration-250 bg-white group flex flex-col justify-between h-[135px]"
                    >
                      <div className="flex items-start justify-between gap-4 w-full">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2.5 mb-1.5">
                            <span className="text-lg shrink-0">{ROOM_EMOJIS[room.slug] || '🏫'}</span>
                            <h3 className="font-extrabold text-slate-900 group-hover:text-black transition-colors truncate text-lg">
                              {room.name}
                            </h3>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {room.activeCount > 0 ? (
                            <span className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 text-sm font-mono px-3 py-1 rounded-full shrink-0 font-bold">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                              {room.activeCount}
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 bg-slate-50 text-slate-400 text-sm font-mono px-3 py-1 rounded-full shrink-0">
                              <span className="w-2 h-2 rounded-full bg-slate-300" />
                              0
                            </span>
                          )}
                        </div>
                      </div>
                      {room.description && (
                        <p className="text-slate-500 text-sm truncate w-full mt-3 border-t border-slate-100 pt-2">{room.description}</p>
                      )}
                    </button>
                  ))}
                </div>
              )
            )}
          </>
        ) : (
          /* Leaderboard Tab */
          leaderboardLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-6 h-6 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="space-y-2 animate-fade-in bg-white border border-slate-200/60 shadow-sm rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400 px-4 py-2 uppercase tracking-wider">
                <span>Rank / Student</span>
                <span>Focus Orbs earned</span>
              </div>
              {leaderboard.map((u, i) => (
                <div
                  key={u._id || i}
                  className="p-3 flex items-center justify-between hover:bg-slate-50 rounded-xl transition-colors border border-transparent hover:border-slate-100"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-mono font-bold w-6 text-slate-400 text-center">
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                    </span>
                    <Avatar name={u.name} size="sm" />
                    <span className="text-sm font-semibold text-slate-900">{u.name}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-sm font-mono font-bold text-slate-900">🔮 {u.focusOrbs || 0}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </main>
    </div>
  );
}

function Avatar({ name, size = 'md' }) {
  const initials = name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const colors = ['bg-violet-bright', 'bg-mint-dim', 'bg-rose', 'bg-amber'];
  const color = colors[(name?.charCodeAt(0) || 0) % colors.length];
  const sz = size === 'sm' ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm';
  return (
    <div className={`${sz} ${color} rounded-full flex items-center justify-center font-medium text-white shrink-0`}>
      {initials}
    </div>
  );
}
