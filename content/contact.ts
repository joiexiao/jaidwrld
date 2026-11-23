import { FileText, Mail } from "lucide-react";
import { GitHubLogoIcon, LinkedInLogoIcon } from "@radix-ui/react-icons";
import type { MenuOption } from "@/components/ui/menu-button";
import { openDocumentPreview } from "@/lib/document-preview";

// Data kontak + definisi opsi menu (dipakai bersama oleh home & About).
// Email hanya menyalin ke clipboard; LinkedIn & GitHub membuka tab baru.
export const contact = {
  email: "mujahidazzam16@gmail.com",
  linkedin: "https://www.linkedin.com/in/mujahidazzam",
  github: "https://github.com/joiexiao",
} as const;

export const contactOptions: MenuOption[] = [
  {
    icon: Mail,
    ariaLabel: "Email",
    showHoverLabel: true,
    hoverLabel: "click to copy",
    copiedLabel: "copied",
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(contact.email);
      } catch {
        // clipboard bisa ditolak (permission / non-secure context). Fallback lama:
        const field = document.createElement("textarea");
        field.value = contact.email;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        document.execCommand("copy");
        field.remove();
      }
    },
  },
  {
    icon: LinkedInLogoIcon,
    ariaLabel: "LinkedIn",
    onClick: () => {
      window.open(contact.linkedin, "_blank", "noopener,noreferrer");
    },
  },
  {
    icon: GitHubLogoIcon,
    ariaLabel: "GitHub",
    onClick: () => {
      window.open(contact.github, "_blank", "noopener,noreferrer");
    },
  },
  {
    icon: FileText,
    ariaLabel: "CV and portfolio",
    showHoverLabel: true,
    hoverLabel: "cv & portfolio",
    closeOnSelect: true,
    onClick: (context) => {
      openDocumentPreview("cv", context?.returnFocus ?? null);
    },
  },
];
