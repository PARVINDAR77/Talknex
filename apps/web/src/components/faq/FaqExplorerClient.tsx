'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { FaqModel } from '@talknex/shared';

export function FaqExplorerClient({ faqs }: { faqs: FaqModel[] }) {
  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const f of faqs) {
      if (f.category) set.add(f.category);
    }
    return Array.from(set);
  }, [faqs]);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(faqs[0]?.id || null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return faqs.filter((f) => {
      if (selectedCategory !== 'All' && f.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        (f.category || '').toLowerCase().includes(q)
      );
    });
  }, [faqs, selectedCategory, search]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#141311] text-[#FAF8F5]'
                  : 'bg-white border border-[#E6E0D6] text-[#57534E] hover:text-[#141311]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions..."
            className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#E6E0D6] text-sm text-[#141311] focus:outline-none focus:border-[#141311]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-[#E6E0D6] text-center text-sm text-[#57534E]">
          No published questions match your filter.
        </div>
      ) : (
        <div className="divide-y divide-[#E6E0D6] border-y border-[#E6E0D6] bg-white rounded-2xl px-6">
          {filtered.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="py-5">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
                >
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#D94E28] block mb-1">
                      {item.category}
                    </span>
                    <span
                      className={`text-base font-semibold transition-colors ${
                        isOpen ? 'text-[#D94E28]' : 'text-[#141311] group-hover:text-[#D94E28]'
                      }`}
                    >
                      {item.question}
                    </span>
                  </div>
                  <span
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                      isOpen
                        ? 'bg-[#141311] border-[#141311] text-[#FAF8F5]'
                        : 'bg-white border-[#E6E0D6] text-[#57534E]'
                    }`}
                  >
                    <Plus className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-45' : ''}`} />
                  </span>
                </button>
                {isOpen && (
                  <p className="pt-3.5 pr-8 text-sm text-[#57534E] leading-relaxed animate-editorial-in">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
