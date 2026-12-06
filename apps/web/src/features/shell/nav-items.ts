import type { UserRole } from "@opsinsight/shared";

export type NavItem = {
  href: string;
  label: string;
  /** When set, only these roles see the item. */
  roles?: UserRole[];
};

export const appNavItems: NavItem[] = [
  { href: "/", label: "Home" },
  { href: "/data", label: "Data" },
  { href: "/ask", label: "Ask" },
  { href: "/reports", label: "Reports" },
  { href: "/activity", label: "Activity", roles: ["ADMIN"] },
  { href: "/users", label: "Users", roles: ["ADMIN"] },
];

export function navItemsForRole(role: UserRole): NavItem[] {
  return appNavItems.filter((item) => !item.roles || item.roles.includes(role));
}
