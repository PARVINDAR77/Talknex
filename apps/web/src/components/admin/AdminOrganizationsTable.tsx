'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, ArrowRight } from 'lucide-react';
import { StatusPill } from './AdminPrimitives';

interface RecentOrg {
  id: string;
  name: string;
  plan: string;
  users: number;
  calls30d: number;
  status: string;
}

export function AdminOrganizationsTable({ organizations }: { organizations: RecentOrg[] }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden h-full flex flex-col">
      <div className="px-6 py-4 border-b border-[#EFECE6] flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#141311]">Customer Workspaces</h3>
          <p className="text-xs text-[#57534E] mt-0.5">Recently active tenant organizations</p>
        </div>
        <Link
          href="/admin/organizations"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#D94E28] hover:underline"
        >
          <span>View All</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {organizations.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-12 px-6 text-center">
          <Building2 className="w-6 h-6 text-[#A8A29E] mb-2" />
          <p className="text-xs font-semibold text-[#141311]">No customer workspaces yet</p>
          <p className="text-[11px] text-[#78716C] mt-1">
            Create an organization or onboard your first customer to see live activity here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                <th className="py-3 px-6 font-semibold">Workspace</th>
                <th className="py-3 px-4 font-semibold">Plan</th>
                <th className="py-3 px-4 font-semibold text-right">Members</th>
                <th className="py-3 px-4 font-semibold text-right">Calls</th>
                <th className="py-3 px-6 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {organizations.map((org) => (
                <tr key={org.id} className="hover:bg-[#FAF8F5] transition-colors">
                  <td className="py-3.5 px-6 font-semibold text-[#141311]">
                    <Link
                      href={`/admin/organizations?open=${encodeURIComponent(org.id)}`}
                      className="hover:text-[#D94E28] transition-colors"
                    >
                      {org.name}
                    </Link>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded-md bg-[#FAF8F5] border border-[#E6E2DA] text-[11px] font-medium text-[#141311]">
                      {org.plan}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right text-[#57534E] tabular-nums">{org.users}</td>
                  <td className="py-3.5 px-4 text-right font-semibold text-[#141311] tabular-nums">
                    {org.calls30d}
                  </td>
                  <td className="py-3.5 px-6 text-right">
                    <StatusPill status={org.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
