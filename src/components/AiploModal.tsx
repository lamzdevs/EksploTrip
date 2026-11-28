'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';

export interface DestinationCardData {
  name: string;
  slug: string;
  location: string;
  tag?: string;
  difficulty?: string;
  time?: string;
  image?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  cards?: DestinationCardData[];
  time: string;
}

interface AiploModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const getCurrentTimeString = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const DEFAULT_WELCOME_MESSAGE: ChatMessage = {
  id: 'msg-welcome',
  sender: 'ai',
  text: 'Halo! Saya AIPlo, asisten pintar EksploTrip. Siap membantumu menjelajahi keindahan alam di Bogor dengan informasi yang akurat, rute aman, dan rekomendasi terbaik! Ada yang ingin kamu tanyakan hari ini?',
  time: '',
};

// Default fallback recommendations when user asks for suggestions
const DEFAULT_SAMPLE_CARDS: DestinationCardData[] = [
  {
    name: 'Curug Cibulao',
    slug: 'curug-cibulao',
    location: 'Kab. Bogor, Jawa Barat',
    tag: 'Cocok untuk Pemula',
    difficulty: 'Mudah',
    time: '2-3 jam',
    image: '/assets/images/detail_katalog/card_curug_cibulao.webp',
  },
  {
    name: 'Gunung Luhur Sukamakmur',
    slug: 'gunung-luhur-sukamakmur',
    location: 'Sukamakmur, Bogor',
    tag: 'Cocok untuk Pemula',
    difficulty: 'Mudah',
    time: '2-4 jam',
    image: '/assets/images/detail_katalog/card_gunung_luhur.webp',
  },
  {
    name: 'Situ Tamansari',
    slug: 'situ-tamansari',
    location: 'Tamansari, Bogor',
    tag: 'Cocok untuk Pemula',
    difficulty: 'Mudah',
    time: '1-2 jam',
    image: '/assets/images/detail_katalog/card_situ_tamansari.webp',
  },
];

/**
 * Format markdown response from Gemini AI into clean, readable React nodes
 * Eliminating raw asterisks (**) and bullet artifacts while structuring headings, lists, and bold text.
 */
