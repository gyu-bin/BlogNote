const REGION_COLORS: Record<string, string> = {
  서울: "from-rose-500 to-pink-600",
  부산: "from-sky-500 to-blue-600",
  대구: "from-orange-500 to-amber-600",
  인천: "from-indigo-500 to-violet-600",
  광주: "from-emerald-500 to-teal-600",
  대전: "from-cyan-500 to-sky-600",
  울산: "from-blue-500 to-indigo-600",
  세종: "from-violet-500 to-purple-600",
  경기: "from-green-500 to-emerald-600",
  강원: "from-slate-500 to-gray-600",
  충북: "from-lime-500 to-green-600",
  충남: "from-yellow-500 to-orange-500",
  전북: "from-teal-500 to-cyan-600",
  전남: "from-emerald-400 to-green-500",
  경북: "from-red-500 to-rose-600",
  경남: "from-fuchsia-500 to-pink-600",
  제주: "from-blue-400 to-teal-500",
  기타: "from-gray-400 to-slate-500",
};

export function getRegionGradient(region: string): string {
  return REGION_COLORS[region] ?? REGION_COLORS.기타;
}

export function formatMonthDay(date: string): string {
  const [, month, day] = date.split("-");
  return `${parseInt(month, 10)}월 ${parseInt(day, 10)}일`;
}
