import { type ComponentType } from "react";

import { CameraTripod, CircleUser, Smartphone, Users, Video } from "@/components/icons";

import { type CameraKind } from "./camera-kinds";

/**
 * The picture in each camera circle, and the short name under it. They sit in
 * one place so a made picture can take an icon's place by changing this file.
 */
export const CAMERA_ART: Readonly<Record<CameraKind, { readonly icon: ComponentType<{ className?: string }>; readonly short: string }>> = {
  "": { icon: Smartphone, short: "In hand" },
  selfie: { icon: CircleUser, short: "Selfie" },
  friend: { icon: Users, short: "Friend" },
  tripod: { icon: CameraTripod, short: "Tripod" },
  camcorder: { icon: Video, short: "Camcorder" },
};
