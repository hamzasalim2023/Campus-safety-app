"use client";
/** Desktop backdrop that centers the phone and leaves room for the presenter panel. */
export function Stage({ children, side }: { children: React.ReactNode; side?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-start justify-center gap-8 px-4 py-6">
      <div className="flex flex-col items-center gap-3">
        {children}
        <p className="text-xs text-navy-700">CS 487 Team Ruth · Class prototype · Simulated conditions</p>
      </div>
      {side}
    </div>
  );
}
