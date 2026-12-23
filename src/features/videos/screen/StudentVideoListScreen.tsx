"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Card, Tabs, VideoCard } from "@/design-system";
import { classifyError } from "@/core/supabase/error";
import { useMyStudent } from "@/features/auth";
import { formatDuration } from "../model/videos";
import { watchedPercent } from "../model/views";
import { isNewVideo, videoSubtitle } from "../model/watch";
import { useMyVideos } from "../state/useMyVideos";
import type { MyVideo } from "../data/videos";

function VideoList({ items, now }: { items: MyVideo[]; now: Date }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((v) => (
        <li key={v.id} className="min-w-0">
          <VideoCard
            layout="row"
            href={`/s/videos/watch?id=${v.id}`}
            linkComponent={Link}
            title={v.title}
            subtitle={videoSubtitle(v)}
            duration={formatDuration(v.durationSeconds)}
            progress={watchedPercent(v.watchedSeconds, v.durationSeconds)}
            isNew={isNewVideo(v, now)}
          />
        </li>
      ))}
    </ul>
  );
}

const TABS = [
  { value: "class", label: "본수업" },
  { value: "school", label: "내신" },
] as const;
type VideoTab = (typeof TABS)[number]["value"];

export function StudentVideoListScreen() {
  const router = useRouter();
  const tab: VideoTab =
    useSearchParams().get("tab") === "school" ? "school" : "class";
  const student = useMyStudent();
  const studentId = student.data?.id ?? null;
  const videos = useMyVideos(studentId);
  const items = videos.data?.filter((v) =>
    tab === "school" ? v.school !== null : v.school === null,
  );
  const now = new Date();

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="text-h1 text-text">강의실</h1>
      <Tabs
        variant="segment"
        ariaLabel="강의 종류"
        items={TABS.map((t) => ({ value: t.value, label: t.label }))}
        value={tab}
        onChange={(next) =>
          router.replace(`/s/videos?tab=${encodeURIComponent(next)}`, {
            scroll: false,
          })
        }
      />
      <div role="tabpanel" className="flex min-w-0 flex-col gap-3">
        {videos.isError && items === undefined ? (
          <Card>
            <div className="flex flex-col gap-3">
              <p role="alert" className="text-body text-danger-700">
                {classifyError(videos.error).message}
              </p>
              <Button
                variant="secondary"
                block
                onClick={() => void videos.refetch()}
              >
                다시 시도
              </Button>
            </div>
          </Card>
        ) : items === undefined ? (
          <p className="text-body text-text-muted">불러오는 중이에요.</p>
        ) : items.length === 0 ? (
          <Card>
            <p className="text-body text-text-muted">영상 없음</p>
          </Card>
        ) : (
          <VideoList items={items} now={now} />
        )}
      </div>
    </div>
  );
}
