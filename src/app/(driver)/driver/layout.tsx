"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { ListTodo, History, User } from "lucide-react";

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/driver/login";

  if (isLoginPage) {
    return <div className="bg-[#0F1D27] min-h-screen text-white">{children}</div>;
  }

  const isMission = pathname.startsWith("/driver/mission");

  return (
    <div className="dashboard-shell bg-[#0F1D27] min-h-screen text-white flex flex-col max-w-md mx-auto border-x border-white/5 shadow-2xl relative">
      {/* Contenu principal */}
      <div className={`flex-1 overflow-y-auto ${isMission ? "" : "pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]"}`}>
        {children}
      </div>

      {/* Bottom Nav — masquée sur la page mission (elle a son propre layout plein écran) */}
      {!isMission && (
        <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[#0F1D27]/95 backdrop-blur-md border-t border-white/10 flex justify-around items-center px-2 pb-[env(safe-area-inset-bottom,0px)] h-[calc(4rem+env(safe-area-inset-bottom,0px))] z-50 shadow-2xl">
          <NavItem href="/driver" label="Missions" icon={ListTodo} active={pathname === "/driver"} />
          <NavItem href="/driver/history" label="Historique" icon={History} active={pathname === "/driver/history"} />
          <NavItem href="/driver/profile" label="Profil" icon={User} active={pathname === "/driver/profile"} />
        </nav>
      )}
    </div>
  );
}

function NavItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: React.ElementType; active: boolean }) {
  return (
    <Link
      href={href}
      className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors ${
        active ? "text-[#C7D300] font-semibold" : "text-gray-500 hover:text-gray-300"
      }`}
    >
      <Icon size={20} className={active ? "text-[#C7D300]" : "text-gray-400"} />
      <span className="text-[11px]">{label}</span>
    </Link>
  );
}