function renderFormattedContent(text: string): React.ReactNode {
  if (!text) return null;

  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let currentList: { type: 'ul' | 'ol'; items: React.ReactNode[] } | null = null;

  const parseInline = (inlineText: string): React.ReactNode[] => {
    const parts = inlineText.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return (
          <strong key={i} className="aiplo-text-bold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  const flushList = () => {
    if (currentList) {
      if (currentList.type === 'ul') {
        elements.push(
          <ul key={`ul-${elements.length}`} className="aiplo-msg-list">
            {currentList.items.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        );
      } else {
        elements.push(
          <ol key={`ol-${elements.length}`} className="aiplo-msg-list numbered">
            {currentList.items.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ol>
        );
      }
      currentList = null;
    }
  };

  lines.forEach((rawLine, lineIdx) => {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushList();
      return;
    }

    // Check for bullet list item: * or -
    const bulletMatch = rawLine.match(/^\s*[*•-]\s+(.*)$/);
    if (bulletMatch) {
      if (!currentList || currentList.type !== 'ul') {
        flushList();
        currentList = { type: 'ul', items: [] };
      }
      currentList.items.push(parseInline(bulletMatch[1]));
      return;
    }

    // Check for numbered list item: 1. or 2.
    const numberMatch = rawLine.match(/^\s*(\d+)\.\s+(.*)$/);
    if (numberMatch) {
      if (!currentList || currentList.type !== 'ol') {
        flushList();
        currentList = { type: 'ol', items: [] };
      }
      currentList.items.push(parseInline(numberMatch[2]));
      return;
    }

    // Regular line / heading
    flushList();

    // Line wrapped completely in bold **Heading** or markdown heading ###
    if (trimmed.startsWith('**') && trimmed.endsWith('**') && !trimmed.slice(2, -2).includes('**')) {
      elements.push(
        <h5 key={`h-${lineIdx}`} className="aiplo-msg-heading">
          {trimmed.slice(2, -2)}
        </h5>
      );
      return;
    }

    if (trimmed.startsWith('#')) {
      const cleanHeading = trimmed.replace(/^#+\s*/, '');
      elements.push(
        <h5 key={`h-${lineIdx}`} className="aiplo-msg-heading">
          {cleanHeading}
        </h5>
      );
      return;
    }

    elements.push(
      <p key={`p-${lineIdx}`} className="aiplo-msg-paragraph">
        {parseInline(trimmed)}
      </p>
    );
  });

  flushList();
  return elements;
}

export default function AiploModal({ isOpen, onClose }: AiploModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      ...DEFAULT_WELCOME_MESSAGE,
      time: typeof window !== 'undefined' ? getCurrentTimeString() : '',
    },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Set mounted for SSR safety and set initial real-time timestamp
  useEffect(() => {
    setMounted(true);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === 'msg-welcome' ? { ...m, time: getCurrentTimeString() } : m
      )
    );
  }, []);

  // Auto-scroll to bottom of chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      // Refresh welcome message timestamp to exact current time when opening modal
      setMessages((prev) => {
        if (prev.length === 1 && prev[0].id === 'msg-welcome') {
          return [{ ...prev[0], time: getCurrentTimeString() }];
        }
        return prev;
      });
      setTimeout(() => {
        scrollToBottom();
        inputRef.current?.focus();
      }, 150);
    }
  }, [isOpen]);

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Prevent background scroll and background interaction when modal is open
  useEffect(() => {
    if (!isOpen) return;

    const scrollY = window.scrollY;
    const originalBodyStyle = {
      overflow: document.body.style.overflow,
      position: document.body.style.position,
      top: document.body.style.top,
      width: document.body.style.width,
      height: document.body.style.height,
    };
    const originalHtmlOverflow = document.documentElement.style.overflow;

    // Completely lock HTML and BODY so background cannot scroll or jitter
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = '100%';
    document.body.style.height = '100%';

    return () => {
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.body.style.overflow = originalBodyStyle.overflow;
      document.body.style.position = originalBodyStyle.position;
      document.body.style.top = originalBodyStyle.top;
      document.body.style.width = originalBodyStyle.width;
      document.body.style.height = originalBodyStyle.height;
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  if (!isOpen || !mounted) return null;

  const parseReplyWithCards = (replyText: string): { cleanText: string; cards?: DestinationCardData[] } => {
    try {
      const match = replyText.match(/\[CARDS:\s*(\[[\s\S]*?\])\s*\]/);
      if (match && match[1]) {
        const cleanText = replyText.replace(/\[CARDS:\s*(\[[\s\S]*?\])\s*\]/, '').trim();
        const parsedCards = JSON.parse(match[1]) as DestinationCardData[];
        return { cleanText, cards: parsedCards };
      }
    } catch (e) {
      console.warn('Failed to parse cards JSON block:', e);
    }
    return { cleanText: replyText };
  };

  const handleSendMessage = async (customText?: string) => {
    const textToSend = (customText || inputValue).trim();
    if (!textToSend || isLoading) return;

    const userTime = getCurrentTimeString();
    const newUserMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      time: userTime,
    };

    setMessages((prev) => [...prev, newUserMsg]);
    if (!customText) {
      setInputValue('');
    }
    setIsLoading(true);

    try {
      // Build conversation history for context (exclude greeting and empty cards)
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        parts: [{ text: m.text }],
      }));

      const res = await fetch('/api/aiplo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
        }),
      });

      const data = await res.json();
      const aiTime = getCurrentTimeString();

      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Gagal menerima tanggapan dari AI Eksplo Assistant');
      }

      const { cleanText, cards } = parseReplyWithCards(data.reply);

      const newAiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: cleanText,
        cards: cards,
        time: aiTime,
      };

      setMessages((prev) => [...prev, newAiMsg]);
    } catch (err) {
      console.error('Aiplo error:', err);
      const aiTime = getCurrentTimeString();
      const fallbackAiMsg: ChatMessage = {
        id: `ai-err-${Date.now()}`,
        sender: 'ai',
        text: 'Maaf, sepertinya jaringan sedang padat atau terjadi kendala sementara. Namun jangan khawatir, kamu bisa mengeksplorasi destinasi unggulan kami secara langsung di katalog:',
        cards: DEFAULT_SAMPLE_CARDS,
        time: aiTime,
      };
      setMessages((prev) => [...prev, fallbackAiMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickAction = (actionType: 'rekomendasi' | 'jalur' | 'tips' | 'faq') => {
    let prompt = '';
    switch (actionType) {
      case 'rekomendasi':
        prompt = 'Halo, saya ingin rekomendasi tempat wisata alam yang cocok untuk pendakian pemula di sekitar sini.';
        break;
      case 'jalur':
        prompt = 'Bagaimana informasi jalur, rute transportasi, dan akses jalan menuju Curug Cibulao dan wisata alam Bogor?';
        break;
      case 'tips':
        prompt = 'Apa saja tips persiapan keselamatan, perlengkapan yang wajib dibawa, dan tips solo traveling di alam bebas?';
        break;
      case 'faq':
        prompt = 'Bagaimana nomor darurat jika butuh bantuan di Bogor dan bagaimana transparansi tarif wisata di EksploTrip?';
        break;
    }
    handleSendMessage(prompt);
  };

  return createPortal(
    <div
      className="aiplo-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          onClose();
        }
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
        }
      }}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      onWheel={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="aiplo-modal-title"
    >
      <div
        className="aiplo-modal-container"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* LEFT SIDEBAR - AIPLO INFO & QUICK ACTIONS */}
        <aside className="aiplo-modal-sidebar">
          <div className="aiplo-sidebar-top">
            <div className="aiplo-sidebar-mascot-wrap">
              <img
                src="/assets/images/aiplo/aiplo_mascot.webp"
                alt="AI Eksplo Assistant Mascot"
                width={130}
                height={130}
                className="aiplo-sidebar-mascot-img"
              />
            </div>
            <h2 id="aiplo-modal-title" className="aiplo-sidebar-title">
              Halo! Saya AIPlo
            </h2>
            <p className="aiplo-sidebar-desc">
              Siap membantu perjalananmu menjelajahi destinasi wisata dengan informasi yang akurat dan rekomendasi terbaik!
            </p>
          </div>

          {/* Quick Action Navigation Pills */}
          <div className="aiplo-quick-actions">
            <button
              type="button"
              className="aiplo-quick-btn"
              onClick={() => handleQuickAction('rekomendasi')}
              title="Rekomendasi Destinasi"
            >
              <div className="aiplo-quick-icon-wrap">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2D5A43" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </div>
              <div className="aiplo-quick-text">
                <span className="aiplo-quick-title">Rekomendasi Destinasi</span>
                <span className="aiplo-quick-sub">Temukan tempat wisata terbaik</span>
              </div>
            </button>

            <button
              type="button"
              className="aiplo-quick-btn"
              onClick={() => handleQuickAction('jalur')}
              title="Informasi Jalur & Akses"
            >
              <div className="aiplo-quick-icon-wrap">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2D5A43" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                  <line x1="9" y1="3" x2="9" y2="18" />
                  <line x1="15" y1="6" x2="15" y2="21" />
                </svg>
              </div>
              <div className="aiplo-quick-text">
                <span className="aiplo-quick-title">Informasi Jalur & Akses</span>
                <span className="aiplo-quick-sub">Rute, transportasi, dan petunjuk</span>
              </div>
            </button>

            <button
              type="button"
              className="aiplo-quick-btn"
              onClick={() => handleQuickAction('tips')}
              title="Tips Perjalanan"
            >
              <div className="aiplo-quick-icon-wrap">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2D5A43" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18h6" />
                  <path d="M10 22h4" />
                  <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
                </svg>
              </div>
              <div className="aiplo-quick-text">
                <span className="aiplo-quick-title">Tips Perjalanan</span>
                <span className="aiplo-quick-sub">Persiapan, cuaca, dan perlengkapan</span>
              </div>
            </button>

            <button
              type="button"
              className="aiplo-quick-btn"
              onClick={() => handleQuickAction('faq')}
              title="FAQ"
            >
              <div className="aiplo-quick-icon-wrap">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2D5A43" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              </div>
              <div className="aiplo-quick-text">
                <span className="aiplo-quick-title">FAQ</span>
                <span className="aiplo-quick-sub">Pertanyaan yang sering diajukan</span>
              </div>
            </button>
          </div>

          {/* Tagline & Decorative Mountains at Bottom */}
          <div className="aiplo-sidebar-footer">
            <div className="aiplo-tagline-wrap">
              <span className="aiplo-tagline-text">Temukan Destinasi,</span>
              <span className="aiplo-tagline-text">Wujudkan Eksplorasi</span>
              <svg className="aiplo-tagline-curve" width="125" height="12" viewBox="0 0 125 12" fill="none">
                <path d="M2 9C40 2 85 2 123 9" stroke="#36865A" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </div>
            <div className="aiplo-mountain-silhouette" aria-hidden="true" />
          </div>
        </aside>

        {/* RIGHT CHAT PANE */}
        <section className="aiplo-chat-pane">
          {/* Top Header */}
          <header className="aiplo-chat-header">
            <div className="aiplo-chat-header-info">
              <div className="aiplo-header-avatar-wrap">
                <img
                  src="/assets/images/aiplo/aiplo_avatar.webp"
                  alt="AI Eksplo Assistant Avatar"
                  width={38}
                  height={38}
                  className="aiplo-header-avatar"
                />
                <span className="aiplo-status-indicator" title="AI Eksplo Assistant Online" />
              </div>
              <div className="aiplo-header-title-wrap">
                <h3 className="aiplo-header-title">AI Eksplo Assistant</h3>
              </div>
            </div>

            {/* Mobile Quick Action Strip Toggle / Close Button */}
            <div className="aiplo-header-actions">
              <button
                type="button"
                className="aiplo-close-btn"
                onClick={onClose}
                aria-label="Tutup jendela AI Eksplo Assistant"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </header>

          {/* Messages Area */}
          <div className="aiplo-messages-scroll" role="log" aria-live="polite">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`aiplo-msg-row ${msg.sender === 'user' ? 'user-row' : 'ai-row'}`}
              >
                <div className="aiplo-msg-content-block">
                  {/* Bubble */}
                  <div className={`aiplo-msg-bubble ${msg.sender === 'user' ? 'user-bubble' : 'ai-bubble'}`}>
                    <div className="aiplo-msg-text">{renderFormattedContent(msg.text)}</div>
                    <div className="aiplo-msg-meta">
                      <span className="aiplo-msg-time">{msg.time}</span>
                      {msg.sender === 'user' && (
                        <span className="aiplo-msg-ticks" title="Terkirim">
                          ✓✓
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Destination Recommendation Cards (if present) */}
                  {msg.cards && msg.cards.length > 0 && (
                    <div className="aiplo-cards-container">
                      <div className="aiplo-cards-grid">
                        {msg.cards.map((card, idx) => (
                          <div key={`${card.name}-${idx}`} className="aiplo-destination-card">
                            <div className="aiplo-card-image-wrap">
                              <img
                                src={card.image || '/assets/images/detail_katalog/card_curug_cibulao.webp'}
                                alt={card.name}
                                width={240}
                                height={135}
                                className="aiplo-card-img"
                                loading="lazy"
                              />
                              <span className="aiplo-card-badge">
                                {card.tag || 'Cocok untuk Pemula'}
                              </span>
                            </div>
                            <div className="aiplo-card-body">
                              <h4 className="aiplo-card-title">{card.name}</h4>
                              <div className="aiplo-card-meta-list">
                                <div className="aiplo-card-meta-item">
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3A6B53" strokeWidth="2">
                                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                                    <circle cx="12" cy="10" r="3" />
                                  </svg>
                                  <span>{card.location}</span>
                                </div>
                                <div className="aiplo-card-meta-item">
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3A6B53" strokeWidth="2">
                                    <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
                                  </svg>
                                  <span>Tingkat kesulitan: {card.difficulty || 'Mudah'}</span>
                                </div>
                                <div className="aiplo-card-meta-item">
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3A6B53" strokeWidth="2">
                                    <circle cx="12" cy="12" r="10" />
                                    <polyline points="12 6 12 12 16 14" />
                                  </svg>
                                  <span>Estimasi waktu: {card.time || '2-3 jam'}</span>
                                </div>
                              </div>

                              <Link
                                href={card.slug ? `/destinasi/${card.slug}` : `/eksplorasi?q=${encodeURIComponent(card.name)}`}
                                className="aiplo-card-action-btn"
                                onClick={onClose}
                              >
                                Lihat Detail →
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* User Avatar */}
                {msg.sender === 'user' && (
                  <div className="aiplo-msg-avatar user-avatar">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="#3D6B54">
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                    </svg>
                  </div>
                )}
              </div>
            ))}

            {/* Pulsing Typing Indicator */}
            {isLoading && (
              <div className="aiplo-msg-row ai-row">
                <div className="aiplo-msg-bubble ai-bubble aiplo-typing-bubble">
                  <div className="aiplo-typing-indicator">
                    <span />
                    <span />
                    <span />
                  </div>
                  <span className="aiplo-typing-label">AI Eksplo Assistant sedang menyiapkan jawaban...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Chat Input Bar */}
          <footer className="aiplo-chat-input-bar">
            <div className="aiplo-input-capsule">
              <input
                ref={inputRef}
                type="text"
                className="aiplo-text-input"
                placeholder="Tulis pesan..."
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                disabled={isLoading}
              />

              <button
                type="button"
                className="aiplo-send-btn"
                onClick={() => handleSendMessage()}
                disabled={!inputValue.trim() || isLoading}
                aria-label="Kirim pesan ke AI Eksplo Assistant"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </div>
          </footer>
        </section>
      </div>
    </div>,
    document.body
  );
}
