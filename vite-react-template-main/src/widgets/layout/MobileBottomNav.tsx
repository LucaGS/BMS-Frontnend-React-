import React from 'react';
import { NavLink } from 'react-router-dom';
import { useT } from '@/shared/i18n';
import { AreaIcon, ChecklistIcon, GearIcon, HomeIcon, TreeIcon } from '@/shared/ui/icons';

const navItems = [
  { to: '/', label: 'Start', end: true, Icon: HomeIcon },
  { to: '/trees', label: 'Bäume', Icon: TreeIcon },
  { to: '/green-areas', label: 'Grünflächen', Icon: AreaIcon },
  { to: '/inspections', label: 'Kontrollen', Icon: ChecklistIcon },
  { to: '/settings', label: 'Einstellungen', Icon: GearIcon },
];

const createNavClass = ({ isActive }: { isActive: boolean }) =>
  `mobile-bottom-nav__link${isActive ? ' mobile-bottom-nav__link--active' : ''}`;

const MobileBottomNav: React.FC = () => {
  const t = useT();
  return (
  <nav className="mobile-bottom-nav" data-tour="nav" aria-label={t('Mobile Hauptnavigation')}>
    <ul className="mobile-bottom-nav__list">
      {navItems.map((item) => (
        <li key={item.to} className="mobile-bottom-nav__item">
          <NavLink to={item.to} end={item.end} className={createNavClass}>
            <item.Icon />
            <span>{t(item.label)}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  </nav>
  );
};

export default MobileBottomNav;