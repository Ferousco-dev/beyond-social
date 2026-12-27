/**
 * What an admin can switch for new videos. The video model is not one of
 * them: it is Seedance and is only changed in the database.
 */
export interface VideoSettings {
  readonly heroPhotos: boolean;
  readonly lipSync: "" | "omnihuman-1-5" | "omnihuman-2-0";
  readonly voiceModel: "" | "v4";
}
