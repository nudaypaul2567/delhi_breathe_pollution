import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FlaskConical,
  BrainCircuit,
  Scale,
  Menu,
  Sun,
  Moon,
  ChevronLeft,
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Page } from './types';
import { Dashboard } from './components/Dashboard';
import { Research } from './components/Research';
import { Models } from './components/Models';
import { Policy } from './components/Policy';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const navigation = [
  { page: 'dashboard' as Page, label: 'Dashboard', icon: LayoutDashboard },
  { page: 'research' as Page, label: 'Research', icon: FlaskConical },
  { page: 'models' as Page, label: 'Models', icon: BrainCircuit },
  { page: 'policy' as Page, label: 'Policy', icon: Scale },
];

const App: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [currentPage, setCurrentPage] = useState<Page>('dashboard');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const CurrentPage = {
    dashboard: Dashboard,
    research: Research,
    models: Models,
    policy: Policy,
    features: Dashboard,
    settings: Dashboard,
  }[currentPage];

  return (
    <div className="flex h-screen overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.18),_transparent_28%),linear-gradient(160deg,_hsl(var(--background))_0%,_hsl(215_30%_92%)_100%)] text-foreground dark:bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.12),_transparent_24%),linear-gradient(160deg,_hsl(222_47%_7%)_0%,_hsl(224_37%_10%)_100%)]">
      <aside
        className={cn(
          'border-r border-border/70 bg-card/75 backdrop-blur-xl transition-all duration-300',
          isSidebarOpen ? 'w-72' : 'w-20'
        )}
      >
        <div className="flex h-20 items-center justify-between border-b border-border/70 px-5">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-700 text-sm font-black text-white shadow-lg shadow-cyan-500/30">
              DB
            </div>
            {isSidebarOpen && (
              <div>
                <div className="text-lg font-semibold tracking-tight">Delhi Breathe</div>
                <div className="text-xs text-muted-foreground">Forecast command center</div>
              </div>
            )}
          </div>
          <button
            onClick={() => setIsSidebarOpen((value) => !value)}
            className="rounded-xl border border-border/60 p-2 text-muted-foreground transition hover:border-accent/50 hover:text-accent"
          >
            {isSidebarOpen ? <ChevronLeft size={18} /> : <Menu size={18} />}
          </button>
        </div>

        <div className="flex h-[calc(100%-5rem)] flex-col justify-between p-4">
          <nav className="space-y-2">
            {navigation.map(({ page, label, icon: Icon }) => (
              <button
                key={page}
                onClick={() => setCurrentPage(page)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition',
                  currentPage === page
                    ? 'bg-gradient-to-r from-cyan-500/15 via-sky-500/10 to-transparent text-foreground shadow-lg shadow-cyan-500/10 ring-1 ring-cyan-500/20'
                    : 'text-muted-foreground hover:bg-white/40 hover:text-foreground dark:hover:bg-white/5'
                )}
              >
                <Icon size={19} />
                {isSidebarOpen && <span className="font-medium">{label}</span>}
              </button>
            ))}
          </nav>

          <button
            onClick={() => setTheme((value) => (value === 'light' ? 'dark' : 'light'))}
            className="flex items-center justify-center gap-3 rounded-2xl border border-border/60 px-4 py-3 text-sm font-medium text-muted-foreground transition hover:border-accent/50 hover:text-accent"
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            {isSidebarOpen && <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>}
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto min-h-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
          <CurrentPage />
        </div>
      </main>
    </div>
  );
};

export default App;
