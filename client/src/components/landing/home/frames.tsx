import Image from "next/image";
import { type ReactNode } from "react";

import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  House,
  Lightbulb,
  Lock,
  RotateCw,
  Settings,
  TrendingUp,
} from "@/components/icons";
import { cn } from "@/lib/utils";

/*
 * The frames every landing picture is built from, with Lumo's method: each
 * screen is laid out at its true size (a 390 x 844 iPhone, a desktop browser
 * around 1000 px wide) with real font sizes, then scaled down as one piece and
 * cropped by the edge of its tile, so it reads as a screenshot, not a drawing.
 */

const DIR = "/images/landing";

/** Unsplash photos; credits are in public/images/landing/CREDITS.md. */
export const PHOTO = {
  founder: `${DIR}/founder-serum.jpg`,
  founderTwo: `${DIR}/founder-serum-2.jpg`,
  founderThree: `${DIR}/founder-serum-3.jpg`,
  ringLight: `${DIR}/creator-ring-light.jpg`,
  talking: `${DIR}/talking-to-camera.jpg`,
  trainer: `${DIR}/trainer-client.jpg`,
  salon: `${DIR}/salon.jpg`,
  boutique: `${DIR}/boutique-rack.jpg`,
  candle: `${DIR}/candle.jpg`,
  latte: `${DIR}/latte-pour.jpg`,
  packing: `${DIR}/packing-order.jpg`,
  serumStone: `${DIR}/serum-on-stone.jpg`,
  serumFlatlay: `${DIR}/serum-flatlay.jpg`,
  serumDropper: `${DIR}/serum-dropper.jpg`,
  salad: `${DIR}/food-salad.jpg`,
  bakery: `${DIR}/bakery.jpg`,
  livingRoom: `${DIR}/living-room.jpg`,
  house: `${DIR}/house-exterior.jpg`,
  kitchen: `${DIR}/kitchen.jpg`,
  amara: `${DIR}/avatar-amara.jpg`,
  tunde: `${DIR}/avatar-tunde.jpg`,
} as const;

export function Photo({
  src,
  className,
  imgClassName,
  sizes = "160px",
}: {
  src: string;
  className?: string;
  imgClassName?: string;
  sizes?: string;
}): ReactNode {
  return (
    <span className={cn("relative block shrink-0 overflow-hidden bg-[#1b1b1f]", className)}>
      <Image src={src} alt="" fill sizes={sizes} className={cn("object-cover", imgClassName)} />
    </span>
  );
}

export function BrandMark({ size = 16 }: { size?: number }): ReactNode {
  return <Image src="/brand/logo-b-navy.png" alt="" width={Math.round(size * 0.84)} height={size} />;
}

/** A small business's own profile picture: its initials on its brand colour. */
export function Monogram({ name, className }: { name: string; className?: string }): ReactNode {
  return <span className={cn("bs-mono", className)}>{name}</span>;
}

/**
 * A Safari window laid out at desktop size. The window's real width, height
 * and scale come from its class (bs-desk plus a size modifier in home.css).
 */
export function Desk({ url, className, children }: { url: string; className?: string; children: ReactNode }): ReactNode {
  return (
    <div className={cn("bs-desk", className)}>
      <div className="bs-desk-real">
        <div className="bs-safari">
          <span className="bs-lights">
            <i />
            <i />
            <i />
          </span>
          <span className="bs-safari-nav">
            <ChevronLeft className="size-[18px]" />
            <ChevronRight className="size-[18px] opacity-40" />
          </span>
          <span className="bs-safari-url">
            <Lock className="size-[11px]" />
            beyondsocial.app/{url}
            <RotateCw className="absolute right-3 size-[12px] opacity-60" />
          </span>
        </div>
        <div className="bs-desk-body">{children}</div>
      </div>
    </div>
  );
}

const SCREEN_DIR = "/images/landing";

/** Stills cut from a recording of the real app. */
export const SCREEN = {
  newVideo: `${SCREEN_DIR}/screen-new-video.jpg`,
  configure: `${SCREEN_DIR}/screen-configure.jpg`,
  review: `${SCREEN_DIR}/screen-review.jpg`,
  script: `${SCREEN_DIR}/screen-script.jpg`,
} as const;

