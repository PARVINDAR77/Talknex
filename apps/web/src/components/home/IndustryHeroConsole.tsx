'use client';

import React from 'react';
import {
  Volume2,
  PhoneCall,
  Calendar,
  Clock,
  GraduationCap,
  ShoppingBag,
  Car
} from 'lucide-react';

interface IndustryHeroConsoleProps {
  industrySlug: string;
  industryName: string;
}

const WAVE_BARS = [24, 44, 62, 34, 54, 72, 32, 48, 66, 36];

export function IndustryHeroConsole({
  industrySlug,
  industryName
}: IndustryHeroConsoleProps) {
  const renderIndustryDetails = () => {
    switch (industrySlug) {
      case 'real-estate':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-white/[0.08]">
              <span className="text-[#7E7E92]">Incoming Portal Lead</span>
              <span className="font-bold text-[#F5F5F7] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span>Rakesh Sharma (99acres)</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Project Interest</span>
                <span className="font-bold text-[#F5F5F7] text-xs mt-0.5 block">Skyline Crest — 3 BHK</span>
              </div>
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Budget Qualified</span>
                <span className="font-bold text-[#B06EFF] text-xs mt-0.5 block tabular-nums">₹1.4 Cr – ₹1.8 Cr</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#10B981] font-semibold">
                <Calendar className="w-4 h-4 shrink-0" />
                <span>Site Visit Booked: Saturday, 11:30 AM</span>
              </div>
              <span className="text-[10px] font-bold text-[#050507] bg-[#10B981] px-2.5 py-0.5 rounded-full shrink-0">
                Confirmed
              </span>
            </div>
          </div>
        );

      case 'healthcare':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-white/[0.08]">
              <span className="text-[#7E7E92]">Patient Appointment Dispatch</span>
              <span className="font-bold text-[#F5F5F7] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span>Meera Joshi (Outpatient)</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Consulting Doctor</span>
                <span className="font-bold text-[#F5F5F7] text-xs mt-0.5 block">Dr. Ananya Sen, MD</span>
              </div>
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Reminder Status</span>
                <span className="font-bold text-[#B06EFF] text-xs mt-0.5 block">Confirmed via Call</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#10B981] font-semibold">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Reminder Delivered in Hindi: Tomorrow 10:00 AM</span>
              </div>
              <span className="text-[10px] font-bold text-[#050507] bg-[#10B981] px-2.5 py-0.5 rounded-full shrink-0">
                Verified
              </span>
            </div>
          </div>
        );

      case 'education':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-white/[0.08]">
              <span className="text-[#7E7E92]">Admissions Counseling Call</span>
              <span className="font-bold text-[#F5F5F7] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span>Aakash Mehta (Applicant)</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Program Selected</span>
                <span className="font-bold text-[#F5F5F7] text-xs mt-0.5 block">B.Tech Computer Science</span>
              </div>
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Eligibility Status</span>
                <span className="font-bold text-[#B06EFF] text-xs mt-0.5 block">Merit Verified</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#963DFF]/15 border border-[#963DFF]/35 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#B06EFF] font-semibold">
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Counselor Slot: Today 4:00 PM Confirmed</span>
              </div>
              <span className="text-[10px] font-bold text-white bg-[#963DFF] px-2.5 py-0.5 rounded-full shrink-0">
                Synced
              </span>
            </div>
          </div>
        );

      case 'ecommerce':
      case 'e-commerce':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-white/[0.08]">
              <span className="text-[#7E7E92]">COD Order Confirmation</span>
              <span className="font-bold text-[#F5F5F7] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span>Order #EN-98214 (Pooja Verma)</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">PIN &amp; Landmark</span>
                <span className="font-bold text-[#F5F5F7] text-xs mt-0.5 block">400051 Mumbai Verified</span>
              </div>
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Return Risk Score</span>
                <span className="font-bold text-[#10B981] text-xs mt-0.5 block">Low (Safe to Dispatch)</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#10B981] font-semibold">
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>Approved for Same-Day Dispatch</span>
              </div>
              <span className="text-[10px] font-bold text-[#050507] bg-[#10B981] px-2.5 py-0.5 rounded-full shrink-0">
                Confirmed
              </span>
            </div>
          </div>
        );

      case 'automotive':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-white/[0.08]">
              <span className="text-[#7E7E92]">Test Drive Scheduling Call</span>
              <span className="font-bold text-[#F5F5F7] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span>Vikram Malhotra</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Vehicle Model</span>
                <span className="font-bold text-[#F5F5F7] text-xs mt-0.5 block">Nexon EV (Empowered+)</span>
              </div>
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Preference</span>
                <span className="font-bold text-[#B06EFF] text-xs mt-0.5 block">Home Test Drive</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#963DFF]/15 border border-[#963DFF]/35 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#B06EFF] font-semibold">
                <Car className="w-4 h-4 shrink-0" />
                <span>Sunday 10:00 AM · Sales Advisor Assigned</span>
              </div>
              <span className="text-[10px] font-bold text-white bg-[#963DFF] px-2.5 py-0.5 rounded-full shrink-0">
                Booked
              </span>
            </div>
          </div>
        );

      default:
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-white/[0.08]">
              <span className="text-[#7E7E92]">Automated Voice &amp; Chat Workflow</span>
              <span className="font-bold text-[#F5F5F7] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span>{industryName} Playbook</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Response Mode</span>
                <span className="font-bold text-[#B06EFF] text-xs mt-0.5 block">Natural Turn-Taking</span>
              </div>
              <div className="bg-[#050507] border border-white/[0.08] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">Follow-Up</span>
                <span className="font-bold text-[#F5F5F7] text-xs mt-0.5 block">WhatsApp Permission Call</span>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto rounded-3xl bg-[#111118] border border-white/[0.12] p-6 shadow-obsidian-lg text-left">
      <div className="flex items-center justify-between pb-4 border-b border-white/[0.08] mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#963DFF]/15 border border-[#963DFF]/35 flex items-center justify-center text-[#B06EFF]">
            <PhoneCall className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#F5F5F7] tracking-wide uppercase">
              {industryName} AI Agent
            </h3>
            <p className="text-[11px] text-[#7E7E92]">
              Phone, WhatsApp &amp; Website · Hindi, Gujarati &amp; English
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-[#10B981]/15 border border-[#10B981]/35 px-2.5 py-1 rounded-full text-[10px] font-bold text-[#10B981]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
          <span>Live Call Sample</span>
        </div>
      </div>

      {renderIndustryDetails()}

      <div className="mt-4 pt-4 border-t border-white/[0.08] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#B4B4C2]">
          <Volume2 className="w-4 h-4 text-[#B06EFF]" />
          <span className="font-medium">Natural Bilingual Audio</span>
        </div>

        <div className="flex items-center gap-1 h-7" aria-hidden="true">
          {WAVE_BARS.map((pct, i) => (
            <span
              key={i}
              style={{
                height: `${Math.round((pct / 100) * 24)}px`,
                animationDelay: `${(i % 5) * 0.14}s`
              }}
              className="w-[3px] rounded-full bg-[#963DFF] acoustic-bar"
            />
          ))}
        </div>

        <span className="text-[11px] font-mono font-semibold text-[#F5F5F7]">
          Live Voice
        </span>
      </div>
    </div>
  );
}
