import { Suspense } from "react";
import { StudentVideoListScreen } from "@/features/videos";

export default function StudentVideos() {
  return (
    <Suspense>
      <StudentVideoListScreen />
    </Suspense>
  );
}
