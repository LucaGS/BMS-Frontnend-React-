import React from 'react';
import { Link } from 'react-router-dom';

const InspectionListPage: React.FC = () => (
  <section>
    <header className="d-flex justify-content-between align-items-end flex-wrap gap-3 mb-4">
      <div>
        <h1 className="app-page-title mb-1">Kontrollen</h1>
        <p className="text-muted mb-0">
          Kontrollen werden direkt am Baum erfasst und geöffnet.
        </p>
      </div>
      <Link to="/trees" className="btn btn-success">
        Zur Baumliste
      </Link>
    </header>
    <div className="card">
      <div className="card-body p-4">
        <h2 className="h6 mb-3">So finden Sie Kontrollen</h2>
        <ol className="mb-0 text-muted ps-3 d-grid gap-2">
          <li>Öffnen Sie die Baumliste und wählen Sie einen Baum aus.</li>
          <li>Scrollen Sie zu „Kontrollen“ und öffnen Sie die gewünschte Kontrolle.</li>
          <li>Über die Pfadnavigation oben auf jeder Detailseite springen Sie schnell zurück.</li>
        </ol>
      </div>
    </div>
  </section>
);

export default InspectionListPage;
