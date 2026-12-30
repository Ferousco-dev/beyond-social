import { type ReactNode } from "react";

import {
  Car,
  Dumbbell,
  GraduationCap,
  Hotel,
  type IconComponent,
  Megaphone,
  PaintRoller,
  RealEstate,
  Restaurant,
  SalonChair,
  ShoppingBag,
  Stethoscope,
  Umbrella,
} from "@/components/icons";
import { type Audience, AUDIENCES } from "@/lib/marketing/landing";

const ICONS: Readonly<Record<Audience, IconComponent>> = {
  "Property agents": RealEstate,
  "Online shops": ShoppingBag,
  "Restaurants and cafes": Restaurant,
  "Gyms and trainers": Dumbbell,
  "Salons and beauty": SalonChair,
  Clinics: Stethoscope,
  "Tuition centres": GraduationCap,
  "Insurance agents": Umbrella,
  "Car dealers": Car,
  "Interior designers": PaintRoller,
  "Hotels and travel": Hotel,
  "Marketing agencies": Megaphone,
};

function Names({ copy = false }: { readonly copy?: boolean }): ReactNode {
  return (
    <ul className="home-audience-list" aria-hidden={copy || undefined}>
      {AUDIENCES.map((name) => {
        const Icon = ICONS[name];
        return (
          <li key={name} className="home-audience-item">
            <Icon className="size-[18px]" />
            {name}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Who it is for, sliding past under the hero buttons. The list is drawn twice so
 * the loop has no gap; it stops under a pointer, and stands still in rows for
 * people who ask for less motion.
 */
export function AudienceStrip(): ReactNode {
  return (
    <section className="mx-auto mt-10 max-w-5xl" aria-labelledby="audience-title">
      <h2 id="audience-title" className="text-center text-[15px] font-semibold text-white">
        Made for businesses like yours
      </h2>
      <div className="home-audience mt-4">
        <div className="home-audience-track">
          <Names />
          <Names copy />
        </div>
      </div>
    </section>
  );
}
