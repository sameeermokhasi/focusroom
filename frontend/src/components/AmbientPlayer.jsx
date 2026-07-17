import { useEffect, useRef, useState } from 'react';

// Using freely licensed ambient sounds from a CDN
const SOUND_URLS = {
  rain: 'https://assets.mixkit.co/active_storage/sfx/2515/2515-preview.mp3',
  cafe: 'https://assets.mixkit.co/active_storage/sfx/2580/2580-preview.mp3',
  forest: 'https://assets.mixkit.co/active_storage/sfx/2519/2519-preview.mp3',
  lofi: 'https://assets.mixkit.co/active_storage/sfx/2599/2599-preview.mp3',
  binaural: 'https://assets.mixkit.co/active_storage/sfx/2042/2042-preview.mp3',
  'brown-noise': 'https://assets.mixkit.co/active_storage/sfx/2566/2566-preview.mp3',
  'cyberpunk-rain': 'https://assets.mixkit.co/active_storage/sfx/2433/2433-preview.mp3',
  'space-nebula': 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
};

const SOUND_DETAILS = {
  rain: { icon: '🌧', label: 'Rain' },
  cafe: { icon: '☕', label: 'Café' },
  forest: { icon: '🌲', label: 'Forest' },
  lofi: { icon: '🎵', label: 'Lo-fi' },
  binaural: { icon: '🧠', label: 'Binaural' },
  'brown-noise': { icon: '🟤', label: 'Brown' },
  'cyberpunk-rain': { icon: '🏙', label: 'Cyber' },
  'space-nebula': { icon: '🌌', label: 'Nebula' }
};

export default function AmbientPlayer({ defaultSound = 'none' }) {
  const audioRef = useRef(null);
  const [active, setActive] = useState(defaultSound);
  const [volume, setVolume] = useState(0.3);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (active === 'none' || !SOUND_URLS[active]) {
      audioRef.current?.pause();
      return;
    }
    if (!audioRef.current) audioRef.current = new Audio();
    const audio = audioRef.current;
    audio.src = SOUND_URLS[active];
    audio.loop = true;
    audio.volume = volume;
    audio.play().catch(() => setError(true));
    return () => audio.pause();
  }, [active]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  return (
    <div className="card p-5 bg-white flex flex-col gap-4">
      <div>
        <h3 className="text-slate-800 text-sm font-bold tracking-tight flex items-center gap-1.5">
          <span>🎵</span> Ambient Sound
        </h3>
      </div>
      
      <div className="grid grid-cols-4 gap-2">
        {Object.entries(SOUND_DETAILS).map(([key, details]) => (
          <button
            key={key}
            onClick={() => {
              if (active === key) {
                setActive('none');
              } else {
                setActive(key);
                setError(false);
              }
            }}
            className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 shadow-3xs transition-all duration-200 ${
              active === key
                ? 'bg-slate-900 border-slate-900 text-white scale-[1.03]'
                : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'
            }`}
          >
            <span className="text-base">{details.icon}</span>
            <span className="text-[10px] font-semibold tracking-tight">{details.label}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <span className="text-slate-400 text-sm">🔊</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={volume}
          onChange={e => setVolume(parseFloat(e.target.value))}
          className="flex-1 accent-black h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer"
        />
        {error && <span className="text-red-500 text-[10px] font-medium">Failed</span>}
      </div>
    </div>
  );
}
