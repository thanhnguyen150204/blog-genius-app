import facebookIcon from "../assets/social/facebook.png";
import xIcon from "../assets/social/x.png";
import pinterestIcon from "../assets/social/pinterest.png";
import linkedinIcon from "../assets/social/linkedin.png";
import instaIcon from "../assets/social/insta.png";
import teleIcon from "../assets/social/tele.png";
import tiktokIcon from "../assets/social/tiktok.png";

export const SOCIAL_ICON_MAP = {
  facebook: facebookIcon,
  twitter: xIcon,
  x: xIcon,
  instagram: instaIcon,
  pinterest: pinterestIcon,
  linkedin: linkedinIcon,
  telegram: teleIcon,
  tiktok: tiktokIcon,
};

export const SOCIAL_PLATFORMS_LIST = [
  { id: "facebook", label: "Facebook", color: "#1877f2" },
  { id: "twitter", label: "X (Twitter)", color: "#111827" },
  { id: "instagram", label: "Instagram", color: "#e1306c" },
  { id: "pinterest", label: "Pinterest", color: "#e60023" },
  { id: "linkedin", label: "LinkedIn", color: "#0a66c2" },
  { id: "telegram", label: "Telegram", color: "#229ed9" },
  { id: "tiktok", label: "TikTok", color: "#000000" },
];

export const DEFAULT_SOCIAL_PLATFORM_IDS = SOCIAL_PLATFORMS_LIST.map((p) => p.id);

export const SOCIAL_BRAND_META = {
  facebook: {
    name: "Facebook",
    bg: "#1877f2",
    glow: "rgba(24, 119, 242, 0.42)",
    tint: "#eff6ff",
  },
  twitter: {
    name: "X (Twitter)",
    bg: "#111827",
    glow: "rgba(17, 24, 39, 0.36)",
    tint: "#f1f5f9",
  },
  instagram: {
    name: "Instagram",
    bg: "#e1306c",
    glow: "rgba(225, 48, 108, 0.38)",
    tint: "#fdf2f8",
  },
  pinterest: {
    name: "Pinterest",
    bg: "#e60023",
    glow: "rgba(230, 0, 35, 0.38)",
    tint: "#fef2f2",
  },
  linkedin: {
    name: "LinkedIn",
    bg: "#0a66c2",
    glow: "rgba(10, 102, 194, 0.4)",
    tint: "#eff6ff",
  },
  telegram: {
    name: "Telegram",
    bg: "#229ed9",
    glow: "rgba(34, 158, 217, 0.38)",
    tint: "#f0f9ff",
  },
  tiktok: {
    name: "TikTok",
    bg: "#111827",
    glow: "rgba(0, 0, 0, 0.32)",
    tint: "#f4f4f5",
  },
};
