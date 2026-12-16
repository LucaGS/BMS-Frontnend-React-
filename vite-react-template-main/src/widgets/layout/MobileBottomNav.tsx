import React from 'react';
import { NavLink } from 'react-router-dom';
import { AreaIcon, ChecklistIcon, EllipsisIcon, HomeIcon, TreeIcon } from '@/shared/ui/icons';

const navItems = [
  { to: '/', label: 'Start', end: true, Icon: HomeIcon },
  { to: '/trees', label: 'Bäume', Icon: TreeIcon },
  { to: '/green-areas', label: 'Flächen', Icon: AreaIcon },
  { to: '/inspections', label: 'Kontrollen', Icon: ChecklistIcon },
  { to: '/about', label: 'Mehr', Icon: EllipsisIcon },
];

const createNavClass = ({ isActive }: { isActive: boolean }) =>
  `mobile-bottom-nav__link${isActive ? ' mobile-bottom-nav__link--active' : ''}`;

const MobileBottomNav: React.FC = () => (
  <nav className="mobile-bottom-nav" aria-label="Mobile Hauptnavigation">
    <ul className="mobile-bottom-nav__list">
      {navItems.map((item) => (
        <li key={item.to} className="mobile-bottom-nav__item">
          <NavLink to={item.to} end={item.end} className={createNavClass}>
            <item.Icon />
            <span>{item.label}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  </nav>
);

export default MobileBottomNav;