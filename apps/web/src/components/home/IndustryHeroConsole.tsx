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
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-[#E6E0D6]">
              <span className="text-[#78716C]">Incoming Portal Lead</span>
              <span className="font-bold text-[#141311] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#166534]" />
                <span>Rakesh Sharma (99acres)</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Project Interest</span>
                <span className="font-bold text-[#141311] text-xs mt-0.5 block">Godrej Serenity — 3 BHK</span>
              </div>
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Budget Qualified</span>
                <span className="font-bold text-[#D94E28] text-xs mt-0.5 block tabular-nums">₹1.4 Cr – ₹1.8 Cr</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#ECFDF3] border border-[#D1FAE5] text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#166534] font-semibold">
                <Calendar className="w-4 h-4 shrink-0" />
                <span>Site Visit Booked: Saturday, 11:30 AM</span>
              </div>
              <span className="text-[10px] font-bold text-white bg-[#166534] px-2.5 py-0.5 rounded-full shrink-0">
                Confirmed
              </span>
            </div>
          </div>
        );

      case 'healthcare':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-[#E6E0D6]">
              <span className="text-[#78716C]">Patient Appointment Dispatch</span>
              <span className="font-bold text-[#141311] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#166534]" />
                <span>Meera Joshi (Outpatient)</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Consulting Doctor</span>
                <span className="font-bold text-[#141311] text-xs mt-0.5 block">Dr. Ananya Sen, MD</span>
              </div>
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">No-Show Rate</span>
                <span className="font-bold text-[#D94E28] text-xs mt-0.5 block">Reduced to 4%</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#ECFDF3] border border-[#D1FAE5] text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#166534] font-semibold">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Reminder Delivered in Hindi: Tomorrow 10:00 AM</span>
              </div>
              <span className="text-[10px] font-bold text-white bg-[#166534] px-2.5 py-0.5 rounded-full shrink-0">
                Verified
              </span>
            </div>
          </div>
        );

      case 'education':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-[#E6E0D6]">
              <span className="text-[#78716C]">Admissions Counseling Call</span>
              <span className="font-bold text-[#141311] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#166534]" />
                <span>Aakash Mehta (Applicant)</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Program Selected</span>
                <span className="font-bold text-[#141311] text-xs mt-0.5 block">B.Tech Computer Science</span>
              </div>
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Scholarship Eligibility</span>
                <span className="font-bold text-[#D94E28] text-xs mt-0.5 block">40% Merit Tier</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#FDF0EC] border border-[#F5D2C5] text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#BF3F1D] font-semibold">
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Counselor Slot: Today 4:00 PM Confirmed</span>
              </div>
              <span className="text-[10px] font-bold text-white bg-[#D94E28] px-2.5 py-0.5 rounded-full shrink-0">
                Synced
              </span>
            </div>
          </div>
        );

      case 'ecommerce':
      case 'e-commerce':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-[#E6E0D6]">
              <span className="text-[#78716C]">COD Order Confirmation</span>
              <span className="font-bold text-[#141311] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#166534]" />
                <span>Order #TK-98214 (Pooja Verma)</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">PIN &amp; Landmark</span>
                <span className="font-bold text-[#141311] text-xs mt-0.5 block">400051 Mumbai Verified</span>
              </div>
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">RTO Risk Score</span>
                <span className="font-bold text-[#166534] text-xs mt-0.5 block">Low (Safe to Dispatch)</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#ECFDF3] border border-[#D1FAE5] text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#166534] font-semibold">
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>Approved for Same-Day Dispatch</span>
              </div>
              <span className="text-[10px] font-bold text-white bg-[#166534] px-2.5 py-0.5 rounded-full shrink-0">
                Confirmed
              </span>
            </div>
          </div>
        );

      case 'automotive':
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-[#E6E0D6]">
              <span className="text-[#78716C]">Test Drive Scheduling Call</span>
              <span className="font-bold text-[#141311] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#166534]" />
                <span>Vikram Malhotra</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Vehicle Model</span>
                <span className="font-bold text-[#141311] text-xs mt-0.5 block">Nexon EV (Empowered+)</span>
              </div>
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Preference</span>
                <span className="font-bold text-[#D94E28] text-xs mt-0.5 block">Home Test Drive</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#FDF0EC] border border-[#F5D2C5] text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#BF3F1D] font-semibold">
                <Car className="w-4 h-4 shrink-0" />
                <span>Sunday 10:00 AM · Sales Advisor Assigned</span>
              </div>
              <span className="text-[10px] font-bold text-white bg-[#D94E28] px-2.5 py-0.5 rounded-full shrink-0">
                Booked
              </span>
            </div>
          </div>
        );

      default:
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs pb-2.5 border-b border-[#E6E0D6]">
              <span className="text-[#78716C]">Automated Voice Workflow</span>
              <span className="font-bold text-[#141311] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#166534]" />
                <span>{industryName} Playbook</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Response Speed</span>
                <span className="font-bold text-[#D94E28] text-xs mt-0.5 block tabular-nums">420ms Natural Reply</span>
              </div>
              <div className="bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#78716C] block">Conversion Uplift</span>
                <span className="font-bold text-[#141311] text-xs mt-0.5 block tabular-nums">3.4× Faster Follow-Up</span>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto rounded-3xl bg-white border border-[#E6E0D6] p-6 shadow-paper-lg text-left">
      <div className="flex items-center justify-between pb-4 border-b border-[#E6E0D6] mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#FDF0EC] border border-[#F5D2C5] flex items-center justify-center text-[#D94E28]">
            <PhoneCall className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#141311] tracking-wide uppercase">
              {industryName} Voice Agent
            </h3>
            <p className="text-[11px] text-[#78716C]">
              Phone &amp; WhatsApp · Hindi, Gujarati &amp; English
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-[#ECFDF3] border border-[#D1FAE5] px-2.5 py-1 rounded-full text-[10px] font-bold text-[#166534]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#166534]" />
          <span>Live Call Sample</span>
        </div>
      </div>

      {renderIndustryDetails()}

      <div className="mt-4 pt-4 border-t border-[#E6E0D6] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#57534E]">
          <Volume2 className="w-4 h-4 text-[#D94E28]" />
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
              className="w-[3px] rounded-full bg-[#D94E28] acoustic-bar"
            />
          ))}
        </div>

        <span className="text-[11px] font-mono font-semibold text-[#141311] tabular-nums">
          420ms
        </span>
      </div>
    </div>
  );
}
