// app/(dashboard)/loading.tsx — UI loading default (Suspense fallback) untuk
// route segment dashboard. Portfolio sengaja tidak punya loading.tsx global:
// fallback yang ter-commit saat navigasi membuat pasangan View Transition
// `project-cover-*` tidak terbentuk (morph card ke-skip).
import Loader from "@/components/animation/loader";
export default function Loading() {
  return (
    <div className="bg-surface flex flex-1 items-center justify-center p-8">
      <Loader />
    </div>
  );
}
