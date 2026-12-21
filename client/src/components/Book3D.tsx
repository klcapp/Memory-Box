import type { CSSProperties, ReactNode } from "react";

/**
 * A printed book drawn with CSS 3D transforms: cover, spine, page block and top
 * edge. No images or WebGL, so it costs nothing to load and all text on it is
 * real, accessible HTML.
 */

export type BookFinish = "canvas" | "leather" | "special";
export type BookPose = "cover" | "spine";

/** Cover cloths. The first five match the cover colours stored on a book. */
export const BOOK_CLOTHS = {
  ivory: { cloth: "#E4D2B2", ink: "#4E3A28" },
  navy: { cloth: "#2C415B", ink: "#F1E4C8" },
  forest: { cloth: "#3F6150", ink: "#F0E5CA" },
  burgundy: { cloth: "#6E3341", ink: "#F3E1CB" },
  charcoal: { cloth: "#3D403F", ink: "#ECE2CF" },
  sage: { cloth: "#7E987C", ink: "#1F2E22" },
  terracotta: { cloth: "#B4664A", ink: "#FFF2E2" },
  mustard: { cloth: "#C99B42", ink: "#2E2414" },
  dustyBlue: { cloth: "#6E8CA6", ink: "#F7F1E6" },
  plum: { cloth: "#7A5068", ink: "#F7E9EE" },
} as const;

export type BookCloth = keyof typeof BOOK_CLOTHS;

export function clothFor(value: string | null | undefined): BookCloth {
  return value && value in BOOK_CLOTHS ? (value as BookCloth) : "ivory";
}

export function finishFor(value: string | null | undefined): BookFinish {
  return value === "leather" || value === "special" ? value : "canvas";
}

type Book3DProps = {
  title: string;
  byline?: string;
  cloth?: BookCloth;
  finish?: BookFinish;
  /** Cover width: px, or any CSS length such as "clamp(110px, 30vw, 180px)". Height follows the A-series ratio (1 : 1.414). */
  width?: number | string;
  /** Spine thickness in px. */
  thickness?: number;
  /** "cover" shows the front turned slightly; "spine" stands it spine-out on a shelf. */
  pose?: BookPose;
  /** Extra Y rotation in degrees, added to the pose. */
  turn?: number;
  /** Lean back/forward slightly so the top edge shows. */
  lean?: number;
  /** Turns the book toward the reader on hover or keyboard focus of its parent link/button. */
  responsive?: boolean;
  watermark?: string;
  coverArt?: ReactNode;
  className?: string;
};

export default function Book3D({
  title,
  byline,
  cloth = "ivory",
  finish = "canvas",
  width = 180,
  thickness = 26,
  pose = "cover",
  turn = 0,
  lean = -6,
  responsive = false,
  watermark,
  coverArt,
  className = "",
}: Book3DProps) {
  const { cloth: clothColor, ink } = BOOK_CLOTHS[cloth];
  const baseTurn = pose === "spine" ? 90 : -24;
  const style = {
    "--w": typeof width === "number" ? `${width}px` : width,
    "--t": `${thickness}px`,
    "--cloth": clothColor,
    "--ink": ink,
    "--turn": `${baseTurn + turn}deg`,
    "--lean": `${lean}deg`,
  } as CSSProperties;

  return (
    <div
      className={`book3d ${pose === "spine" ? "book3d--spine" : ""} ${responsive ? "book3d--responsive" : ""} ${className}`}
      data-finish={finish}
      style={style}
      aria-hidden="true"
    >
      <div className="book3d__body">
        <div className="book3d__face book3d__front">
          <div className="book3d__frame" />
          {coverArt ? <div className="book3d__art">{coverArt}</div> : null}
          <div className="book3d__titles">
            <p className="book3d__title">{title}</p>
            {byline ? <p className="book3d__byline">{byline}</p> : null}
          </div>
          {watermark ? <span className="book3d__watermark">{watermark}</span> : null}
        </div>
        <div className="book3d__face book3d__spine">
          <span>{title}</span>
        </div>
        <div className="book3d__face book3d__pages" />
        <div className="book3d__face book3d__top" />
        <div className="book3d__face book3d__back" />
      </div>
    </div>
  );
}
