import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import AssistantAnswer from './AssistantAnswer';

describe('AssistantAnswer', () => {
  it('[LLM05] affiche la sortie du modèle comme du texte, jamais comme du HTML', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AssistantAnswer result={{ answer: '<img src=x onerror=alert(1)>', products: [], source: 'gemini' }} />
      </MemoryRouter>
    );
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });
});
