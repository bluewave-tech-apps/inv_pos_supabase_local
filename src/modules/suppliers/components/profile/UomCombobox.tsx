import React, { useState, useMemo } from 'react';
import { Check, ChevronDown, Layers, Scale, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

export interface UomItem {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  categoryName: string;
  isBaseUnit: boolean;
  factorToBase: string;
}

interface UomComboboxProps {
  uoms: UomItem[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export const UomCombobox: React.FC<UomComboboxProps> = ({
  uoms,
  value,
  onChange,
  placeholder = 'Select Purchasing Unit (UOM)...',
  disabled = false,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Selected UOM
  const selectedUom = useMemo(() => {
    return uoms.find((u) => u.id === value);
  }, [uoms, value]);

  // Unique categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    uoms.forEach((u) => {
      if (u.categoryName) set.add(u.categoryName);
    });
    return Array.from(set).sort();
  }, [uoms]);

  // Filtered list
  const filteredUoms = useMemo(() => {
    let list = uoms;

    if (selectedCategory !== 'ALL') {
      list = list.filter((u) => u.categoryName === selectedCategory);
    }

    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.code.toLowerCase().includes(q) ||
          (u.symbol && u.symbol.toLowerCase().includes(q)) ||
          u.categoryName.toLowerCase().includes(q)
      );
    }

    return list;
  }, [uoms, selectedCategory, search]);

  const handleSelect = (uomId: string) => {
    onChange(uomId);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            'w-full justify-between text-left font-normal h-9 px-3 text-xs bg-background border-input hover:bg-muted/50 transition-colors',
            !selectedUom && 'text-muted-foreground',
            disabled && 'opacity-50 cursor-not-allowed',
            className
          )}
        >
          <div className="flex items-center gap-2 truncate">
            <Scale className="h-3.5 w-3.5 text-primary shrink-0 opacity-70" />
            {selectedUom ? (
              <span className="truncate font-medium text-foreground">
                {selectedUom.name} <span className="font-mono text-muted-foreground">({selectedUom.code})</span>
                {selectedUom.symbol && (
                  <span className="text-[10px] ml-1 text-muted-foreground font-mono">[{selectedUom.symbol}]</span>
                )}
                <span className="ml-2 text-[10px] px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                  {selectedUom.categoryName}
                </span>
              </span>
            ) : (
              <span>{placeholder}</span>
            )}
          </div>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-60" />
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[380px] p-0" align="start">
        {/* Search Header */}
        <div className="p-2.5 border-b space-y-2 bg-muted/20">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by UOM name, code, or symbol..."
              className="pl-8 h-8 text-xs bg-background"
              autoFocus
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px] scrollbar-thin">
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={cn(
                'px-2 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap transition-colors border',
                selectedCategory === 'ALL'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background hover:bg-muted text-muted-foreground border-border'
              )}
            >
              All ({uoms.length})
            </button>
            {categories.map((cat) => {
              const count = uoms.filter((u) => u.categoryName === cat).length;
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap transition-colors border',
                    isSelected
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background hover:bg-muted text-muted-foreground border-border'
                  )}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* UOM List */}
        <div className="max-h-60 overflow-y-auto divide-y divide-border/40 p-1">
          {filteredUoms.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              No matching units of measure found.
            </div>
          ) : (
            filteredUoms.map((u) => {
              const isSelected = u.id === value;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleSelect(u.id)}
                  className={cn(
                    'w-full text-left p-2 rounded-sm flex items-center justify-between text-xs transition-colors hover:bg-muted/70',
                    isSelected && 'bg-primary/10 text-primary font-medium'
                  )}
                >
                  <div className="space-y-0.5 min-w-0 pr-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium text-foreground">{u.name}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">({u.code})</span>
                      {u.symbol && (
                        <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                          [{u.symbol}]
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="font-medium">{u.categoryName}</span>
                      <span>•</span>
                      {u.isBaseUnit ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Base Unit
                        </span>
                      ) : (
                        <span className="font-mono">
                          factor: {parseFloat(u.factorToBase) === 1 ? '1' : u.factorToBase} to base
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-1">
                    {isSelected && <Check className="h-3.5 w-3.5 text-primary font-bold" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

