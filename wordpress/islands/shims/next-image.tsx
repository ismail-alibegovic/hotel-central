import { forwardRef, type CSSProperties, type ImgHTMLAttributes } from "react";
import { wpSrc } from "./hc";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string | { src: string };
  fill?: boolean;
  priority?: boolean;
  quality?: number;
  placeholder?: string;
  blurDataURL?: string;
  unoptimized?: boolean;
};

const fillStyle: CSSProperties = { position: "absolute", height: "100%", width: "100%", left: 0, top: 0, right: 0, bottom: 0, color: "transparent" };

/** next/image as a plain <img>, the way Next.js renders it, with the photo from WordPress. */
const Image = forwardRef<HTMLImageElement, Props>(function Image({ src, fill, priority, quality: _q, placeholder: _ph, blurDataURL: _b, unoptimized: _u, sizes, style, ...rest }, ref) {
  const s = typeof src === "string" ? src : src.src;
  return (
    <img
      ref={ref}
      src={wpSrc(s)}
      sizes={fill ? sizes : undefined}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      style={fill ? { ...fillStyle, ...style } : { color: "transparent", ...style }}
      {...rest}
    />
  );
});
export default Image;
