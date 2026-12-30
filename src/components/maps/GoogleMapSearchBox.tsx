import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Loader2, MapPin, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  usePlaceSearch,
  type PlaceSelectionResolved,
} from './hooks/usePlaceSearch';
import type { PlaceSearchSuggestion } from './types';

interface GoogleMapSearchBoxProps {
  countryCode?: string | null;
  countryName?: string | null;
  allowWorldwideToggle?: boolean;
  language?: string;
  placeholder?: string;
  disabled?: boolean;
  onSelect: (resolved: PlaceSelectionResolved) => void;
  className?: string;
}

export function GoogleMapSearchBox({
  countryCode,
  countryName,
  allowWorldwideToggle = true,
  language = 'en',
  placeholder,
  disabled = false,
  onSelect,
  className,
}: GoogleMapSearchBoxProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const {
    query,
    setQuery,
    suggestions,
    isSearching,
    isResolving,
    hasSearched,
    isWorldwide,
    setIsWorldwide,
    resolveSuggestion,
    searchDirect,
    clear,
  } = usePlaceSearch({ countryCode, language });

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [suggestions]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleChooseSuggestion = async (suggestion: PlaceSearchSuggestion) => {
    setQuery(suggestion.fullText);
    setIsOpen(false);
    const resolved = await resolveSuggestion(suggestion);
    if (resolved) {
      onSelect(resolved);
    }
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      setHighlightedIndex((prev) =>
        suggestions.length === 0 ? -1 : (prev + 1) % suggestions.length,
      );
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        suggestions.length === 0
          ? -1
          : (prev - 1 + suggestions.length) % suggestions.length,
      );
      return;
    }

    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }

    if (e.key === 'Enter') {
      // Prevent enclosing <form> submission inside dialogs
      e.preventDefault();
      if (isOpen && highlightedIndex >= 0 && suggestions[highlightedIndex]) {
        await handleChooseSuggestion(suggestions[highlightedIndex]);
        return;
      }
      if (isOpen && suggestions.length > 0 && highlightedIndex === -1) {
        await handleChooseSuggestion(suggestions[0]);
        return;
      }
      const direct = await searchDirect();
      if (direct) {
        setIsOpen(false);
        onSelect(direct);
      }
    }
  };

  const showDropdown =
    isOpen &&
    !disabled &&
    query.trim().length >= 2 &&
    (isSearching || suggestions.length > 0 || hasSearched);

  const scopeLabel = isWorldwide
    ? t('maps.searchWorldwide')
    : t('maps.searchInCountry', {
        country: countryName || countryCode?.toUpperCase() || '',
      });

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            value={query}
            disabled={disabled}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder || t('maps.searchPlaceholder')}
            className="ps-9 pe-8 h-9 text-xs rounded-full"
            autoComplete="off"
          />
          {(isSearching || isResolving) ? (
            <Loader2 className="absolute end-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                clear();
                setIsOpen(false);
              }}
              aria-label={t('maps.clearSearch')}
              className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {countryCode && allowWorldwideToggle && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsWorldwide((prev) => !prev)}
            title={scopeLabel}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors cursor-pointer',
              isWorldwide
                ? 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
                : 'border-primary/30 bg-accent text-accent-foreground hover:bg-primary/15',
            )}
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span className="max-w-[95px] truncate">{scopeLabel}</span>
          </button>
        )}
      </div>

      {/* Rendered in-tree so Radix Dialog focus-trap / pointer-events never block selection */}
      {showDropdown && (
        <div
          role="listbox"
          className="absolute start-0 end-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-[14px] border border-border bg-popover/95 backdrop-blur-xl text-popover-foreground"
        >
          {isSearching && suggestions.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{t('maps.searching')}</span>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-muted-foreground">
              {t('maps.noResults')}
            </div>
          ) : (
            <ul className="divide-y divide-border/50 py-1">
              {suggestions.map((item, idx) => (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === highlightedIndex}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => void handleChooseSuggestion(item)}
                    className={cn(
                      'flex w-full items-start gap-2.5 px-3 py-2 text-start text-xs transition-colors',
                      idx === highlightedIndex
                        ? 'bg-accent text-accent-foreground'
                        : 'hover:bg-accent/60',
                    )}
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-text" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-foreground">
                        {item.primaryText}
                      </div>
                      {item.secondaryText && (
                        <div className="truncate text-[11px] text-muted-foreground">
                          {item.secondaryText}
                        </div>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
