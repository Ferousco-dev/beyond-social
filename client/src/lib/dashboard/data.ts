export interface DashboardUser {
  id: string;
  readonly name: string;
  readonly email: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
  /** Credits left, or null when the balance could not be read just now. */
  readonly credits: number | null;
  readonly plan: string;
  /** The industry chosen at sign-up, or "" when there is none. */
  readonly industry: string;
  /** Whether the admin console link belongs in this person's account menu. */
  readonly isAdmin: boolean;
  /** A renewal payment failed; the card needs updating. */
  readonly paymentFailing?: boolean;
  /** They typed the code we emailed. Making a video needs it. */
  readonly emailVerified: boolean;
  /** They added themselves and a property. The product stays closed until then. */
  readonly setupDone: boolean;
  /** A voice recording should be the whole passage, about a minute. */
  readonly longVoice?: boolean;
}

export interface SidebarProject {
  readonly id: string;
  readonly title: string;
  readonly href: string;
  readonly kind: "video" | "draft";
  readonly updatedAt: string;
}

export interface Credits {
  readonly balance: number;
  readonly plan: string;
}
