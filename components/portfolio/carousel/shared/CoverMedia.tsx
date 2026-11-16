import Image from "next/image";

type CoverMediaProps = {
  src: string;
  type: "video" | "image";
  alt: string;
  sizes: string;
  priority?: boolean;
  videoRef?: (el: HTMLVideoElement | null) => void;
  className?: string;
};

export function CoverMedia({
  src,
  type,
  alt,
  sizes,
  priority = false,
  videoRef,
  className,
}: CoverMediaProps) {
  if (type === "video") {
    return (
      <video
        ref={videoRef}
        src={src}
        autoPlay
        muted
        loop
        playsInline
        preload={priority ? "auto" : "metadata"}
        aria-label={alt}
        className={className}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={className}
    />
  );
}