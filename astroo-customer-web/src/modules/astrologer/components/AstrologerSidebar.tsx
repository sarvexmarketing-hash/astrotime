'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import {
  Sparkles,
  LayoutDashboard,
  MessageSquare,
  History,
  TrendingUp,
  CreditCard,
  Clock,
  User,
  Bell,
  LogOut,
  X,
} from 'lucide-react';

interface SidebarProps {
  onClose?: () => void;
}

export default function AstrologerSidebar({ onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout, user } = useAuth();

  const navItems = [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/requests', label: 'Consultation Requests', icon: MessageSquare },
    { href: '/consultations', label: 'Consultation History', icon: History },
    { href: '/earnings', label: 'Earnings & Ledger', icon: TrendingUp },
    { href: '/payouts', label: 'Bank Payouts', icon: CreditCard },
    { href: '/availability', label: 'Availability & Rates', icon: Clock },
    { href: '/profile', label: 'Profile & Documents', icon: User },
    { href: '/notifications', label: 'Notifications', icon: Bell },
  ];

  const handleLogout = async () => {
    await logout();
    router.push('/astrologer/login');
  };

  return (
    <aside className="w-64 h-screen bg-[#FBF6EE] border-r border-[#DECBB3] flex flex-col justify-between p-4 shrink-0 shadow-xs">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between px-2 py-3 mb-6 border-b border-[#DECBB3]/60">
          <Link href="/astrologer/dashboard" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl overflow-hidden border border-amber-300 bg-[#FFE814] shadow-md shadow-amber-400/25 shrink-0">
              <img
                src="/astrologer/images/app_logo.png"
                alt="AstroTime Logo"
                className="w-full h-full object-cover scale-110"
              />
            </div>
            <div>
              <span className="text-base font-bold text-[#3B2618] tracking-tight flex items-center gap-1">
                ASTRO<span className="text-[#9A5B25]">TIME</span>
              </span>
              <span className="block text-[9px] uppercase tracking-widest text-[#854D1E] font-bold">
                Practitioner Portal
              </span>
            </div>
          </Link>

          {onClose && (
            <button onClick={onClose} className="lg:hidden p-1 text-[#7A5E4B] hover:text-[#3B2618]">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-[#F7C93E] text-[#3B2618] border border-[#EAB308] shadow-md shadow-amber-400/30'
                    : 'text-[#5A3E2B] hover:bg-[#FEF08A] hover:text-[#4A2C18]'
                }`}
              >
                <item.icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-slate-950' : 'text-[#9A5B25]'}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User Footer */}
      <div className="pt-4 border-t border-[#DECBB3]/60 space-y-3">
        <div className="flex items-center gap-3 px-2">
          <div className="h-8 w-8 rounded-full bg-[#FEF08A] border border-[#DECBB3] text-[#4A2C18] flex items-center justify-center font-bold text-xs shrink-0">
            {user?.fullName?.charAt(0) || 'A'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#3B2618] truncate">{user?.fullName || 'Astrologer'}</p>
            <p className="text-[10px] text-[#15803D] font-bold">✓ Verified Practitioner</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
