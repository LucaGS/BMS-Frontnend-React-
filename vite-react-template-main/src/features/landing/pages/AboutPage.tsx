import React from 'react';
import { translate as t } from '@/shared/i18n';

const AboutPage: React.FC = () => (
  <section className="py-5">
    <h1 className="h2 mb-3">{t('Über diese Anwendung')}</h1>
    <p className="text-muted">
      {t('Dieses Portal unterstützt Sie bei der Pflege und Verwaltung städtischer Bäume und Grünflächen.')}
    </p>
  </section>
);

export default AboutPage;

