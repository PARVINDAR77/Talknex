'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function RegisterRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'register');
    router.replace(`/login?${params.toString()}`);
  }, [router, searchParams]);

  return (
    <div className="min-h-screen bg-[#8E82F0] text-[#17132A] flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-9 h-9 border-[3px] border-[#F3EEE4] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-semibold text-[#F3EEE4]">Opening workspace setup...</p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#8E82F0] flex items-center justify-center">
          <div className="w-9 h-9 border-[3px] border-[#F3EEE4] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <RegisterRedirect />
    </Suspense>
  );
}
