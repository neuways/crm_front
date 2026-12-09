import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Phone } from 'lucide-react';
import { resolveLeadContactLinks } from '../../utils/phone.js';

export interface LeadMobileContactActionsProps {
  displayMobile?: string | null;
  rawMobile?: string | null;
  normalizedMobile?: string | null;
  leadName?: string;
  className?: string;
  triggerClassName?: string;
  defaultOpen?: boolean;
}

const POPOVER_WIDTH_PX = 188;
const ESTIMATED_POPOVER_HEIGHT_PX = 112;

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    <path d="M9.5 9.2c.2-.4.4-.4.6-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4 0 .6l-.4.5c-.1.1-.2.3-.1.5.4.8 1.2 1.6 2 2 .2.1.4 0 .5-.1l.5-.4c.2-.1.4-.1.6 0l1.6.7c.3.1.4.3.4.5v.5c0 .2 0 .4-.4.6-.5.3-1.4.5-2.4.2-1.7-.5-3.9-2.2-5-4.3-.4-.9-.2-1.8.2-2.4z" />
  </svg>
);

export const LeadMobileContactActions: React.FC<LeadMobileContactActionsProps> = ({
  displayMobile,
  rawMobile,
  normalizedMobile,
  leadName,
  className = '',
  triggerClassName = '',
  defaultOpen = false,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const contactLinks = useMemo(
    () => resolveLeadContactLinks(normalizedMobile, rawMobile, displayMobile),
    [normalizedMobile, rawMobile, displayMobile]
  );

  const visibleLabel = (displayMobile || rawMobile || normalizedMobile || '').trim() || 'N/A';

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || typeof document === 'undefined') return;

    const updatePosition = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuRect = menuRef.current?.getBoundingClientRect();
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const edgePad = 12;

      const measuredWidth = menuRect?.width || Math.min(POPOVER_WIDTH_PX, Math.max(140, viewportW - edgePad * 2));
      const measuredHeight = menuRect?.height || ESTIMATED_POPOVER_HEIGHT_PX;

      const openUpward =
        rect.bottom + measuredHeight + edgePad > viewportH &&
        rect.top > measuredHeight + edgePad;
      const rawTop = openUpward
        ? rect.top - measuredHeight - 6
        : rect.bottom + 6;
      const maxTop = Math.max(8, viewportH - measuredHeight - 8);
      const top = Math.min(Math.max(8, rawTop), maxTop);

      const maxLeft = Math.max(edgePad, viewportW - measuredWidth - edgePad);
      const left = Math.min(Math.max(edgePad, rect.left), maxLeft);
      setCoords({ top, left });
    };

    updatePosition();
    const rafId = typeof window.requestAnimationFrame === 'function'
      ? window.requestAnimationFrame(updatePosition)
      : null;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) || menuRef.current?.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = (e?: Event) => {
      if (e?.target instanceof Node && menuRef.current?.contains(e.target)) {
        return;
      }
      setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen]);

  const popoverContent = isOpen ? (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Contact actions for ${leadName || visibleLabel}`}
      data-testid="lead-mobile-contact-popover"
      style={
        typeof document !== 'undefined'
          ? {
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${POPOVER_WIDTH_PX}px`,
              maxWidth: 'calc(100vw - 24px)',
            }
          : undefined
      }
      className="z-[80] rounded-xl bg-white border border-edge shadow-dropdown p-1.5 text-xs animate-in fade-in zoom-in-95 duration-100"
    >
      {contactLinks.isValid && contactLinks.telHref && contactLinks.whatsappHref ? (
        <div className="flex flex-col gap-1">
          <a
            href={contactLinks.telHref}
            role="menuitem"
            data-testid="lead-contact-call-action"
            onClick={() => setIsOpen(false)}
            className="min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg font-semibold text-content-primary hover:bg-blue-50 hover:text-brand-primary transition-colors cursor-pointer"
          >
            <span className="w-6 h-6 rounded-md bg-blue-50 text-brand-primary flex items-center justify-center shrink-0">
              <Phone className="w-3.5 h-3.5" />
            </span>
            <span>Call</span>
          </a>

          <a
            href={contactLinks.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            data-testid="lead-contact-whatsapp-action"
            onClick={() => setIsOpen(false)}
            className="min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg font-semibold text-content-primary hover:bg-emerald-50 hover:text-emerald-700 transition-colors cursor-pointer"
          >
            <span className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <WhatsAppIcon className="w-3.5 h-3.5" />
            </span>
            <span>WhatsApp</span>
          </a>
        </div>
      ) : (
        <div
          data-testid="lead-contact-unavailable"
          className="flex items-start gap-2 px-2.5 py-2 text-[11px] text-content-muted"
        >
          <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
          <span>Valid phone number is unavailable for calling or WhatsApp.</span>
        </div>
      )}
    </div>
  ) : null;

  return (
    <span className={`relative inline-flex items-center ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        data-testid="lead-mobile-contact-trigger"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Contact options for ${visibleLabel}`}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className={`font-mono text-xs text-content-secondary hover:text-brand-primary hover:underline focus:outline-none focus:text-brand-primary cursor-pointer text-left ${triggerClassName}`}
      >
        {visibleLabel}
      </button>

      {popoverContent &&
        (typeof document !== 'undefined' && document.body
          ? createPortal(popoverContent, document.body)
          : popoverContent)}
    </span>
  );
};
