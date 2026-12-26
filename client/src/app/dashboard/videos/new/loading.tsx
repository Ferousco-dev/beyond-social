import { CheckShapes } from "@/features/check-video/components/check-shapes";

export default function Loading() {
  return (
    <div role="status" aria-label="Opening your video" className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-10">
      <div className="mx-auto w-full max-w-[760px] pt-[8.75rem]">
        <CheckShapes />
      </div>
    </div>
  );
}
