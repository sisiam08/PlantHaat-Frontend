"use client";

import { ZoomIn } from "lucide-react";
import dynamic from "next/dynamic";
import { PlantImage } from "@/components/plant-image";
import { useEffect, useState } from "react";

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "cn";

const ProductLightbox = dynamic(
  () => import("./product-lightbox").then((mod) => mod.ProductLightbox),
  { ssr: false },
);

interface GalleryImage {
  url: string;
  altText?: string | null;
}

/**
 * One image tree for every breakpoint: a single carousel supplies desktop and
 * mobile navigation, while the thumbnail strip changes direction with CSS.
 * This avoids mounting/downloading a second desktop/mobile gallery.
 */
export function ProductGallery({
  images,
  alt,
  label,
}: {
  images: GalleryImage[];
  alt: string;
  label: string;
}) {
  const [active, setActive] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const finePointer = useMediaQuery("(hover: hover) and (pointer: fine)");

  const hasImages = images.length > 0;
  const altFor = (image: GalleryImage, index: number) =>
    image.altText?.trim() || `${alt}${index > 0 ? ` - image ${index + 1}` : ""}`;
  const slides = images.map((image, index) => ({ src: image.url, alt: altFor(image, index) }));

  useEffect(() => {
    if (!carouselApi) return;
    const onSelect = () => setActive(carouselApi.selectedScrollSnap());
    carouselApi.on("select", onSelect);
    return () => {
      carouselApi.off("select", onSelect);
    };
  }, [carouselApi]);

  if (!hasImages) {
    return (
      <div
        className="relative aspect-square w-full overflow-hidden rounded-3xl border border-border/60 bg-muted/40"
        aria-label={label}
      >
        <PlantImage src={null} alt={alt} fill sizes="(max-width: 1024px) 100vw, 600px" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-[auto_1fr]" aria-label={label}>
      {images.length > 1 ? (
        <div className="order-2 flex max-w-full gap-2 overflow-x-auto pb-1 md:order-1 md:max-h-[520px] md:w-20 md:flex-col md:overflow-y-auto md:pr-1 md:pb-0">
          {images.map((image, index) => (
            <button
              key={`${image.url}-${index}`}
              type="button"
              onClick={() => carouselApi?.scrollTo(index)}
              aria-label={`${label} ${index + 1}`}
              aria-current={index === active}
              className={cn(
                "relative aspect-square w-16 shrink-0 overflow-hidden rounded-xl border bg-muted/40 transition-colors md:w-full",
                index === active
                  ? "border-primary ring-2 ring-ring/40"
                  : "border-border/60 hover:border-primary/40",
              )}
            >
              <PlantImage
                src={image.url}
                alt={altFor(image, index)}
                fill
                sizes="(max-width: 768px) 64px, 80px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}

      <div className="order-1 min-w-0 md:order-2">
        <Carousel
          setApi={setCarouselApi}
          opts={{ loop: false }}
          aria-label={label}
          className="overflow-hidden"
        >
          <CarouselContent className="ml-0">
            {images.map((image, index) => (
              <CarouselItem key={`${image.url}-${index}`} className="pl-0">
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  onMouseEnter={() => finePointer && index === active && setZoom(true)}
                  onMouseLeave={() => setZoom(false)}
                  onMouseMove={(event) => {
                    if (!finePointer || index !== active) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    setOrigin(
                      `${((event.clientX - rect.left) / rect.width) * 100}% ${
                        ((event.clientY - rect.top) / rect.height) * 100
                      }%`,
                    );
                  }}
                  aria-label={label}
                  className="group relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-3xl border border-border/60 bg-muted/40 ring-1 ring-border/40"
                >
                  <PlantImage
                    src={image.url}
                    alt={altFor(image, index)}
                    fill
                    priority={index === 0}
                    sizes="(max-width: 1024px) 100vw, 600px"
                    style={{
                      transformOrigin: origin,
                      transform: zoom && index === active ? "scale(2.2)" : "scale(1)",
                    }}
                    className="object-cover transition-transform duration-200 motion-reduce:transition-none"
                  />
                  <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-background/85 text-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <ZoomIn aria-hidden className="size-4" />
                  </span>
                </button>
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
      </div>

      {lightboxOpen ? (
        <ProductLightbox slides={slides} index={active} onClose={() => setLightboxOpen(false)} />
      ) : null}
    </div>
  );
}
