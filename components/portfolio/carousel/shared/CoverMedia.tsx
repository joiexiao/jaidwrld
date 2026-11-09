import Image from "next/image";

type CoverMediaProps = {
  src: string;
  type: "video" | "image";
  alt: string;
  sizes: string;
  videoRef?: (el: HTMLVideoElement | null) => void;
  className?: string;
};

export function CoverMedia({
  src,
  type,
  alt,
  sizes,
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
        preload="metadata"
        aria-label={alt}
        className={className}
      />
    );
  }

  return (
    <Image src={src} alt={alt} fill sizes={sizes} className={className} />
  );
}