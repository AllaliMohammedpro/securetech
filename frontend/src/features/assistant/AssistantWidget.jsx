import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MessageCircle, X, Send, RotateCcw, Bot } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { askAssistant } from '../../services/assistantApi';
import { apiErrorMessage } from '../../utils/format';
import AssistantAnswer from './AssistantAnswer';
import './assistant.css';

const SUGGESTIONS = [
  'Un smartphone 5G à moins de 5000 MAD',
  'Un ordinateur portable pour étudiant',
  'Une imprimante pas chère',
];
const HINT_KEY = 'securetech-assistant-hint';

/** Widget de conseil produits : bulle flottante + fenêtre de discussion (la conversation reste en mémoire, jamais stockée). */
export const AssistantWidget = () => {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const requestId = useRef(0);
  const nextId = useRef(1);

  // Petite bulle d'invitation, montrée une seule fois par session.
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(HINT_KEY) === '1'; } catch { /* stockage indisponible */ }
    if (seen) return undefined;
    const t = setTimeout(() => setHint(true), 1800);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, loading, open]);

  useEffect(() => {
    if (open && isAuthenticated && inputRef.current) inputRef.current.focus();
  }, [open, isAuthenticated]);

  const dismissHint = () => {
    setHint(false);
    try { sessionStorage.setItem(HINT_KEY, '1'); } catch { /* stockage indisponible */ }
  };

  const openChat = () => {
    dismissHint();
    setOpen(true);
  };

  const send = async (raw) => {
    const text = raw.trim();
    if (!text || loading || !isAuthenticated) return;
    const myRequest = ++requestId.current;
    setMessages((m) => [...m, { id: nextId.current++, role: 'user', text }]);
    setInput('');
    setLoading(true);
    let reply;
    try {
      reply = { id: nextId.current++, role: 'bot', result: await askAssistant(text) };
    } catch (err) {
      reply = { id: nextId.current++, role: 'bot', error: apiErrorMessage(err, "L'assistant est momentanément indisponible.") };
    }
    if (myRequest !== requestId.current) return; // conversation réinitialisée entre-temps
    setMessages((m) => [...m, reply]);
    setLoading(false);
  };

  const reset = () => {
    requestId.current++;
    setMessages([]);
    setLoading(false);
    setInput('');
    if (inputRef.current) inputRef.current.focus();
  };

  const onSubmit = (e) => {
    e.preventDefault();
    send(input);
  };

  // Pas d'assistant dans l'espace d'administration.
  if (pathname.startsWith('/admin')) return null;

  if (!open) {
    return (
      <div className="assistant-launcher">
        {hint && (
          <div className="assistant-hint" role="note">
            <button type="button" onClick={openChat} className="assistant-hint-text">
              Besoin d'un conseil ? <strong>Demandez au conseiller IA</strong>
            </button>
            <button type="button" onClick={dismissHint} className="assistant-hint-close" aria-label="Fermer l'invitation">
              <X size={14} />
            </button>
          </div>
        )}
        <button type="button" className="assistant-toggle" onClick={openChat} aria-label="Ouvrir le conseiller IA">
          <MessageCircle size={28} />
          <span className="assistant-toggle-dot" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <section
      className="assistant-panel"
      aria-label="Conseiller produits"
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
    >
      <header className="assistant-head">
        <span className="assistant-avatar" aria-hidden="true"><Bot size={20} /></span>
        <div className="assistant-head-text">
          <strong>Conseiller SecureTech</strong>
          <span><i className="assistant-online" /> Assistant IA · en ligne</span>
        </div>
        <button type="button" onClick={reset} aria-label="Nouvelle conversation" title="Nouvelle conversation" disabled={messages.length === 0}>
          <RotateCcw size={16} />
        </button>
        <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" title="Fermer">
          <X size={18} />
        </button>
      </header>

      <div className="assistant-messages" ref={listRef} role="log" aria-live="polite">
        <div className="assistant-msg assistant-msg-bot">
          <p>Bonjour ! Je suis le conseiller SecureTech. Dites-moi ce que vous cherchez (type de produit, marque, budget) et je vous propose une sélection du catalogue.</p>
        </div>

        {!isAuthenticated && (
          <div className="assistant-msg assistant-msg-bot">
            <p><Link to="/login">Connectez-vous</Link> pour discuter avec le conseiller.</p>
          </div>
        )}

        {isAuthenticated && messages.length === 0 && (
          <div className="assistant-suggestions">
            {SUGGESTIONS.map((s) => (
              <button type="button" key={s} onClick={() => send(s)} disabled={loading}>{s}</button>
            ))}
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`assistant-msg ${m.role === 'user' ? 'assistant-msg-user' : 'assistant-msg-bot'}`}>
            {m.role === 'user' && <p>{m.text}</p>}
            {m.role === 'bot' && m.result && <AssistantAnswer result={m.result} />}
            {m.role === 'bot' && m.error && <p className="assistant-error" role="alert">{m.error}</p>}
          </div>
        ))}

        {loading && (
          <div className="assistant-msg assistant-msg-bot assistant-typing" aria-label="Le conseiller écrit">
            <span /><span /><span />
          </div>
        )}
      </div>

      <form className="assistant-form" onSubmit={onSubmit}>
        <div className="assistant-input-row">
          <input
            ref={inputRef}
            type="text"
            maxLength={300}
            placeholder={isAuthenticated ? 'Écrivez votre question…' : 'Connexion requise'}
            aria-label="Votre question"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={!isAuthenticated}
          />
          <button type="submit" disabled={loading || !input.trim() || !isAuthenticated} aria-label="Envoyer">
            <Send size={18} />
          </button>
        </div>
        <small>L'IA peut se tromper : vérifiez la fiche produit. N'indiquez aucune donnée personnelle.</small>
      </form>
    </section>
  );
};

export default AssistantWidget;
