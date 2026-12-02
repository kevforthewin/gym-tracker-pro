import { NavLink, useLocation } from 'react-router-dom';
import { ClipboardList, Dumbbell, History, TrendingUp, UserRound } from 'lucide-react';

const items = [
  { to: '/', label: 'Training', icon: Dumbbell, match: (p: string) => p === '/' || p.startsWith('/session') },
  { to: '/progress', label: 'Fortschritt', icon: TrendingUp, match: (p: string) => p.startsWith('/progress') },
  { to: '/history', label: 'Verlauf', icon: History, match: (p: string) => p.startsWith('/history') },
  { to: '/plan', label: 'Plan', icon: ClipboardList, match: (p: string) => p.startsWith('/plan') || p.startsWith('/gyms') || p.startsWith('/profile/plan') },
  { to: '/profile', label: 'Profil', icon: UserRound, match: (p: string) => p.startsWith('/profile') && !p.startsWith('/profile/plan') },
];

/** Schwebende Navigationsleiste in Pillenform */
export function BottomNav() {
  const { pathname } = useLocation();
  if (/^\/session\/[^/]+$/.test(pathname) || pathname.startsWith('/dev') || pathname === '/setup' || pathname === '/exercises/cleanup') return null; // im laufenden Training ausblenden
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
      <ul className="pointer-events-auto mx-auto flex max-w-md rounded-full border border-white/10 bg-slate-900/85 p-1 shadow-2xl backdrop-blur-xl">
        {items.map((i) => {
          const active = i.match(pathname);
          return (
            <li key={i.to} className="flex-1">
              <NavLink
                to={i.to}
                className={`flex flex-col items-center rounded-full py-1.5 text-[10px] font-medium ${active ? 'bg-slate-700/80 text-white' : 'text-slate-500'}`}
              >
                <i.icon size={21} strokeWidth={active ? 2.2 : 1.8} className="mb-0.5" aria-hidden />
                {i.label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
