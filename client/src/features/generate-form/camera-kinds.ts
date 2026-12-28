/**
 * Who holds the camera. The values match the server's look.Cameras, and
 * camera-kinds.test.ts keeps the two lists the same. An empty value leaves
 * the usual handheld phone.
 */
export const CAMERA_KINDS = [
  { value: "", label: "Phone in hand" },
  { value: "selfie", label: "Selfie" },
  { value: "friend", label: "Friend filming" },
  { value: "tripod", label: "Tripod at home" },
  { value: "camcorder", label: "Old camcorder" },
] as const;

export type CameraKind = (typeof CAMERA_KINDS)[number]["value"];

/** A saved draft may hold a camera that no longer exists; it becomes the usual phone. */
export function cameraKindOf(value: unknown): CameraKind {
  return CAMERA_KINDS.find((kind) => kind.value === value)?.value ?? "";
}

/** Who holds the phone from the first frame to the last, as the server is told it. Undefined leaves it to the shot. */
export function filmedByOf(camera: CameraKind | undefined): "self" | "other" | undefined {
  if (camera === "selfie") return "self";
  return camera === "friend" ? "other" : undefined;
}

/** The brief line the server turns into camera words, or nothing for the usual phone. */
export function cameraLine(camera: CameraKind): string {
  return camera === "" ? "" : `Camera: ${camera}`;
}
