import { Suspense } from "react";
import { TestBatchScreen } from "@/features/test-records";

export default function Page() {
  return (
    <Suspense>
      <TestBatchScreen />
    </Suspense>
  );
}
