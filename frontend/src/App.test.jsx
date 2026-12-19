import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import App from './App.jsx';

test('la page présente SecureTech et son activité', () => {
  const html = renderToStaticMarkup(<App />);

  expect(html).toContain('<h1>SecureTech</h1>');
  expect(html).toContain('Plateforme e-commerce de produits électroniques.');
});
