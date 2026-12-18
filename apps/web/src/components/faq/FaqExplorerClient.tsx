'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { FaqModel } from '@talknex/shared';

function cleanCopy(val: string | null | undefined): string {
  return String(val || '')
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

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
                  ? 'bg-[#111114] text-white'
                  : 'bg-white border border-[#DFD9CE] text-[#4B4742] hover:text-[#141311]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-[#736E66] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions..."
            className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#DFD9CE] text-sm text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-[#E4DFD5] text-center text-sm text-[#4B4742]">
          No published questions match your filter.
        </div>
      ) : (
        <div className="divide-y divide-[#E4DFD5] border border-[#E4DFD5] bg-white rounded-2xl px-6">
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
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#6D28D9] block mb-1">
                      {item.category}
                    </span>
                    <span
                      className={`text-base font-semibold transition-colors ${
                        isOpen ? 'text-[#6D28D9]' : 'text-[#141311] group-hover:text-[#6D28D9]'
                      }`}
                    >
                      {cleanCopy(item.question)}
                    </span>
                  </div>
                  <span
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                      isOpen
                        ? 'bg-[#111114] border-[#141311] text-white'
                        : 'bg-[#F5F4F0] border-[#DFD9CE] text-[#4B4742]'
                    }`}
                  >
                    <Plus className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-45' : ''}`} />
                  </span>
                </button>
                {isOpen && (
                  <p className="pt-3.5 pr-8 text-sm text-[#4B4742] leading-relaxed animate-editorial-in">
                    {cleanCopy(item.answer)}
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
