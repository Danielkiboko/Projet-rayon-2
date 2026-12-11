import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  Building, 
  Users, 
  FileText,
  Settings,
  Wallet,
  Truck,
  MessageSquare,
  BarChart3,
  LifeBuoy
} from "lucide-react";

export type ServiceType = "mode" | "immo" | "connect" | "saveurs" | "default";

export interface MenuItem {
  title: string;
  href: string;
  icon: React.ElementType;
  group?: string;
  badge?: number;
  locked?: boolean;
}

export interface ServiceTheme {
  name: string;
  colors: {
    sidebarBg: string;
    sidebarText: string;
    primaryBtn: string;
    primaryBtnHover: string;
    accentText: string;
    activeMenuBg: string;
    activeMenuText: string;
  };
  menu: MenuItem[];
}

const standardProductMenu: MenuItem[] = [
  { group: "Pilotage",          title: "Dashboard",            href: "/supplier",          icon: LayoutDashboard },
  { group: "Pilotage",          title: "Rapports",             href: "/supplier/reports",  icon: BarChart3 },
  { group: "Ventes & Stock",    title: "Mes Produits",         href: "/supplier/products", icon: Package },
  { group: "Ventes & Stock",    title: "Commandes",            href: "/supplier/orders",   icon: ShoppingCart },
  { group: "Ventes & Stock",    title: "Livreurs",             href: "/supplier/drivers",  icon: Truck },
  { group: "Relation Client",   title: "Messages",             href: "/supplier/messages", icon: MessageSquare },
  { group: "Relation Client",   title: "Tickets & Support",    href: "/supplier/tickets",  icon: LifeBuoy },
  { group: "Finances & Gestion",title: "Proformas & Factures", href: "/supplier/invoices", icon: FileText },
  { group: "Finances & Gestion",title: "Livre de caisse",      href: "/supplier/finance",  icon: Wallet },
  { group: "Finances & Gestion",title: "Paramètres",           href: "/supplier/settings", icon: Settings },
];

export const themeConfig: Record<ServiceType, ServiceTheme> = {
  default: {
    name: "Rayons.net",
    colors: {
      sidebarBg: "bg-[#0F1D27]",
      sidebarText: "text-white",
      primaryBtn: "bg-[#C7D300] text-[#0F1D27] hover:bg-[#b5c000] font-bold",
      primaryBtnHover: "hover:bg-[#b5c000]",
      accentText: "text-[#C7D300]",
      activeMenuBg: "bg-[#C7D300]/15",
      activeMenuText: "text-[#C7D300]",
    },
    menu: [
      { group: "Pilotage",           title: "Dashboard",         href: "/supplier",          icon: LayoutDashboard },
      { group: "Finances & Gestion", title: "Livre de caisse",   href: "/supplier/finance",  icon: Wallet },
      { group: "Relation Client",    title: "Tickets & Support", href: "/supplier/tickets",  icon: LifeBuoy },
      { group: "Finances & Gestion", title: "Paramètres",        href: "/supplier/settings", icon: Settings },
    ]
  },
  mode: {
    name: "Rayon Mode",
    colors: {
      sidebarBg: "bg-[#0F1D27]",
      sidebarText: "text-white",
      primaryBtn: "bg-[#D4B08C] text-[#0F1D27] hover:bg-[#c49f7b] font-bold",
      primaryBtnHover: "hover:bg-[#c49f7b]",
      accentText: "text-[#D4B08C]",
      activeMenuBg: "bg-[#D4B08C]/15",
      activeMenuText: "text-[#D4B08C]",
    },
    menu: standardProductMenu
  },
  immo: {
    name: "Rayon Immo",
    colors: {
      sidebarBg: "bg-[#0F1D27]",
      sidebarText: "text-white",
      primaryBtn: "bg-[#4C6EF5] text-white hover:bg-[#3b5bdb] font-bold",
      primaryBtnHover: "hover:bg-[#3b5bdb]",
      accentText: "text-[#4C6EF5]",
      activeMenuBg: "bg-[#4C6EF5]/15",
      activeMenuText: "text-[#4C6EF5]",
    },
    menu: [
      { group: "Pilotage",           title: "Dashboard",            href: "/supplier",            icon: LayoutDashboard },
      { group: "Pilotage",           title: "Rapports",             href: "/supplier/reports",    icon: BarChart3 },
      { group: "Parc Immobilier",    title: "Mes Biens",            href: "/supplier/properties", icon: Building },
      { group: "Parc Immobilier",    title: "Locataires",           href: "/supplier/tenants",    icon: Users },
      { group: "Relation Client",    title: "Messages",             href: "/supplier/messages",   icon: MessageSquare },
      { group: "Relation Client",    title: "Tickets & Support",    href: "/supplier/tickets",    icon: LifeBuoy },
      { group: "Finances & Gestion", title: "Proformas & Factures", href: "/supplier/invoices",   icon: FileText },
      { group: "Finances & Gestion", title: "Livre de caisse",      href: "/supplier/finance",    icon: Wallet },
      { group: "Finances & Gestion", title: "Paramètres",           href: "/supplier/settings",   icon: Settings },
    ]
  },
  connect: {
    name: "Rayon Connect",
    colors: {
      sidebarBg: "bg-[#0F1D27]", 
      sidebarText: "text-white",
      primaryBtn: "bg-[#00B5A5] text-white hover:bg-[#009e90] font-bold",
      primaryBtnHover: "hover:bg-[#009e90]",
      accentText: "text-[#00B5A5]",
      activeMenuBg: "bg-[#00B5A5]/15",
      activeMenuText: "text-[#00B5A5]",
    },
    menu: standardProductMenu
  },
  saveurs: {
    name: "Rayon Saveurs",
    colors: {
      sidebarBg: "bg-[#0F1D27]",
      sidebarText: "text-white",
      primaryBtn: "bg-[#FF6B35] text-white hover:bg-[#e85d04] font-bold",
      primaryBtnHover: "hover:bg-[#e85d04]",
      accentText: "text-[#FF6B35]",
      activeMenuBg: "bg-[#FF6B35]/15",
      activeMenuText: "text-[#FF6B35]",
    },
    menu: standardProductMenu
  }
};
