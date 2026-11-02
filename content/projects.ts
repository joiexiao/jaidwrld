
import type { Project } from "@/types/project";

export const projects: Project[] = [
  {
    slug: "fundsmallcapital",
    number: "01",
    name: "Fund Small Capital",
    category: "E-learning Web based App",
    year: "2026",
    description:
      "A sneaker e-commerce admin dashboard designed to bring consistency to operational interfaces through a reusable component system.",
    about:
      "Fund Small Capital is a cryptocurrency enthusiast community focused on promoting digital investment literacy, particularly in cryptocurrency. To improve access to educational content and information, the organization transitioned from WhatsApp Channels to a dedicated web-based platform, providing a more structured way to share resources and educational courses.",
    challenge:
      "How can I keep users engaged while learning, make educational content easily accessible, and create dashboards with intuitive interfaces and navigation?",
    solution:
      "Structured educational content into clear categories and learning sections, supported by interactive elements and a playful visual approach to make cryptocurrency learning more engaging and accessible.",
    result:
      "Black-box testing results demonstrated that the web-based application successfully organizes cryptocurrency educational content and information while enabling centralized content management through the Fund Small Capital platform.",
    role: "UI/UX Designer",
    tech: ["Figma", "E-learning", "Web Based App", "Dashboard UI"],
    links: [
      { label: "Live", href: "#" },
      { label: "Case Study", href: "#" },
    ],
    theme: "bg-[#d7d9d5]",
    accent: "bg-[#252822]",
        videos: [
      "/projects/fsc-1-video.webm",
      "/projects/fsc-2-video.webm",
    ],
    images: [
      "/projects/fsc-3.webp",
      "/projects/fsc-4.webp",
    ],
  },
  {
    slug: "common-ground-fight",
    number: "02",
    name: "Common Ground Fight",
    category: "Combat Sports Platform",
    year: "2026",
    description:
      "An event management platform for combat sports, covering the workflows behind event operations, ticketing, and administration.",
    about:
      "Common Ground Fight is a combat sports event brand focused on organizing fight events that bring together fighters, enthusiasts, and audiences. Through its events, Common Ground Fight provides a platform for fighters to showcase their skills, compete, and engage with the growing combat sports community.",
    challenge:
      "How can we create a centralized platform that simplifies combat sports event management while providing a seamless experience for fighters, audiences, and organizers across different devices?",
    solution:
      "Organized event-related features into dedicated sections for fighter registration, match scheduling, ticket purchasing, QR-code check-in, and event administration. Designed separate interfaces and workflows based on the needs of audiences and event organizers.",
    result:
      "Designed a centralized event platform that streamlines event operations, simplifies ticket transactions and venue entry, and provides organizers with a more structured way to manage fighters, matches, and event activities.",
    role: "UI/UX Designer",
    tech: ["Figma", "Brand Identity", "Web Design", "Prototyping"],
    links: [
      { label: "Live", href: "#" },
      { label: "Case Study", href: "#" },
    ],
    theme: "bg-[#242522]",
    accent: "bg-[#d8ff62]",
    videos: [
      "/projects/cgf-1-video.webm",
      "/projects/cgf-2-video.webm",
      "/projects/cgf-3-video.webm",
    ],
        images: [
      "/projects/cgf-4.webp",
    ],
  },
  {
    slug: "levi-camp",
    number: "03",
    name: "Levi Camp",
    category: "Reservation Platform",
    year: "2025",
    description:
      "A camping reservation platform designed to make exploring accommodation options and completing a booking feel straightforward.",
    about:
      "Levi Camp is a camping destination that offers outdoor experiences for visitors looking to enjoy nature and recreational activities. Through its reservation services, Levi Camp provides visitors with an accessible way to explore camping options and plan their stays.",
    challenge:
      "How can we simplify the camp reservation process, making it easier for users to explore available options, understand booking details, and complete reservations without unnecessary complexity?",
    solution:
      "Structured the reservation journey into four core flows, guiding users through camping option exploration, reservation details, booking information, and confirmation. Used clear content grouping and step-by-step interactions to simplify the booking process.",
    result:
      "Designed a web-based reservation platform that simplifies the camping booking experience, allowing users to explore camping options, manage reservation details, and complete bookings through a structured process.",
    role: "UI/UX Designer",
    tech: ["Figma", "UX Research", "Web Design", "Booking Flow"],
    links: [
      { label: "Live", href: "#" },
      { label: "Case Study", href: "#" },
    ],
    theme: "bg-[#d9e0df]",
    accent: "bg-[#536d69]",
    videos: [
      "/projects/levi-1-video.webm",
      "/projects/levi-2-video.webm",
      "/projects/levi-3-video.webm",
    ],
            images: [
      "/projects/levi-4.webp",
    ],
  },
];

// Validasi: setiap project wajib memiliki minimal satu image atau video.
for (const project of projects) {
  if (!(project.images?.length || project.videos?.length)) {
    throw new Error(
      `Project "${project.slug}" harus memiliki minimal satu image atau video.`
    );
  }
}

export function getAllProjects(): Project[] {
  return projects;
}

export function getProjectBySlug(slug: string): Project | undefined {
  return projects.find((project) => project.slug === slug);
}
