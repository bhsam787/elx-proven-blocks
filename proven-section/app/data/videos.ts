/**
 * The how-to videos (YouTube). To switch one on, put its YouTube id in `youtube`: the part after
 * "watch?v=" or "youtu.be/" in its link. Without an id no button shows anywhere.
 */
export const VIDEO_GROUPS = ["Start", "Customize", "Sell more", "Measure", "Help"] as const;

export interface Video {
  id: string;
  group: (typeof VIDEO_GROUPS)[number];
  title: string;
  length: string;
  youtube: string;
}

const LIST = [
  { id: "add-section", group: "Start", title: "Add a section to your store", length: "0:49", youtube: "" },
  { id: "tour", group: "Start", title: "Take a tour of the app", length: "0:54", youtube: "" },
  { id: "choose", group: "Start", title: "Choose the right section", length: "1:02", youtube: "" },
  { id: "editor", group: "Customize", title: "Tour of the section editor", length: "0:58", youtube: "" },
  { id: "content", group: "Customize", title: "Change texts, icons and images", length: "0:54", youtube: "" },
  { id: "design", group: "Customize", title: "Change the layout and design", length: "0:55", youtube: "" },
  { id: "devices", group: "Customize", title: "Style desktop and mobile separately", length: "0:50", youtube: "" },
  { id: "custom-data", group: "Customize", title: "Show different content per product", length: "0:56", youtube: "" },
  { id: "translate", group: "Customize", title: "Translate your section", length: "0:45", youtube: "" },
  { id: "placement", group: "Customize", title: "Choose where your section shows", length: "0:56", youtube: "" },
  { id: "cart", group: "Sell more", title: "Set up your cart drawer", length: "0:59", youtube: "" },
  { id: "cart-design", group: "Sell more", title: "Add rewards and style your cart", length: "1:03", youtube: "" },
  { id: "bundle", group: "Sell more", title: "Create a bundle", length: "1:06", youtube: "" },
  { id: "bundle-design", group: "Sell more", title: "Customize a bundle and check the price", length: "1:02", youtube: "" },
  { id: "analytics", group: "Measure", title: "Read your analytics", length: "0:57", youtube: "" },
  { id: "ab-test", group: "Measure", title: "Run an A/B test", length: "1:09", youtube: "" },
  { id: "plans", group: "Help", title: "Plans and your 3 free sections", length: "1:04", youtube: "" },
  { id: "not-showing", group: "Help", title: "My section doesn't show", length: "1:06", youtube: "" },
] as const satisfies readonly Video[];

export type VideoId = (typeof LIST)[number]["id"];

/**
 * TEMPORARY, for demos: plays wherever a video has no YouTube id yet, so every video button shows.
 * Set it to "" before merchants use the app; then only videos with their own id show.
 */
const SAMPLE_YOUTUBE = "aqz-KE-bpKQ";

/** The videos that can be played. */
export const VIDEOS: readonly Video[] = (LIST as readonly Video[])
  .map((video) => ({ ...video, youtube: video.youtube || SAMPLE_YOUTUBE }))
  .filter((video) => video.youtube);

export const videoOf = (id: VideoId) => VIDEOS.find((video) => video.id === id);
