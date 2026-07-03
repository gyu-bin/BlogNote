export function LoadingSpinner() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24">
      <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-stone-200 border-t-stone-800 dark:border-stone-700 dark:border-t-amber-500" />
      <p className="text-sm text-stone-500 dark:text-stone-400">불러오는 중...</p>
    </div>
  );
}
