import { NavLink } from 'react-router-dom';

const tabs = [
  { to: '/', label: 'Home' },
  { to: '/groups', label: 'Groups' },
  { to: '/stats', label: 'Stats' },
];

export function BottomNav() {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-[#0F1115]/95 backdrop-blur-md"
    >
      <div className="mx-auto grid max-w-md grid-cols-3 px-3 pb-[env(safe-area-inset-bottom)]">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.to === '/'}
            className={({ isActive }) =>
              `flex min-h-[52px] items-center justify-center text-sm font-semibold transition-colors ${
                isActive ? 'text-[#3DDC97]' : 'text-[#8A93A6] hover:text-[#F5F7FA]'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
