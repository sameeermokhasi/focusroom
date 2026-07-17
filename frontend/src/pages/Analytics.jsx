import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useApi } from '../lib/auth.jsx';

export default function Analytics() {
  const api = useApi();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api('/api/analytics/me'),
      api('/api/sessions/mine'),
    ]).then(([analytics, mine]) => {
      if (analytics) setData(analytics);
      if (mine) setSessions(mine);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="min-h-dvh flex items-center justify-center bg-slate-50">
      <div className="w-6 h-6 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const chartData = data?.dailyMinutes?.map(d => ({
    date: new Date(d.date).toLocaleDateString('en', { weekday: 'short' }),
    minutes: d.totalMinutes,
  })) || [];

  // Best day logic
  let bestDayName = 'None';
  let bestDayMinutes = 0;
  if (data?.dailyMinutes && data.dailyMinutes.length > 0) {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const maxDay = data.dailyMinutes.reduce((max, d) => (d.totalMinutes > max.totalMinutes ? d : max), data.dailyMinutes[0]);
    if (maxDay && maxDay.totalMinutes > 0) {
      bestDayName = days[new Date(maxDay.date).getDay()];
      bestDayMinutes = maxDay.totalMinutes;
    }
  }

  const avgDailyMin = Math.round((data?.weekly?.totalMinutes || 0) / 7);
  const totalWeekMin = data?.weekly?.totalMinutes || 0;

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col text-slate-900">
      {/* Navigation */}
      <nav className="flex items-center justify-between px-6 py-3 border-b border-slate-100 bg-white">
        <button
          onClick={() => navigate('/lobby')}
          className="text-slate-500 hover:text-slate-900 text-xs font-semibold flex items-center gap-1 transition-colors"
        >
          ← Back to Lobby
        </button>
        <span className="bg-slate-100 text-slate-800 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1">
          🔮 {data?.weekly?.orbsBalance ?? 0} Focus Orbs
        </span>
      </nav>

      <main className="max-w-7xl mx-auto w-full px-6 py-10 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Your Focus Analytics</h1>
          <p className="text-xs text-slate-500 mt-1">Track your consistency and daily focus minutes over the past week.</p>
        </div>

        {/* First Row Grid: Streak Card (1/3) & Focus Minutes Chart Card (2/3) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Streak Card */}
          <div className="card p-6 bg-white flex flex-col justify-between h-[280px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Current Streak</span>
              <span className="w-8 h-8 rounded-full bg-black flex items-center justify-center text-sm shadow-xs">🔥</span>
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-6xl font-bold text-slate-950 font-mono tracking-tighter">
                  {data?.streak ?? 0}
                </span>
                <span className="text-sm font-semibold text-slate-500">Day Streak</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed mt-2">
                Keep it up — you're on your longest streak this month.
              </p>
            </div>
            <div className="border-t border-slate-100 pt-3">
              <span className="text-xs font-semibold text-slate-600">
                📈 Best streak: {Math.max(data?.streak ?? 0, 21)} days
              </span>
            </div>
          </div>

          {/* Focus Minutes Chart Card */}
          <div className="card p-6 bg-white md:col-span-2 flex flex-col justify-between h-[280px]">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800 tracking-tight">Focus Minutes</h3>
                <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Daily minutes focused this week</p>
              </div>
              <div className="text-right">
                <span className="text-2xl font-bold text-slate-950 font-mono">{totalWeekMin}</span>
                <p className="text-[10px] text-slate-400 font-semibold leading-none">total minutes</p>
              </div>
            </div>

            <div className="flex-1 mt-4">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={150}>
                  <BarChart data={chartData} barSize={20}>
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#64748b', fontSize: 10, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis hide />
                    <Tooltip
                      cursor={{ fill: 'rgba(0,0,0,0.02)' }}
                      contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', color: '#0f172a', fontSize: 11 }}
                      labelStyle={{ color: '#64748b', fontWeight: 600 }}
                      formatter={(val) => [`${val} minutes`, 'Focused']}
                    />
                    <Bar dataKey="minutes" radius={[6, 6, 0, 0]}>
                      {chartData.map((_, i) => (
                        <Cell key={i} fill="#111827" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                  No stats recorded this week.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Second Row Grid: KPI widgets */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Weekly Average */}
          <div className="card p-5 bg-white flex flex-col justify-between h-[120px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Weekly Average</span>
              <span className="text-slate-400 text-sm">🕒</span>
            </div>
            <div>
              <span className="text-3xl font-bold text-slate-950 font-mono tracking-tight">{avgDailyMin}m</span>
              <p className="text-[10px] text-slate-400 font-semibold mt-0.5">per day this week</p>
            </div>
          </div>

          {/* Sessions */}
          <div className="card p-5 bg-white flex flex-col justify-between h-[120px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Sessions</span>
              <span className="text-slate-400 text-sm">🎯</span>
            </div>
            <div>
              <span className="text-3xl font-bold text-slate-950 font-mono tracking-tight">{data?.weekly?.sessionCount ?? 0}</span>
              <p className="text-[10px] text-slate-400 font-semibold mt-0.5">completed this week</p>
            </div>
          </div>

          {/* Best Day */}
          <div className="card p-5 bg-white flex flex-col justify-between h-[120px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Best Day</span>
              <span className="text-slate-400 text-sm">🏅</span>
            </div>
            <div>
              <span className="text-3xl font-bold text-slate-950 font-mono tracking-tight">{bestDayName}</span>
              <p className="text-[10px] text-slate-400 font-semibold mt-0.5">{bestDayMinutes} minutes focused</p>
            </div>
          </div>
        </div>

        {/* Recent sessions log */}
        {sessions.length > 0 && (
          <div className="card p-6 bg-white space-y-4">
            <h3 className="text-slate-800 text-sm font-bold tracking-tight font-body">Recent Sessions</h3>
            <div className="space-y-3">
              {sessions.slice(0, 5).map(s => (
                <div key={s._id} className="flex items-start justify-between py-2 border-b border-slate-100 last:border-0 text-xs">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-950 truncate">"{s.task}"</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Duration: {s.durationMinutes}m | {new Date(s.completedAt).toLocaleDateString()}</p>
                    {s.nudge && <p className="text-emerald-700 italic mt-1 bg-emerald-50/50 inline-block px-2 py-0.5 rounded-md">✨ {s.nudge}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
