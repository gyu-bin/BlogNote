import { notFound } from "next/navigation";
import type { Metadata } from "next";
import FestivalDetailView from "@/components/FestivalDetailView";
import { fetchFestivalDetail } from "@/lib/festivalDetail";

type Props = {
  params: { contentId: string };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const detail = await fetchFestivalDetail(params.contentId);
  if (!detail) return { title: "행사를 찾을 수 없음" };
  return {
    title: `${detail.title} | 행사 상세`,
    description: detail.overview.slice(0, 160),
  };
}

export default async function FestivalDetailPage({ params }: Props) {
  const detail = await fetchFestivalDetail(params.contentId);
  if (!detail) notFound();
  return <FestivalDetailView detail={detail} />;
}
