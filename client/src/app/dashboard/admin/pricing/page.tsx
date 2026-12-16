import { type Metadata } from "next";
import { type ReactNode } from "react";

import { PricingBoard } from "@/features/admin-console/components/pricing-board";
import { SettingForm } from "@/features/admin-console/components/setting-form";
import { VideoModelForm } from "@/features/admin-console/components/video-model-form";
import { SETTING_GROUPS } from "@/features/admin-console/pricing-config";
import { pricesResponse, settingsResponse, videoSettingsResponse } from "@/lib/go-api/admin-schemas";
import { goApi } from "@/lib/go-api/client";

export const metadata: Metadata = { title: "Admin · Pricing" };

export default async function AdminPricingPage(): Promise<ReactNode> {
  const [prices, settings, video] = await Promise.all([
    goApi("/api/v1/admin/credits/prices", pricesResponse),
    goApi("/api/v1/admin/credits/settings", settingsResponse),
    goApi("/api/v1/admin/video-settings", videoSettingsResponse),
  ]);

  const rows = settings.ok ? settings.data.data : [];
  const listed = new Set(SETTING_GROUPS.flatMap((group) => group.keys));
  const groups = [
    ...SETTING_GROUPS.map((group) => ({ title: group.title, items: rows.filter((row) => group.keys.includes(row.key)) })),
    { title: "Other", items: rows.filter((row) => !listed.has(row.key)) },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-ink">Pricing</h1>
        <p className="mt-1 text-sm text-ink-soft">What customers pay for each thing they do, and what you keep.</p>
      </header>

      {video.ok ? <VideoModelForm
          settings={{
            engine: video.data.data.engine,
            autoEngines: video.data.data.auto_engines,
            heroPhotos: video.data.data.hero_photos,
            lipSync: video.data.data.lip_sync,
            voiceModel: video.data.data.voice_model,
          }}
        /> : null}

      {prices.ok ? (
        <PricingBoard prices={prices.data.data.filter((price) => price.provider !== "heygen")} />
      ) : (
        <p role="alert" className="text-sm text-destructive">{prices.message}</p>
      )}

      {!settings.ok ? <p role="alert" className="text-sm text-destructive">{settings.message}</p> : null}
      {groups.map((group) => (
        <section key={group.title}>
          <h2 className="text-sm font-semibold text-ink">{group.title}</h2>
          <ul className="mt-3 divide-y divide-hairline rounded-xl border border-hairline bg-paper">
            {group.items.map((setting) => (
              <SettingForm key={setting.key} setting={setting} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
