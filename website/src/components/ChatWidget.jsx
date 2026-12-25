import { useEffect, useRef, useState } from 'react';
import { askWidget } from '../services/widgetApi.js';

const MAX_QUESTION_LENGTH = 2000;

const DEMO_REPLY_TEXT =
  'Demo response: This is a preview reply only. No backend API or RAG pipeline is connected yet.';

function formatTimestamp(date = new Date()) {
  try {
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getUniqueSources(rawSources) {
  if (!Array.isArray(rawSources)) return [];

  const unique = [];
  const seen = new Set();

  for (const item of rawSources) {
    if (!item || typeof item !== 'object') continue;

    const source =
      typeof item.source === 'string' ? item.source.trim() : '';
    if (!source) continue;

    const hasPage =
      item.page !== null &&
      item.page !== undefined &&
      String(item.page).trim() !== '' &&
      String(item.page).trim().toLowerCase() !== 'unknown';
    const page = hasPage ? item.page : null;
    const key = `${source.toLowerCase()}::${page === null ? '' : String(page).toLowerCase()}`;

    if (!seen.has(key)) {
      seen.add(key);
      unique.push({ source, page });
    }
  }

  return unique;
}

function createWelcomeMessage(isLiveMode) {
  return {
    id: 'welcome',
    role: 'assistant',
    isDemo: !isLiveMode,
    timestamp: formatTimestamp(),
    sources: [],
    text: isLiveMode
      ? 'Hi! Welcome to StudyMate. Ask me anything about the uploaded PDF documents and I will answer with source references.'
      : 'Hi! Welcome to StudyMate. Ask a question about your PDFs here to preview the chat experience. (Demo mode — no backend API is connected yet.)',
  };
}

function ChatWidget({ apiUrl = '', widgetKey = '' }) {
  const normalizedApiUrl = typeof apiUrl === 'string' ? apiUrl.trim() : '';
  const normalizedWidgetKey =
    typeof widgetKey === 'string' ? widgetKey.trim() : '';
  const isLiveMode = Boolean(normalizedApiUrl && normalizedWidgetKey);

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState(() => [
    createWelcomeMessage(isLiveMode),
  ]);

  const nextIdRef = useRef(1);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const isMountedRef = useRef(true);
  const prevLiveModeRef = useRef(isLiveMode);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Sync welcome message only if mode switches on an empty conversation.
  useEffect(() => {
    if (prevLiveModeRef.current !== isLiveMode) {
      prevLiveModeRef.current = isLiveMode;
      setMessages((prev) =>
        prev.length === 1 && prev[0].id === 'welcome'
          ? [createWelcomeMessage(isLiveMode)]
          : prev
      );
    }
  }, [isLiveMode]);

  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    inputRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Adjust textarea height cleanly up to a small maximum.
  useEffect(() => {
    const element = inputRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 96)}px`;
  }, [input, isOpen]);

  function handleToggle() {
    setIsOpen((prev) => !prev);
  }

  function handleClose() {
    setIsOpen(false);
  }

  function handleClearConversation() {
    if (isLoading) return;
    setMessages([createWelcomeMessage(isLiveMode)]);
    setInput('');
    inputRef.current?.focus();
  }

  async function submitQuestion() {
    if (isLoading) return;

    const trimmed = input.trim();
    if (!trimmed) return;

    const userMessage = {
      id: `user-${nextIdRef.current++}`,
      role: 'user',
      text: trimmed,
      timestamp: formatTimestamp(),
    };

    if (!isLiveMode) {
      const demoResponse = {
        id: `demo-${nextIdRef.current++}`,
        role: 'assistant',
        isDemo: true,
        text: DEMO_REPLY_TEXT,
        sources: [],
        timestamp: formatTimestamp(),
      };

      setMessages((prev) => [...prev, userMessage, demoResponse]);
      setInput('');
      return;
    }

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const result = await askWidget({
        apiUrl: normalizedApiUrl,
        widgetKey: normalizedWidgetKey,
        question: trimmed,
      });

      if (!isMountedRef.current) return;

      const assistantMessage = {
        id: `assistant-${nextIdRef.current++}`,
        role: 'assistant',
        isDemo: false,
        text: result.answer,
        sources: Array.isArray(result.sources) ? result.sources : [],
        timestamp: formatTimestamp(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      if (!isMountedRef.current) return;

      const errorMessage = {
        id: `error-${nextIdRef.current++}`,
        role: 'assistant',
        isError: true,
        text:
          error?.message ||
          'Unable to connect to StudyMate. Please try again.',
        sources: [],
        timestamp: formatTimestamp(),
      };

      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        setTimeout(() => {
          inputRef.current?.focus();
        }, 0);
      }
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitQuestion();
  }

  function handleTextareaKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitQuestion();
    }
  }

  const canClear = messages.length > 1 && !isLoading;
  const remainingChars = MAX_QUESTION_LENGTH - input.length;

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      {/* Chat panel */}
      {isOpen && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="StudyMate chat widget"
          className="pointer-events-auto fixed inset-x-3 bottom-3 flex h-[min(78dvh,560px)] flex-col overflow-hidden rounded-2xl border border-purple-200/80 bg-white shadow-2xl shadow-purple-900/15 sm:inset-x-auto sm:right-6 sm:bottom-24 sm:h-[540px] sm:w-[390px]"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-purple-100 bg-gradient-to-r from-purple-700 to-purple-600 px-4 py-3.5 text-white">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm font-semibold tracking-tight">
                    StudyMate
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                      isLiveMode
                        ? 'bg-emerald-400/25 text-emerald-50 ring-1 ring-emerald-200/40'
                        : 'bg-white/20 text-white'
                    }`}
                  >
                    {isLiveMode && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-emerald-300"
                        aria-hidden="true"
                      />
                    )}
                    {isLiveMode ? 'Live' : 'Demo'}
                  </span>
                </div>
                <p className="truncate text-xs text-purple-100">
                  AI PDF Assistant
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={handleClearConversation}
                disabled={!canClear}
                aria-label="Clear conversation"
                title="Clear conversation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-purple-100 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                </svg>
              </button>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close chat"
                title="Close chat"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-purple-100 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </header>

          {/* Messages area */}
          <div
            role="log"
            aria-live="polite"
            aria-busy={isLoading}
            className="flex-1 space-y-3 overflow-y-auto bg-white px-4 py-4"
          >
            {messages.map((message) => {
              const isUser = message.role === 'user';
              const isError = Boolean(message.isError);
              const sources = getUniqueSources(message.sources);

              return (
                <div
                  key={message.id}
                  className={`flex flex-col ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      isUser
                        ? 'rounded-br-sm bg-purple-600 text-white shadow-xs'
                        : isError
                          ? 'rounded-bl-sm border border-rose-200 bg-rose-50 text-rose-800'
                          : 'rounded-bl-sm border border-purple-100 bg-purple-50 text-slate-800'
                    }`}
                  >
                    {!isUser && message.isDemo && (
                      <span className="mb-1 block text-[10px] font-semibold tracking-wide text-purple-700 uppercase">
                        StudyMate &bull; Demo Mode
                      </span>
                    )}

                    {isError && (
                      <span className="mb-1 block text-[10px] font-semibold tracking-wide text-rose-700 uppercase">
                        Unable to respond
                      </span>
                    )}

                    <p className="whitespace-pre-wrap break-words">
                      {message.text}
                    </p>

                    {!isUser && !isError && sources.length > 0 && (
                      <div className="mt-2.5 border-t border-purple-200/70 pt-2">
                        <p className="mb-1.5 text-[10px] font-semibold tracking-wide text-purple-700 uppercase">
                          Sources
                        </p>
                        <ul className="space-y-1">
                          {sources.map((src) => (
                            <li
                              key={`${message.id}-src-${src.source.toLowerCase()}-${src.page ?? 'none'}`}
                              className="flex items-start justify-between gap-2 rounded-lg border border-purple-100 bg-white/90 px-2.5 py-1.5 text-[11px] text-slate-700"
                            >
                              <span
                                className="min-w-0 flex-1 break-words font-medium"
                                title={src.source}
                              >
                                {src.source}
                              </span>
                              {src.page !== null && src.page !== undefined && (
                                <span className="shrink-0 rounded-md bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
                                  Page {src.page}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {message.timestamp && (
                    <span className="mt-1 px-1 text-[10px] text-slate-400">
                      {message.timestamp}
                    </span>
                  )}
                </div>
              );
            })}

            {/* Loading / typing indicator */}
            {isLoading && (
              <div className="flex flex-col items-start">
                <div
                  role="status"
                  aria-label="Searching your documents"
                  className="inline-flex items-center gap-2.5 rounded-2xl rounded-bl-sm border border-purple-100 bg-purple-50 px-3.5 py-2.5 text-sm text-purple-800"
                >
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-500 [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-500 [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-500" />
                  </span>
                  <span className="text-xs font-medium">
                    Searching your documents...
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input footer */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 bg-white p-3"
          >
            <div className="flex items-end gap-2">
              <label htmlFor="studymate-chat-input" className="sr-only">
                Type your message
              </label>
              <textarea
                ref={inputRef}
                id="studymate-chat-input"
                rows={1}
                maxLength={MAX_QUESTION_LENGTH}
                value={input}
                disabled={isLoading}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Ask StudyMate a question..."
                autoComplete="off"
                className="max-h-24 min-h-[40px] min-w-0 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-snug text-slate-900 placeholder:text-slate-400 focus:border-purple-500 focus:bg-white focus:ring-2 focus:ring-purple-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                aria-label="Send message"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-purple-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600 disabled:cursor-not-allowed disabled:bg-purple-300"
              >
                <span className="sr-only sm:not-sr-only">
                  {isLoading ? 'Sending' : 'Send'}
                </span>
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <p className="truncate">
                {isLiveMode
                  ? 'Powered by StudyMate • Enter to send'
                  : 'Preview UI • Demo responses only'}
              </p>
              {remainingChars <= 200 && (
                <span
                  className={`shrink-0 ${
                    remainingChars <= 50 ? 'text-rose-500' : 'text-slate-400'
                  }`}
                >
                  {remainingChars} left
                </span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Floating launcher button */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isOpen ? 'Close StudyMate chat' : 'Open StudyMate chat'}
        aria-expanded={isOpen}
        className={`pointer-events-auto fixed right-5 bottom-5 h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-purple-700 text-white shadow-lg shadow-purple-700/30 transition-all hover:scale-105 hover:from-purple-700 hover:to-purple-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600 sm:right-6 sm:bottom-6 ${
          isOpen ? 'hidden sm:flex' : 'flex'
        }`}
      >
        {isOpen ? (
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        ) : (
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        )}
      </button>
    </div>
  );
}

export default ChatWidget;
