'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RegisterPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/login?tab=register');
  }, [router]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-8 h-8 border-2 border-[#D94E28] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-[#57534E]">Opening workspace setup...</p>
      </div>
    </div>
  );
}
