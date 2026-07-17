function Avatar({ name, size = 'md' }) {
  const initials = name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const colors = ['bg-violet-bright', 'bg-mint-dim', 'bg-rose', 'bg-amber', 'bg-indigo'];
  const color = colors[(name?.charCodeAt(0) || 0) % colors.length];
  const sz = size === 'sm' ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm';
  return (
    <div className={`${sz} ${color} rounded-full flex items-center justify-center font-medium text-white shrink-0`}>
      {initials}
    </div>
  );
}

export default function PresenceCard({ member, isMe }) {
  const ringClass =
    member.status === 'focusing' ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-white' :
    member.status === 'break' ? 'ring-2 ring-amber-500 ring-offset-2 ring-offset-white' :
    '';

  // Determine status description line
  let descLine = member.task || 'Idle';
  if (member.status === 'break') {
    descLine = member.task ? `On break — ${member.task}` : 'On break';
  }

  return (
    <div className={`p-3 bg-white border border-slate-100 shadow-3xs rounded-xl flex items-center gap-3 transition-all duration-300 ${isMe ? 'border-slate-800' : ''}`}>
      <div className={`rounded-full shrink-0 ${ringClass}`}>
        <Avatar name={member.name} size="sm" />
      </div>
      <div className="flex-grow min-w-0">
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-bold text-slate-800 truncate">
            {member.name} {isMe && <span className="text-slate-400 font-medium text-[10px]">(you)</span>}
          </span>
          <span className="text-[11px] font-bold text-slate-900 shrink-0 flex items-center gap-0.5">
            🔮 {member.focusOrbs || 0}
          </span>
        </div>
        <p className="text-[10px] text-slate-500 truncate mt-0.5">
          {descLine}
        </p>
      </div>
    </div>
  );
}
