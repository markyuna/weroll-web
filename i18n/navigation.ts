import { createElement, type ComponentProps } from "react";
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

const navigation = createNavigation(routing);

export const { redirect, usePathname, useRouter, getPathname } = navigation;

const BaseLink = navigation.Link;

/**
 * Link de next-intl que, por defecto, marca la navegación con el tipo de
 * transición "page" (fundido suave de la página; ver el <ViewTransition>
 * del layout y ::view-transition-*(.page-fade) en globals.css). Quien
 * necesite dirección pasa sus propios tipos: "nav-forward" / "nav-back".
 */
export function Link(props: ComponentProps<typeof BaseLink>) {
  return createElement(BaseLink, { transitionTypes: ["page"], ...props });
}
