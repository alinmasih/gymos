/**
 * Instant loading skeleton matching the ui.jsonc application shell and bento card layout.
 */
export function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen w-full flex bg-[#F5F6F8] dark:bg-[#101013] overflow-x-hidden">
      {/* Sidebar Skeleton */}
      <aside className="hidden md:flex md:w-16 lg:w-[220px] 2xl:w-[240px] shrink-0 bg-white dark:bg-[#18181C] border-r border-[#E5E7EB] dark:border-[#292930] flex-col p-3 gap-4">
        <div className="h-8 rounded-[6px] bg-[#E5E7EB] dark:bg-[#25252B] animate-pulse" />
        <div className="h-9 rounded-[6px] bg-[#F1F2F4] dark:bg-[#222228] animate-pulse" />
        <div className="space-y-2 pt-2">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-7 rounded-[6px] bg-[#F1F2F4] dark:bg-[#222228] animate-pulse"
            />
          ))}
        </div>
      </aside>

      {/* Main Column Skeleton */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-[54px] md:h-[58px] px-4 md:px-5 bg-white dark:bg-[#141417] border-b border-[#E5E7EB] dark:border-[#292930] flex items-center justify-between">
          <div className="h-5 w-32 rounded bg-[#E5E7EB] dark:bg-[#25252B] animate-pulse" />
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-[6px] bg-[#F1F2F4] dark:bg-[#222228] animate-pulse" />
            <div className="h-7 w-7 rounded-[6px] bg-[#F1F2F4] dark:bg-[#222228] animate-pulse" />
          </div>
        </div>

        <div className="p-3 md:p-4 2xl:p-6 space-y-3 max-w-[1800px] w-full mx-auto">
          <div className="flex justify-between gap-2">
            <div className="h-8 w-44 rounded-[6px] bg-[#E5E7EB] dark:bg-[#25252B] animate-pulse" />
            <div className="h-8 w-48 rounded-[6px] bg-[#F1F2F4] dark:bg-[#222228] animate-pulse hidden sm:block" />
          </div>

          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-24 rounded-[8px] border border-[#E5E7EB] dark:border-[#292930] bg-white dark:bg-[#18181C] p-3 animate-pulse"
              />
            ))}
          </div>

          <div className="h-64 rounded-[8px] border border-[#E5E7EB] dark:border-[#292930] bg-white dark:bg-[#18181C] animate-pulse" />
        </div>
      </div>
    </div>
  );
}
