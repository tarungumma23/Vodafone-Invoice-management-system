import { Link, useLocation } from "wouter";
import { useGetSession, useListNotifications, useUpdateNotification } from "@workspace/api-client-react";
import { Bell, HelpCircle, LogOut, Menu, UserCircle, Search, Home, Upload, FileText, CheckSquare, Briefcase, FileSpreadsheet, MapPin, Building2, ShieldAlert, Scale, Settings2, Activity, Users, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";

const Logo = () => (
  <div className="flex items-center gap-3 px-2">
    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="16" fill="#E60000"/>
      <path d="M12.5 21C14.433 21 16 19.433 16 17.5C16 15.567 14.433 14 12.5 14C11.9696 14 11.4667 14.1176 11.018 14.3235C11.6667 12.0882 13 11 16 11V9C12 9 9 11.5 9 16.5C9 18.9853 10.567 21 12.5 21Z" fill="white"/>
      <path d="M21.5 21C23.433 21 25 19.433 25 17.5C25 15.567 23.433 14 21.5 14C20.9696 14 20.4667 14.1176 20.018 14.3235C20.6667 12.0882 22 11 25 11V9C21 9 18 11.5 18 16.5C18 18.9853 19.567 21 21.5 21Z" fill="white"/>
    </svg>
    <div className="flex flex-col">
      <span className="text-white font-bold leading-none tracking-tight">I&B</span>
      <span className="text-zinc-400 text-[10px] leading-none mt-1 uppercase tracking-wider">Intelligence</span>
    </div>
  </div>
);

export function Shell({ children }: { children: React.ReactNode }) {
  const { data: session } = useGetSession();
  const [location, setLocation] = useLocation();

  if (!session) return null;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-50 w-full border-b border-zinc-800 bg-[#25282B] text-white">
        <div className="flex h-14 items-center px-4 gap-4">
          <div className="flex items-center gap-4 lg:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="text-zinc-400 hover:text-white hover:bg-zinc-800">
                  <Menu className="h-5 w-5" />
                  <span className="sr-only">Toggle navigation</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 p-0 bg-white text-zinc-900 border-r-zinc-200">
                <MobileNav currentPath={location} permissions={session.scopes.permissions} />
              </SheetContent>
            </Sheet>
          </div>
          
          <div className="hidden lg:flex w-64 items-center">
            <Link href={session.defaultRoute} className="flex items-center">
              <Logo />
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-zinc-800 text-zinc-300 border-zinc-700 font-mono text-[10px] uppercase">
              {session.environment.name}
            </Badge>
            <span className="text-xs text-zinc-500 hidden sm:inline-block border-l border-zinc-700 pl-2 ml-2">
              Data refreshed: {new Date(session.environment.dataRefreshedAt).toLocaleTimeString()}
            </span>
          </div>

          <div className="flex flex-1 items-center justify-end space-x-4">
            <Button variant="ghost" size="icon" className="text-zinc-400 hover:text-white hover:bg-zinc-800">
              <Search className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="text-zinc-400 hover:text-white hover:bg-zinc-800 relative">
              <Bell className="h-4 w-4" />
              <span className="absolute top-2 right-2.5 h-1.5 w-1.5 rounded-full bg-primary" />
            </Button>
            <Button variant="ghost" size="icon" className="text-zinc-400 hover:text-white hover:bg-zinc-800 hidden sm:flex">
              <HelpCircle className="h-4 w-4" />
            </Button>
            
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-8 w-8 rounded-full ml-2">
                  <div className="flex h-full w-full items-center justify-center rounded-full bg-zinc-800 text-sm font-medium">
                    {session.user.initials}
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end" forceMount>
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{session.user.name}</p>
                    <p className="text-xs leading-none text-muted-foreground">{session.personaLabel}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setLocation("/login")}>
                  Switch Persona
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:bg-destructive/10">
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 flex-col border-r bg-white">
          <ScrollArea className="flex-1 py-4">
            <DesktopNav currentPath={location} permissions={session.scopes.permissions} />
          </ScrollArea>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

const navGroups = [
  {
    title: "Overview",
    items: [
      { title: "Executive Cockpit", href: "/cockpit", icon: Home },
      { title: "My Work", href: "/my-work", icon: Briefcase },
    ]
  },
  {
    title: "Intake",
    items: [
      { title: "Upload Centre", href: "/uploads", icon: Upload },
      { title: "Mapping Studio", href: "/mappings", icon: FileSpreadsheet },
      { title: "OCR Validation", href: "/validation", icon: CheckSquare },
    ]
  },
  {
    title: "Analysis",
    items: [
      { title: "Invoice Explorer", href: "/invoices", icon: FileText },
      { title: "Sites", href: "/sites", icon: MapPin },
      { title: "Suppliers", href: "/suppliers", icon: Building2 },
    ]
  },
  {
    title: "Exceptions",
    items: [
      { title: "Exception Workbench", href: "/exceptions", icon: ShieldAlert },
      { title: "Disputes", href: "/disputes", icon: Scale },
    ]
  },
  {
    title: "Recovery",
    items: [
      { title: "Recovery Tracker", href: "/recoveries", icon: Activity },
    ]
  },
  {
    title: "Configuration",
    items: [
      { title: "Business Rules", href: "/rules", icon: Settings2 },
    ]
  },
  {
    title: "Administration",
    items: [
      { title: "Traceability", href: "/traceability", icon: Activity },
      { title: "Admin", href: "/admin", icon: Users },
      { title: "Audit Log", href: "/audit", icon: ScrollText },
    ]
  }
];

function NavItems({ currentPath, permissions }: { currentPath: string; permissions: string[] }) {
  // Personas only see the screens their route permissions allow.
  const perms = new Set(permissions);
  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: perms.size === 0 ? group.items : group.items.filter((item) => perms.has(`route:${item.href}`)),
    }))
    .filter((group) => group.items.length > 0);
  return (
    <div className="space-y-6">
      {visibleGroups.map((group, i) => (
        <div key={i} className="px-3">
          <h4 className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {group.title}
          </h4>
          <div className="space-y-1">
            {group.items.map((item, j) => {
              const isActive = currentPath === item.href || currentPath.startsWith(item.href + "/");
              return (
                <Link
                  key={j}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-md px-2 py-1.5 text-sm font-medium transition-colors hover:bg-muted ${
                    isActive ? "bg-red-50 text-primary hover:bg-red-50" : "text-zinc-600"
                  }`}
                >
                  <item.icon className={`h-4 w-4 ${isActive ? "text-primary" : "text-zinc-400"}`} />
                  {item.title}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function DesktopNav({ currentPath, permissions }: { currentPath: string; permissions: string[] }) {
  return <NavItems currentPath={currentPath} permissions={permissions} />;
}

function MobileNav({ currentPath, permissions }: { currentPath: string; permissions: string[] }) {
  return (
    <ScrollArea className="h-full py-6">
      <NavItems currentPath={currentPath} permissions={permissions} />
    </ScrollArea>
  );
}
