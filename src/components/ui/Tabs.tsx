import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  defaultTabId?: string;
  ariaLabel: string;
  className?: string;
}

export function Tabs({ items, defaultTabId, ariaLabel, className = '' }: TabsProps) {
  const baseId = useId();
  const initialId = defaultTabId ?? items[0]?.id ?? '';
  const [activeId, setActiveId] = useState<string>(initialId);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (items.length === 0) {
    return null;
  }

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );

  const focusTab = (index: number) => {
    const target = items[index];
    if (!target) return;
    setActiveId(target.id);
    tabRefs.current[index]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = items.length;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusTab((index + 1) % count);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusTab((index - 1 + count) % count);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusTab(count - 1);
    }
  };

  return (
    <div className={className}>
      <div role="tablist" aria-label={ariaLabel} className="flex flex-wrap gap-2 pb-3">
        {items.map((item, index) => {
          const isSelected = index === activeIndex;
          const tabId = `${baseId}-tab-${item.id}`;
          const panelId = `${baseId}-panel-${item.id}`;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={panelId}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveId(item.id)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={`min-h-9 cursor-pointer rounded-full border-[1.5px] px-4 py-1.5 text-sm font-bold transition-colors ${
                isSelected
                  ? 'bg-teal-dark border-teal-dark text-white shadow-sm'
                  : 'bg-bg border-border text-text hover:border-teal-dark hover:text-teal-dark'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {items.map((item, index) => {
        const isSelected = index === activeIndex;
        const tabId = `${baseId}-tab-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;
        return (
          <div
            key={item.id}
            id={panelId}
            role="tabpanel"
            aria-labelledby={tabId}
            hidden={!isSelected}
            tabIndex={0}
            className="bg-card border-border rounded-[var(--radius-card)] border-[1.5px] p-4 sm:p-5"
          >
            {item.content}
          </div>
        );
      })}
    </div>
  );
}