/** A real screen of the app, shown in the Safari window. */
export function RealScreen({ url, src, className }: { url: string; src: string; className?: string }): ReactNode {
  return (
    <Desk url={url} className={className}>
      <span className="relative block flex-1 bg-white">
        <Image src={src} alt="" fill sizes="(max-width: 560px) 600px, 1000px" className="object-cover object-left-top" />
      </span>
    </Desk>
  );
}

const RAIL = [
  { key: "home", icon: House },
  { key: "ideas", icon: Lightbulb },
  { key: "videos", icon: Clapperboard },
  { key: "trends", icon: TrendingUp },
  { key: "calendar", icon: CalendarDays },
  { key: "results", icon: BarChart3 },
] as const;

export type RailKey = (typeof RAIL)[number]["key"];

/** The app's own left sidebar, collapsed to icons the way a narrow window shows it. */
export function AppRail({ active, initials, tone }: { active: RailKey; initials: string; tone?: "green" | "ink" }): ReactNode {
  return (
    <nav className="bs-rail">
      <span className="bs-rail-logo">
        <BrandMark size={22} />
      </span>
      {RAIL.map(({ key, icon: RailIcon }) => (
        <span key={key} className={cn("bs-rail-btn", key === active && "on")}>
          <RailIcon className="size-[20px]" />
        </span>
      ))}
      <span className="mt-auto bs-rail-btn">
        <Settings className="size-[20px]" />
      </span>
      <Monogram name={initials} className={cn("size-[32px] text-[12px]", tone)} />
    </nav>
  );
}

function StatusBar(): ReactNode {
  return (
    <div className="bs-ios-bar">
      <span className="bs-ios-time">9:41</span>
      <span className="bs-ios-right">
        <svg width="19" height="12" viewBox="0 0 19 12">
          <rect x="0" y="8" width="3.4" height="4" rx="1" />
          <rect x="5" y="5.5" width="3.4" height="6.5" rx="1" />
          <rect x="10" y="3" width="3.4" height="9" rx="1" />
          <rect x="15" y="0" width="3.4" height="12" rx="1" />
        </svg>
        <svg width="17" height="12" viewBox="0 0 17 12">
          <path d="M8.5 2.6c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8.5.9 10.2 10.2 0 0 0 1.3 3.8L2.5 5a8.5 8.5 0 0 1 6-2.4Zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.2-1.2A6.8 6.8 0 0 0 8.5 4.3 6.8 6.8 0 0 0 3.7 6.2l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c-.5 0-1 .2-1.3.5L8.5 11.2l1.3-1.3c-.3-.3-.8-.5-1.3-.5Z" />
        </svg>
        <svg width="27" height="13" viewBox="0 0 27 13">
          <rect x=".5" y=".5" width="23" height="12" rx="3.6" fill="none" stroke="currentColor" opacity=".4" />
          <rect x="2" y="2" width="20" height="9" rx="2.2" />
          <path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" opacity=".45" />
        </svg>
      </span>
    </div>
  );
}

/** A real iPhone; the screen is laid out at 390 x 844 and scaled into the frame. */
export function IPhone({ full = false, className, children }: { full?: boolean; className?: string; children: ReactNode }): ReactNode {
  return (
    <div className={cn("bs-iphone", className)}>
      <div className="bs-iphone-screen">
        <div className={cn("bs-ios", full && "full")}>
          <StatusBar />
          {children}
          <span className="bs-ios-home" />
        </div>
      </div>
      <Image className="bs-iphone-frame" src="/devices/iphone-frame.webp" alt="" width={978} height={2000} draggable={false} />
    </div>
  );
}

export function Toast({
  title,
  note,
  stats,
  className,
}: {
  title: string;
  note: string;
  stats?: ReactNode;
  className?: string;
}): ReactNode {
  return (
    <div className={cn("bs-toast", className)}>
      <span className="bs-toast-icon">
        <CheckCircle2 className="size-5" />
      </span>
      <span className="bs-toast-text">
        <b>{title}</b>
        <small>{note}</small>
      </span>
      {stats ? <span className="bs-toast-stats">{stats}</span> : null}
    </div>
  );
}
