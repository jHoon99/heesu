import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg-page px-4 text-center">
      <h1 className="font-serif text-h2 text-text">없는 페이지예요</h1>
      <p className="text-body text-text-muted">주소를 다시 확인해 주세요.</p>
      <Link
        href="/"
        className="text-text-on-primary inline-flex h-10 items-center rounded-md bg-primary px-4 text-label"
      >
        홈으로
      </Link>
    </main>
  );
}
