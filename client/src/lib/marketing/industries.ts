/**
 * A page for each kind of business that searches for us by what it does, such
 * as "AI video for property agents". Each says only what the product does today.
 */
export interface Industry {
  readonly slug: string;
  readonly name: string;
  /** What search results show. */
  readonly meta: { readonly title: string; readonly description: string };
  readonly title: string;
  readonly lede: string;
  readonly videosTitle: string;
  readonly videos: readonly { readonly title: string; readonly text: string; readonly photo: "livingRoom" | "kitchen" | "house" | "packing" | "candle" | "serumFlatlay"; readonly alt: string }[];
  readonly needs: readonly { readonly title: string; readonly text: string }[];
  readonly prompts: readonly string[];
  readonly faq: readonly { readonly question: string; readonly answer: string }[];
}

export const INDUSTRIES: readonly Industry[] = [
  {
    slug: "property-agents",
    name: "Property agents",
    meta: {
      title: "AI video maker for property agents",
      description: "Make home tour videos with your own face and voice from listing photos. Built in Singapore for property agents on TikTok, Instagram and YouTube.",
    },
    title: "Home tour videos, from your listing photos.",
    lede: "Add photos of the home, your face and your voice. Beyond Social makes a video of you showing buyers around, ready for TikTok, Reels and Shorts.",
    videosTitle: "Videos that get viewings.",
    videos: [
      { title: "Home tours", text: "Walk buyers through each room in 30 seconds, from the photos you already have.", photo: "livingRoom", alt: "A bright living room with a sofa and tall windows" },
      { title: "One room, one reason", text: "Show the kitchen, the view or the storage, and say why it matters to a family.", photo: "kitchen", alt: "A clean white kitchen with an island" },
      { title: "New listings", text: "Tell people a home is on the market the day it is, not the week after the shoot.", photo: "house", alt: "The outside of a modern white house" },
    ],
    needs: [
      { title: "Photos of the home", text: "The ones from your listing are fine. The rooms stay as they are in the photos." },
      { title: "One photo of you", text: "Clear and facing the camera. You add it once." },
      { title: "A short voice recording", text: "So the video sounds like you and not a stock voice." },
    ],
    prompts: ["Show my Sengkang 2-bedroom to young families", "Three things to check before you buy a resale flat", "Open house this Saturday, 2 to 5 pm"],
    faq: [
      { question: "Can I make a property video without filming?", answer: "Yes. Add photos of the home, one photo of yourself and a short voice recording. Beyond Social writes the script and makes the video with you in it." },
      { question: "Will the home look like the real one?", answer: "The video is made from your own photos, and you see the script, the photo and the camera angle for every shot before you pay for it. Check the finished video before you post it, as you would any listing." },
      { question: "Can I copy the style of a house tour I like?", answer: "Yes. Paste its link or upload it. Beyond Social watches how it is filmed, shot by shot, and uses the same order, pace and camera angles with your face and your listing." },
      { question: "Can it post to TikTok and Instagram for me?", answer: "Yes. Connect your accounts, pick a day and a time, and it posts to TikTok, Instagram and YouTube." },
    ],
  },
  {
    slug: "corporate-gifts",
    name: "Corporate gifts",
    meta: {
      title: "AI video maker for corporate gifts",
      description: "Turn product photos into short videos for your corporate gifting business: gift sets, festive hampers and bulk orders, posted to TikTok and Instagram.",
    },
    title: "Show your gifts on video, without a shoot.",
    lede: "Add photos of your gift sets and type one sentence. Beyond Social writes the script and makes a short video that shows companies what they can order.",
    videosTitle: "Videos for every season of giving.",
    videos: [
      { title: "What is in the box", text: "Open a gift set on screen and name each thing inside it.", photo: "packing", alt: "A shop owner checking an order on a phone, with a parcel in hand" },
      { title: "Festive sets", text: "Chinese New Year, Christmas, Hari Raya or year end: show the range before orders close.", photo: "candle", alt: "A lit candle in a glass jar" },
      { title: "Gifts for staff and clients", text: "Help an HR or marketing manager picture the gift in someone's hands.", photo: "serumFlatlay", alt: "Small bottles laid out on a table" },
    ],
    needs: [
      { title: "Product photos", text: "Plain photos of each gift or set. No studio needed." },
      { title: "What makes it special", text: "Your order times, minimum order or logo printing, in your own words." },
      { title: "A face, if you want one", text: "Add a photo and a short voice recording to present it yourself." },
    ],
    prompts: ["Show our Chinese New Year hampers to HR managers", "Three staff gifts people really use", "How we print your logo on a tumbler"],
    faq: [
      { question: "Can AI make a video from product photos?", answer: "Yes. Add your product photos, type what you want to say, and Beyond Social makes a short video with a script, captions and music." },
      { question: "Can I show my company's own gift sets?", answer: "Yes. Save each product to your assets once, then pick it for any video." },
      { question: "Can I find gifting videos that are doing well?", answer: "Yes. Discover searches TikTok, Instagram and YouTube for your kind of business, and you can use one as the starting point for your own." },
      { question: "How long does one video take?", answer: "You type a sentence, check the script and press Make video. The video is made while you do something else, and it waits in the editor when it is ready." },
    ],
  },
];

export const industryPath = (slug: string): string => `/for/${slug}`;

export function industryBySlug(slug: string): Industry | undefined {
  return INDUSTRIES.find((industry) => industry.slug === slug);
}
