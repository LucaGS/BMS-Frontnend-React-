import React from 'react';
import { Link } from 'react-router-dom';

/** Zurück-Link oben auf Detailseiten: nennt immer die übergeordnete Seite ("‹ Stadtpark Nord"). */
const PageBackLink: React.FC<{ to: string; label: string; state?: unknown }> = ({ to, label, state }) => (
  <Link to={to} state={state} className="app-back-link">
    <span aria-hidden="true">‹ </span>
    {label}
  </Link>
);

export default PageBackLink;
