import React from 'react';
import { Link } from 'react-router-dom';

const steps = [
  {
    title: 'Anmelden',
    text: 'Konto anlegen oder mit Ihren Zugangsdaten einloggen.',
    action: 'Zum Login',
    to: '/login',
  },
  {
    title: 'Bäume & Grünflächen sichten',
    text: 'Listen öffnen, Details ansehen und Fotos zu jedem Baum hochladen.',
    action: 'Bäume öffnen',
    to: '/trees',
  },
  {
    title: 'Kontrolle erfassen',
    text: 'Im Baum-Detail eine Kontrolle hinzufügen: Datum, Intervall, Verkehrssicherheit, Vitalität und Schadensbewertung erfassen.',
    action: 'Zu den Kontrollen',
    to: '/inspections',
  },
];

const HomePage: React.FC = () => (
  <section>
    <header className="app-hero">
      <div className="app-eyebrow mb-2">Baumkontrolle</div>
      <h1 className="app-hero-title mb-3">Willkommen im BMS-Portal</h1>
      <p className="app-hero-lead mb-0">Verwalten Sie Bäume und Grünflächen – vom Standort bis zur nächsten Kontrolle.</p>
    </header>

    <h2 className="h6 text-muted mb-3">So geht&apos;s</h2>
    <ol className="row g-3 list-unstyled mb-5">
      {steps.map((step, index) => (
        <li key={step.title} className="col-md-4">
          <div className="card h-100">
            <div className="card-body p-4 d-flex flex-column">
              <span className="app-step-number mb-3" aria-hidden="true">
                {index + 1}
              </span>
              <h3 className="h6 mb-2">{step.title}</h3>
              <p className="text-muted small flex-grow-1 mb-3">{step.text}</p>
              <Link to={step.to} className="fw-semibold text-decoration-none small">
                {step.action} ›
              </Link>
            </div>
          </div>
        </li>
      ))}
    </ol>
  </section>
);

export default HomePage;
