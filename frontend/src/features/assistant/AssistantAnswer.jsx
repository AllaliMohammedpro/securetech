import React from 'react';
import { Link } from 'react-router-dom';
import { formatMAD } from '../../utils/format';

/** Réponse de l'assistant : texte brut uniquement (sortie du modèle non fiable, OWASP LLM05). */
export const AssistantAnswer = ({ result }) => (
  <div className="assistant-answer">
    <p>{result.answer}</p>
    {result.products.length > 0 && (
      <ul className="assistant-products">
        {result.products.map((p) => (
          <li key={p.id}>
            <Link to={`/products/${p.id}`} className="assistant-product">
              <span className="assistant-product-thumb">
                {p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null}
              </span>
              <span className="assistant-product-info">
                <span className="assistant-product-name">{p.name}</span>
                <span className="assistant-product-price">{formatMAD(p.price)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    )}
    <small>{result.source === 'gemini' ? 'Réponse générée par IA' : 'Sélection automatique du catalogue'}</small>
  </div>
);

export default AssistantAnswer;
