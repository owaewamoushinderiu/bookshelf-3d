import { BarChart3, BookOpen, Home, Library, User } from 'lucide-react';
import type { ComponentType } from 'react';
import type { AppTab } from '../types/book';

interface NavItem {
  id: AppTab;
  label: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  { id: 'home', label: 'Главная', icon: Home },
  { id: 'books', label: 'Книги', icon: BookOpen },
  { id: 'library', label: 'Библиотека', icon: Library },
  { id: 'stats', label: 'Статистика', icon: BarChart3 },
  { id: 'profile', label: 'Профиль', icon: User },
];

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Основная навигация"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[460px] -translate-x-1/2 border-t border-[#d9b26f]/20 bg-[#19080c]/95 backdrop-blur-md"
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
    >
      <div className="grid grid-cols-5 items-center px-1 pt-1.5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 transition-colors ${
                isActive
                  ? 'text-[#ebd19a]'
                  : 'text-[#c9b3a6]/65 hover:text-[#f0dfc9]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[#d9b26f]/18' : 'bg-transparent'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.1 : 1.7} />
              </span>
              <span
                className={`text-[10px] leading-tight tracking-wide ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
