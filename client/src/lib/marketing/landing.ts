/**
 * Homepage copy, in one place so sections stay presentational and the words can
 * be edited without touching layout. The FAQ also feeds the page's FAQ schema.
 */

export interface Step {
  readonly title: string;
  readonly description: string;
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
    description: "Use one of this week's ideas, write your own, or start from a trending video.",
  },
  {
    title: "Choose who and what",
    description: "Pick the face, voice, product or place to feature. Add them once, use them always.",
  },
  {
    title: "Get your video",
    description: "We write the script, plan every shot and make it, with lips that match the words.",
  },
  {
    title: "Polish it by chat",
    description: "Ask for changes in plain words. Captions and music go on for you.",
  },
  {
    title: "Post and learn",
    description: "Schedule to every platform, then see which videos worked and make more like them.",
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
