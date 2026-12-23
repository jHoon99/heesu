import { Suspense } from "react";
import { TestListScreen } from "@/features/test-records";

export default function Page() {
  return (
    <Suspense>
      <TestListScreen />
    </Suspense>
  );
}
