/**
 * Homepage copy, in one place so sections stay presentational and the words can
 * be edited without touching layout. The FAQ also feeds the page's FAQ schema.
 */

export interface Step {
  readonly title: string;
  readonly description: string;
  /** All the person has to do at this step, in a few words. */
  readonly effort: string;
}

export interface FaqItem {
  readonly question: string;
  readonly answer: string;
}

export const HERO = {
  title: "Real-looking videos, from one sentence.",
  lede: "Type an idea or add a photo. Beyond Social writes the script, makes the video with your face, voice and products, and posts it to TikTok, Instagram and YouTube.",
  note: "Free to try. No card needed.",
} as const;

export const STEPS: readonly Step[] = [
  {
    title: "Pick an idea",
    description:
      "Open the app and this week's ideas are waiting, made from your own videos and what is trending in your field. Tap one, write your own in a sentence, or paste a link to a video you like.",
    effort: "One tap",
  },
  {
    title: "Choose who and what",
    description:
      "Pick the face, voice, product or place to show. You add each one once, from a photo or a short recording, and it is there for every video after that.",
    effort: "A few taps",
  },
  {
    title: "Get your video",
    description:
      "Press Make video. We write the script, plan each shot and make the video, with lips that match the words. You see the cost before anything starts.",
    effort: "One press",
  },
  {
    title: "Polish it by chat",
    description:
      "Want a change? Type it, the way you would tell a person. Captions and music are already on, and you can still move or trim anything by hand.",
    effort: "Type what you want",
  },
  {
    title: "Post and learn",
    description:
      "Pick a day and a time, and it posts to TikTok, Instagram and YouTube for you. Then see which videos did well and make more like them.",
    effort: "Pick a time",
  },
];

export const LANDING_FAQ: readonly FaqItem[] = [
  {
    question: "What is Beyond Social?",
    answer:
      "Beyond Social is an AI video maker for short social videos. You type an idea or add a photo, and it makes a realistic video with a script, shots, captions and music, ready for TikTok, Instagram Reels and YouTube Shorts.",
  },
  {
    question: "Can AI make a video of me talking?",
    answer:
      "Yes. Add a clear photo of yourself and a short voice recording. Beyond Social can then make videos where you say the script, with your lip movement matched to the words.",
  },
  {
    question: "Do I need a camera or editing skills?",
    answer:
      "No. Videos are made from your idea, your photos and your voice. When you want a change, you ask for it in plain words in the editor.",
  },
  {
    question: "How do I make TikTok videos with AI?",
    answer:
      "Sign up, pick one of your weekly ideas or describe your own, choose who appears in it, and make the video. Edit it by chat if you like, then schedule it straight to TikTok.",
  },
  {
    question: "Can I copy the style of a trending video?",
    answer:
      "Yes. Search trending videos by topic, platform and country, then use one as your starting point. You get the same idea and pacing, made with your own face and products.",
  },
  {
    question: "Which platforms can I post to?",
    answer:
      "TikTok, Instagram and YouTube. Videos are made in the 9:16 shape these apps use, and each post goes out in that platform's format at the time you pick.",
  },
  {
    question: "Can I use my own product photos?",
    answer:
      "Yes. Add product photos to your assets and feature them in any video. The product keeps its shape, colour and label.",
  },
  {
    question: "How much does it cost?",
    answer:
      "You can start for free. Each video uses credits, and you see the cost before anything starts. Credits never expire, and they come back to you if a video fails.",
  },
  {
    question: "Can I cancel whenever I want?",
    answer:
      "Yes. Open Billing and choose Manage subscription to cancel or change your card yourself. There is no call or email to send.",
  },
  {
    question: "Does it get better over time?",
    answer:
      "Yes. Every video you keep, change or delete teaches it your style, so your next ideas and scripts fit you better.",
  },
];

export const CLOSING = {
  eyebrow: "Ready when you are",
  title: "Your next video is one sentence away.",
  lede: "Start free today. Add your face, your product and an idea, and have a video ready to post in minutes.",
} as const;

/** The line under the logo in the footer. Written for search as much as for people. */
export const FOOTER_TAGLINE =
  "Beyond Social is an AI video maker for TikTok, Instagram Reels and YouTube Shorts. Turn an idea or a photo into a realistic short video, then schedule it, all in one place.";
