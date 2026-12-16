import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { GearIcon, TreeRingsIcon } from '@/shared/ui/icons';
import { useT } from '@/shared/i18n';

type AppHeaderProps = {
  authStatus?: 'checking' | 'authenticated' | 'unauthenticated';
  onLogout?: () => void;
};

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `nav-link apple-nav-link${isActive ? ' active fw-semibold' : ''}`;

const AppHeader: React.FC<AppHeaderProps> = ({ authStatus = 'unauthenticated', onLogout }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const t = useT();
  const collapseRef = React.useRef<HTMLDivElement | null>(null);
  const togglerRef = React.useRef<HTMLButtonElement | null>(null);

  const closeNavbar = React.useCallback(() => {
    if (collapseRef.current?.classList.contains('show')) {
      togglerRef.current?.click();
    }
  }, []);

  const handleLogout = React.useCallback(() => {
    onLogout?.();
    navigate('/');
    closeNavbar();
  }, [closeNavbar, navigate, onLogout]);

  React.useEffect(() => {
    closeNavbar();
  }, [closeNavbar, location]);

  const statusLabel =
    authStatus === 'authenticated'
      ? t('Eingeloggt')
      : authStatus === 'checking'
        ? t('Sitzung wird geprüft')
        : t('Nicht eingeloggt');

  const statusClass =
    authStatus === 'authenticated'
      ? 'apple-status apple-status--authenticated'
      : authStatus === 'checking'
        ? 'apple-status apple-status--checking'
        : 'apple-status apple-status--unauthenticated';

  return (
    <nav className="navbar navbar-expand-lg site-header">
      <div className="container">
        <Link className="navbar-brand fw-semibold" to="/">
          <span className="app-brand-mark">
            <TreeRingsIcon width={18} height={18} strokeWidth={2} />
          </span>
          BMS
        </Link>
        <button
          ref={togglerRef}
          className={`navbar-toggler apple-toggler${authStatus === 'authenticated' ? ' d-none' : ''}`}
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#mainNavbar"
          aria-controls="mainNavbar"
          aria-expanded="false"
          aria-label={t('Navigation umschalten')}
        >
          <span className="navbar-toggler-icon" />
        </button>
        <div ref={collapseRef} className="collapse navbar-collapse" id="mainNavbar">
          <ul className="navbar-nav ms-auto mb-2 mb-lg-0 align-items-lg-center gap-lg-2" data-tour="nav">
            <li className="nav-item">
              <NavLink to="/" end className={navLinkClass} onClick={closeNavbar}>
                {t('Startseite')}
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink to="/trees" className={navLinkClass} onClick={closeNavbar}>
                {t('Bäume')}
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink to="/green-areas" className={navLinkClass} onClick={closeNavbar}>
                {t('Grünflächen')}
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink to="/inspections" className={navLinkClass} onClick={closeNavbar}>
                {t('Kontrollen')}
              </NavLink>
            </li>
            <li className="nav-item dropdown">
              <button
                className="nav-link apple-nav-link dropdown-toggle btn btn-link px-0"
                id="infoDropdown"
                data-bs-toggle="dropdown"
                aria-expanded="false"
                type="button"
              >
                {t('Info')}
              </button>
              <ul className="dropdown-menu apple-menu" aria-labelledby="infoDropdown">
                <li>
                  <NavLink to="/about" className="dropdown-item" onClick={closeNavbar}>
                    {t('Über uns')}
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/imprint" className="dropdown-item" onClick={closeNavbar}>
                    {t('Impressum')}
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/privacy" className="dropdown-item" onClick={closeNavbar}>
                    {t('Datenschutz')}
                  </NavLink>
                </li>
              </ul>
            </li>
            <li className="nav-item">
              <NavLink
                to="/settings"
                className={navLinkClass}
                onClick={closeNavbar}
                aria-label={t('Einstellungen')}
                title={t('Einstellungen')}
              >
                <GearIcon width={20} height={20} className="d-none d-lg-inline" />
                <span className="d-lg-none">{t('Einstellungen')}</span>
              </NavLink>
            </li>
            <li className="nav-item">
              <span className={`navbar-text small ${statusClass}`}>{statusLabel}</span>
            </li>
            {authStatus === 'authenticated' ? (
              <>
                <li className="nav-item">
                  <button
                    type="button"
                    className="nav-link apple-nav-link btn btn-link px-0"
                    onClick={handleLogout}
                  >
                    {t('Logout')}
                  </button>
                </li>
              </>
            ) : (
              <>
                <li className="nav-item">
                  <NavLink to="/login" className={navLinkClass} onClick={closeNavbar}>
                    {t('Login')}
                  </NavLink>
                </li>
                <li className="nav-item">
                  <NavLink to="/signup" className={navLinkClass} onClick={closeNavbar}>
                    {t('Registrieren')}
                  </NavLink>
                </li>
              </>
            )}
          </ul>
        </div>
      </div>
    </nav>
  );
};

export default AppHeader;
