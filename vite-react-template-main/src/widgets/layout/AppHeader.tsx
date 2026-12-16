import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AreaIcon,
  ChecklistIcon,
  EllipsisIcon,
  HomeIcon,
  TreeIcon,
  TreeRingsIcon,
} from '@/shared/ui/icons';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `app-nav-link${isActive ? ' active' : ''}`;

const tabClass = ({ isActive }: { isActive: boolean }) => `app-tab${isActive ? ' active' : ''}`;

const sections = [
  { to: '/', label: 'Startseite', tabLabel: 'Start', Icon: HomeIcon, end: true },
  { to: '/trees', label: 'Bäume', tabLabel: 'Bäume', Icon: TreeIcon, end: false },
  { to: '/green-areas', label: 'Grünflächen', tabLabel: 'Flächen', Icon: AreaIcon, end: false },
  { to: '/inspections', label: 'Kontrollen', tabLabel: 'Kontrollen', Icon: ChecklistIcon, end: false },
];

const AppHeader: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const readHasToken = React.useCallback(
    () => typeof window !== 'undefined' && Boolean(localStorage.getItem('token')),
    []
  );
  const [hasToken, setHasToken] = React.useState<boolean>(() => readHasToken());

  const handleLogout = React.useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }
    localStorage.removeItem('token');
    setHasToken(readHasToken());
    navigate('/');
  }, [navigate, readHasToken]);

  React.useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const handleStorage = () => setHasToken(readHasToken());
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [readHasToken]);

  React.useEffect(() => {
    setHasToken(readHasToken());
  }, [location, readHasToken]);

  return (
    <>
      <header className="app-navbar">
        <div className="container d-flex align-items-center gap-3">
          <Link className="app-brand" to="/">
            <span className="app-brand-mark">
              <TreeRingsIcon width={18} height={18} strokeWidth={2} />
            </span>
            BMS
          </Link>

          <nav aria-label="Hauptnavigation" className="d-none d-lg-block mx-auto">
            <ul className="app-nav">
              {sections.map(({ to, label, end }) => (
                <li key={to}>
                  <NavLink to={to} end={end} className={navLinkClass}>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <ul className="app-nav ms-auto ms-lg-0">
            {hasToken ? (
              <>
                <li className="d-none d-lg-block">
                  <span className="app-account-status">Eingeloggt</span>
                </li>
                <li>
                  <button type="button" className="app-nav-link" onClick={handleLogout}>
                    Logout
                  </button>
                </li>
              </>
            ) : (
              <>
                <li>
                  <NavLink to="/login" className={navLinkClass}>
                    Login
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/signup" className="app-nav-link app-nav-link-cta">
                    Registrieren
                  </NavLink>
                </li>
              </>
            )}
            <li className="dropdown">
              <button
                className="app-nav-link app-more-btn px-0"
                id="infoDropdown"
                data-bs-toggle="dropdown"
                aria-expanded="false"
                aria-label="Info"
                type="button"
              >
                <EllipsisIcon width={22} height={22} />
              </button>
              <ul className="dropdown-menu dropdown-menu-end" aria-labelledby="infoDropdown">
                <li>
                  <NavLink to="/about" className="dropdown-item">
                    Über uns
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/imprint" className="dropdown-item">
                    Impressum
                  </NavLink>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </header>

      <nav className="app-tabbar" aria-label="Bereiche">
        {sections.map(({ to, tabLabel, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={tabClass}>
            <Icon />
            <span>{tabLabel}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
};

export default AppHeader;
